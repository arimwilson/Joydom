import { createTestServer } from "@cloudflare/test-server";
import { bindings } from "cf/config";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { lowest } from "../src/game/game";
import { chooseMove } from "../src/server/computer";
import { times } from "../src/server/times";
import { Player } from "./live-player";

// Live play (§12, test 3): the real server, with several players connected at once. Every message
// that any of them gets is checked for tiles they shouldn't see.

const short = {
  ...times,
  computerMoves: 20,
  silent: 400,
  offerComputer: 300,
  hostingPasses: 300,
  betweenReactions: 30,
  computerCallsOut: 60,
  computerReacts: 5,
};

const server = createTestServer({
  workers: [{ projectDir: ".", envOverrides: { TIMES: bindings.json(short) } }],
});
let url: URL;
let players: Player[] = [];

beforeAll(async () => {
  ({ url } = await server.listen());
});
afterEach(() => {
  for (const player of players) player.close();
  players = [];
});
afterAll(() => server.close());

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function createCode(from = url): Promise<string> {
  const response = await fetch(new URL("/api/games", from), { method: "POST" });
  return ((await response.json()) as { code: string }).code;
}

async function open(code: string, label: string, key?: string | null): Promise<Player> {
  const player = await new Player(url, code, label, key).connect();
  players.push(player);
  return player;
}

/** People in the waiting room of a new game. The first is the host. */
async function gather(...names: string[]): Promise<Player[]> {
  const code = await createCode();
  const people: Player[] = [];
  for (const name of names) {
    const person = await open(code, name);
    await person.does({ type: "join", name });
    people.push(person);
  }
  return people;
}

/** The same, already playing. */
async function startGame(names: string[], computers = 0) {
  const people = await gather(...names);
  const [host] = people;
  for (let i = 0; i < computers; i++) await host.does({ type: "addComputer" });
  await host.does({ type: "start" });
  for (const person of people) await person.until(() => person.atTable);
  return people;
}

/** Makes one move for whoever's turn it is, and waits until everyone has seen it. */
async function playOne(people: Player[]) {
  const player = people.find((person) => person.myTurn);
  if (!player) return void (await wait(5));
  await player.does(chooseMove(player.view));
  const { events, round } = player.view;
  for (const person of people) {
    await person.until(() => person.view.round > round || person.view.events.length >= events.length);
  }
}

async function playRound(people: Player[]) {
  while (!people[0].view.result) await playOne(people);
  for (const person of people) await person.until(() => person.view.result);
}

/** The host starts the next round, and everyone sees it. */
async function nextRound(people: Player[]) {
  const host = people.find(({ view }) => view.players[view.seat].host)!;
  const { round } = host.view;
  await host.does({ type: "nextRound" });
  for (const person of people) await person.until(() => person.view.round > round);
}

/** Plays until it's this person's turn, and the round is under way. */
async function playUntilTurn(people: Player[], person: Player) {
  while (!(person.myTurn && person.view.events.length > 4)) {
    if (people[0].view.result) await nextRound(people);
    await playOne(people);
  }
}

/** What everyone at the table should agree on. */
const shared = ({ view }: Player) => ({
  events: view.events,
  bones: view.bones,
  result: view.result,
  winners: view.winners,
  players: view.players.map(({ canCallOut: _, ...player }) => player),
});

const handOf = (player: Player) => player.view.hand.map(({ tile }) => tile);

// The cases in §12

test("four players finish a Quick game", async () => {
  const people = await startGame(["Ari", "Reece", "Ana", "Joe"]);
  for (let round = 1; round <= 3; round++) {
    await playRound(people);
    for (const person of people) expect(shared(person)).toEqual(shared(people[0]));
    if (round < 3) await nextRound(people);
  }
  const totals = people[0].view.players.map(({ total }) => total);
  expect(people[0].view.winners).toEqual(lowest(totals));
  expect(await people[0].refusal({ type: "nextRound" })).toBe("The game is over");
});

test("two players act at the same moment", async () => {
  const people = await startGame(["Ari", "Reece"]);
  const [ari, reece] = people;
  while (!(reece.myTurn && ari.view.canTakeBack)) await playOne(people);
  // Whichever gets there first, the other is too late.
  const refusals = await Promise.all([
    ari.tries({ type: "takeBack" }),
    reece.tries(chooseMove(reece.view)),
  ]);
  expect(refusals.filter((refused) => refused === null).length).toBe(1);
  expect(["Too late, Reece already moved", "It's not your turn"]).toContain(
    refusals.find((refused) => refused !== null),
  );
});

test("a player closes the browser and returns", async () => {
  const people = await startGame(["Ari", "Reece"]);
  const [ari, reece] = people;
  await playUntilTurn(people, reece);
  const before = { seat: reece.view.seat, hand: handOf(reece) };
  reece.close();
  await ari.until(() => ari.view.players[1].offline);
  await reece.connect();
  expect({ seat: reece.view.seat, hand: handOf(reece) }).toEqual(before);
  await ari.until(() => !ari.view.players[1].offline);
  // Returning on the same browser isn't news.
  expect(ari.view.events.some(({ type }) => type === "cameBack")).toBe(false);
});

test("a player goes silent without closing, and the seat can be claimed", async () => {
  const [ari, reece] = await startGame(["Ari", "Reece"]);
  const hand = handOf(reece);
  reece.goSilent();
  await ari.until(() => ari.view.players[1].offline);
  await reece.until(() => reece.closed);
  const phone = await open(ari.code, "Reece's phone");
  expect(phone.door.seats[1]).toMatchObject({ name: "Reece", offline: true, computer: false });
  await phone.does({ type: "comeBack", seat: "Reece" });
  expect(handOf(phone)).toEqual(hand);
});

test("someone claims a disconnected seat", async () => {
  const people = await startGame(["Ari", "Reece"]);
  const [ari, reece] = people;
  await playUntilTurn(people, reece);
  const oldKey = reece.key;
  reece.close();
  await ari.until(() => ari.view.players[1].offline);

  const phone = await open(ari.code, "Reece's phone");
  await phone.does({ type: "comeBack", seat: "Reece" });
  await ari.until(() => ari.view.events.at(-1)!.type === "cameBack");
  expect(ari.view.events.at(-1)).toEqual({ type: "cameBack", seat: 1 });

  const old = await open(ari.code, "Reece's old browser", oldKey);
  expect(old.door.seats[1].offline).toBe(false);
  expect(old.key).not.toBe(oldKey);
  expect(await old.refusal(chooseMove(phone.view))).toBe("You don't have a seat");
  await phone.does(chooseMove(phone.view));
});

test("someone claims a connected seat, or uses a wrong key", async () => {
  const [ari, reece] = await startGame(["Ari", "Reece"]);
  const stranger = await open(ari.code, "Stranger", "not-a-key");
  expect(stranger.screen.type).toBe("join");
  expect(await stranger.refusal({ type: "comeBack", seat: "Reece" })).toBe("Reece is already here");
  expect(await stranger.refusal({ type: "draw" })).toBe("You don't have a seat");
  expect(await reece.refusal({ type: "comeBack", seat: "Ari" })).toBe("You already have a seat");
  expect(stranger.updates.every(({ screen }) => screen.type === "join")).toBe(true);
});

test("a player drops on their turn, and a computer fills in until they return", async () => {
  const people = await startGame(["Ari", "Reece"]);
  const [ari, reece] = people;
  await playUntilTurn(people, reece);
  expect(await ari.refusal({ type: "letComputerPlay", seat: 1 })).toMatch("not their turn");
  const dropped = Date.now();
  reece.close();
  await ari.until(() => ari.view.players[1].offline);
  expect(ari.view.players[1].canCover).toBe(false);
  await ari.until(() => ari.view.players[1].canCover);
  expect(Date.now() - dropped).toBeGreaterThanOrEqual(short.offerComputer - 20);

  await ari.does({ type: "letComputerPlay", seat: 1 });
  expect(ari.view.players[1]).toMatchObject({ computer: true, offline: false, canCover: false });
  expect(ari.view.events.at(-1)).toEqual({ type: "computerPlaying", seat: 1 });
  const { length } = ari.view.events;
  await ari.until(() => ari.view.events.length > length);

  await reece.connect();
  await ari.until(() => !ari.view.players[1].computer);
  await playUntilTurn(people, reece);
  await playOne(people);
});

test("leaving on purpose offers the computer right away", async () => {
  const people = await startGame(["Ari", "Reece"]);
  const [ari, reece] = people;
  await playUntilTurn(people, reece);
  const left = Date.now();
  reece.send({ type: "leave" });
  await ari.until(() => ari.view.players[1].canCover);
  expect(Date.now() - left).toBeLessThan(short.offerComputer);
  await reece.connect();
  expect(reece.myTurn).toBe(true);
});

test("the host drops, and the next host can start the next round", async () => {
  const people = await startGame(["Ari", "Reece", "Ana"]);
  const [ari, reece, ana] = people;
  await playRound(people);
  expect(await reece.refusal({ type: "nextRound" })).toBe("Only the host can do that");
  ari.close();
  await ana.until(() => ana.view.players[1].host);
  await reece.until(() => reece.view.players[1].host);
  await reece.does({ type: "nextRound" });
  // It doesn't pass back.
  await ari.connect();
  expect(ari.view.players.map(({ host }) => host)).toEqual([false, true, false]);
});

test("everyone drops, and computers wait for someone to return", async () => {
  const [ari] = await startGame(["Ari"], 3);
  while (ari.myTurn) await ari.does(chooseMove(ari.view));
  const moves = () => ari.view.events.filter(({ type }) => /played$|drew|passed/.test(type)).length;
  const before = moves();
  ari.close();
  await wait(300);
  await ari.connect();
  // In that time they'd have made about 15. One can slip in before the server hears we're gone.
  expect(moves() - before).toBeLessThanOrEqual(1);
  await ari.until(() => ari.myTurn || ari.view.result);
});

test("someone arrives late and takes over a computer", async () => {
  const people = await startGame(["Ari"], 1);
  const [ari] = people;
  await playRound(people);
  const { total, tiles } = ari.view.players[1];

  const sam = await open(ari.code, "Sam");
  expect(sam.door).toMatchObject({ started: true, waitingAs: null });
  expect(await sam.refusal({ type: "takeOver", seat: "Ari", name: "Sam" })).toMatch("already took");
  expect(await sam.refusal({ type: "takeOver", seat: "Computer 1", name: " ari " })).toBe(
    "There's already a ari. Try another name.",
  );
  await sam.does({ type: "takeOver", seat: "Computer 1", name: "Sam" });
  expect(sam.view.hand.length).toBe(tiles);
  expect(sam.view.players[1]).toMatchObject({ name: "Sam", total, computer: false });
  await ari.until(() => ari.view.events.at(-1)!.type === "tookOver");
  expect(ari.view.events.at(-1)).toEqual({ type: "tookOver", seat: 1, from: "Computer 1" });
  await nextRound([ari, sam]);
  await playRound([ari, sam]);
});

test.each(["close", "hibernate"] as const)("the server restarts mid-round (%s)", async (how) => {
  const people = await startGame(["Ari", "Reece"]);
  await playUntilTurn(people, people[1]);
  const before = people.map((person) => ({ hand: handOf(person), ...shared(person) }));
  await server.getWorker().evictDurableObject("Game", { name: people[0].code, webSockets: how });
  if (how === "close") {
    for (const person of people) {
      await person.until(() => person.closed);
      await person.connect();
    }
    await people[0].until(() => !people[0].view.players[1].offline);
  }
  expect(people.map((person) => ({ hand: handOf(person), ...shared(person) }))).toEqual(before);
  await playRound(people);
});

// Getting into a game, and between games

test("the waiting room", async () => {
  const [ari, reece, ana] = await gather("Ari", "Reece", "Ana");
  for (const type of ["addComputer", "start", "nextRound", "playAgain"] as const) {
    expect(await reece.refusal({ type })).toBe("Only the host can do that");
  }
  expect(await reece.refusal({ type: "remove", seat: "Ari" })).toBe("Only the host can do that");
  await ari.does({ type: "setLength", length: "full" });
  await ari.until(() => ari.room.length === "full");
  await ari.does({ type: "addComputer" });
  await ari.does({ type: "moveSeat", seat: "Ana", by: -1 });
  await ari.does({ type: "remove", seat: "Reece" });
  await reece.until(() => reece.screen.type === "removed");
  await ana.until(() => ana.room.seats.length === 3);
  expect(ana.room.seats.map(({ name }) => name)).toEqual(["Ari", "Ana", "Computer 1"]);

  // They can sit down again, and leaving gives up a seat.
  const again = await open(ari.code, "Reece again");
  await again.does({ type: "join", name: "Reece" });
  await ari.until(() => ari.room.seats.length === 4);
  const joe = await open(ari.code, "Joe");
  await joe.does({ type: "join", name: "Joe" });
  joe.send({ type: "leave" });
  await ana.until(() => ana.room.seats.length === 4);
  expect(ana.room.seats[0]).toMatchObject({ name: "Ari", host: true });
  ari.send({ type: "leave" });
  await ana.until(() => ana.room.seats.length === 3);
  expect(ana.room.seats.map(({ name, host }) => [name, host])).toEqual([
    ["Ana", true],
    ["Computer 1", false],
    ["Reece", false],
  ]);
});

test("names", async () => {
  const [ari] = await gather("Ari");
  const other = await open(ari.code, "Other");
  expect(await other.refusal({ type: "join", name: "  " })).toBe("Type your name first");
  expect(await other.refusal({ type: "join", name: "a".repeat(21) })).toMatch("up to 20");
  for (const name of ["ari", "ARI ", "A\u200bri", "Ari\ufe0f", "Ari\u3164", "Ａｒｉ", "you", "player 1"]) {
    expect(await other.refusal({ type: "join", name })).toMatch("Try another name");
  }
  expect(await ari.refusal({ type: "start" })).toBe("You need at least two players");
});

test("waiting for the next game, and playing again", async () => {
  const people = await startGame(["Ari", "Reece", "Ana"]);
  const [ari, reece, ana] = people;
  const sam = await open(ari.code, "Sam");
  await sam.does({ type: "join", name: "Sam" });
  expect(sam.door.waitingAs).toBe("Sam");
  expect(await ari.refusal({ type: "playAgain" })).toBe("The game isn't over");

  for (let round = 1; round <= 3; round++) {
    await playRound(people);
    if (round < 3) await nextRound(people);
  }
  // Reece leaves on purpose, and Ana only drops.
  reece.send({ type: "leave" });
  ana.close();
  await ari.until(() => ari.view.players[1].offline && ari.view.players[2].offline);
  await ari.does({ type: "playAgain" });
  await sam.until(() => sam.screen.type === "waitingRoom");
  expect(sam.room).toMatchObject({
    seat: 2,
    seats: [
      { name: "Ari", host: true, offline: false },
      { name: "Ana", host: false, offline: true },
      { name: "Sam", host: false, offline: false },
    ],
  });
  await ari.does({ type: "start" });
  await sam.until(() => sam.atTable);
});

test("a ninth person waits until there's a seat", async () => {
  const [ari] = await gather("Ari");
  for (let i = 0; i < 7; i++) await ari.does({ type: "addComputer" });
  expect(await ari.refusal({ type: "addComputer" })).toBe("Every seat is taken");
  const sam = await open(ari.code, "Sam");
  await sam.does({ type: "join", name: "Sam" });
  expect(sam.door).toMatchObject({ started: false, waitingAs: "Sam" });
  await ari.does({ type: "remove", seat: "Computer 4" });
  await sam.until(() => sam.screen.type === "waitingRoom");
});

test("someone who's waiting can still take a seat that turns up", async () => {
  const [ari, reece] = await startGame(["Ari", "Reece"]);
  const sam = await open(ari.code, "Sam");
  await sam.does({ type: "join", name: "Sam" });
  reece.close();
  await sam.until(() => sam.door.seats[1].offline);
  await sam.does({ type: "comeBack", seat: "Reece" });
  expect(sam.view.players[1].name).toBe("Reece");
});

test("a one-tap game starts right away", async () => {
  const response = await fetch(new URL("/api/one-tap-games", url), {
    method: "POST",
    body: new URLSearchParams({ name: "", avatar: "crab", theme: "july" }),
  });
  const { code, key } = (await response.json()) as { code: string; key: string };
  const you = await open(code, "You", key);
  expect(you.view.players[0].avatar).toBe("crab");
  expect(you.screen).toMatchObject({ theme: "july" });
  expect(you.view.players.map(({ name, computer, host }) => [name, computer, host])).toEqual([
    ["You", false, true],
    ["Computer 1", true, false],
    ["Computer 2", true, false],
    ["Computer 3", true, false],
  ]);
  // Anyone else who opens the address sees "Player 1", and you still see "You".
  const sam = await open(code, "Sam");
  expect(sam.door.seats[0]).toMatchObject({ name: "Player 1", host: true });
  await sam.does({ type: "takeOver", seat: "Computer 1", name: "Sam" });
  expect(sam.view.players.map(({ name }) => name)).toEqual([
    "Player 1",
    "Sam",
    "Computer 2",
    "Computer 3",
  ]);
  await you.until(() => you.view.players[1].name === "Sam");
  expect(you.view.players[0].name).toBe("You");
  sam.send({ type: "leave" });
  await you.until(() => you.view.players[1].offline);
  while (!you.view.players[1].computer) {
    if (you.view.result) await nextRound([you]);
    if (you.view.players[1].canCover) await you.does({ type: "letComputerPlay", seat: 1 });
    else if (you.myTurn) await you.does(chooseMove(you.view));
    else await you.until(() => you.myTurn || you.view.players[1].canCover || you.view.result);
  }

  while (!you.view.result) {
    const suspect = you.view.players.findIndex(({ canCallOut }) => canCallOut);
    if (suspect >= 0) await you.tries({ type: "callOut", seat: suspect });
    await playOne([you]);
  }
  // Only a forgetful computer, or you, can be caught.
  for (const event of you.view.events) {
    if (event.type !== "calledOut" || !event.right || event.seat === 0) continue;
    expect(you.view.players[event.seat].personality).toBe("forgetful");
  }

  while (!you.view.winners) {
    await you.does({ type: "nextRound" });
    await playRound([you]);
  }
  await you.does({ type: "playAgain" });
  expect(you.room.seats[0].name).toBe("You");
  expect(await you.refusal({ type: "setName", name: "Computer 2" })).toMatch("Try another name");
  await you.does({ type: "setName", name: "Ari" });
  expect(you.room.seats[0].name).toBe("Ari");
  expect(await you.refusal({ type: "setName", name: "Reece" })).toBe("You already have a name");
});

test("a computer waits long enough for you to take back your play", async () => {
  const [ari] = await startGame(["Ari"], 1);
  while (!ari.myTurn || !ari.view.hand.some(({ lines }) => lines.length > 0)) {
    if (ari.view.result) await nextRound([ari]);
    if (ari.myTurn) await ari.does({ type: ari.view.canDraw ? "draw" : "pass" });
    await ari.until(() => ari.myTurn || ari.view.result);
  }
  // However long you took, the wait starts when you play.
  await wait(short.computerMoves * 5);
  while (ari.myTurn) await ari.does(chooseMove(ari.view));
  const played = Date.now();
  if (!ari.view.canTakeBack) return;
  const { length } = ari.view.events;
  await ari.until(() => ari.view.events.length > length);
  expect(Date.now() - played).toBeGreaterThanOrEqual(short.computerMoves - 5);
});

test("what computers do is saved too", async () => {
  const [ari] = await startGame(["Ari"], 3);
  while (!(ari.myTurn && ari.view.events.length > 4)) {
    if (ari.view.result) await nextRound([ari]);
    if (ari.myTurn) await ari.does(chooseMove(ari.view));
    await ari.until(() => ari.myTurn || ari.view.result);
  }
  const before = shared(ari);
  await server.getWorker().evictDurableObject("Game", { name: ari.code, webSockets: "close" });
  await ari.until(() => ari.closed);
  await ari.connect();
  expect(shared(ari)).toEqual(before);
});

test("everyone at the table gets a reaction, and nobody else does", async () => {
  const [ari, reece] = await startGame(["Ari", "Reece"]);
  const sam = await open(ari.code, "Sam");
  sam.send({ type: "react", reaction: "shock" });
  const before = ari.updates.length;
  reece.send({ type: "react", reaction: "joy" });
  // Sent too soon after the last one, so it's ignored.
  reece.send({ type: "react", reaction: "hurry" });
  ari.send({ type: "react", reaction: "applause" });
  for (const person of [ari, reece]) {
    await person.until(() => person.reactions.length >= 2);
    expect(person.reactions).toEqual([
      { seat: 1, reaction: "joy" },
      { seat: 0, reaction: "applause" },
    ]);
  }
  await wait(short.betweenReactions);
  reece.send({ type: "react", reaction: "sneaky" });
  await ari.until(() => ari.reactions.length === 3);
  // It isn't an answer, or an update.
  expect(ari.updates.length).toBe(before);
  expect(sam.reactions).toEqual([]);
});

test("a difficult computer catches you if you don't say Walking", async () => {
  const [ari] = await gather("Ari");
  await ari.does({ type: "setLength", length: "full" });
  await ari.does({ type: "addComputer" });
  const difficult = { type: "setPersonality", seat: "Computer 1", personality: "difficult" } as const;
  await ari.does(difficult);
  await ari.does({ type: "start" });
  const caught = () =>
    ari.view.events.some((event) => event.type === "calledOut" && event.right && event.seat === 0);
  for (let forgot = false; !forgot; ) {
    if (ari.view.winners) {
      await ari.does({ type: "playAgain" });
      await ari.does({ type: "start" });
    } else if (ari.view.result) await nextRound([ari]);
    if (ari.myTurn) await ari.does(chooseMove(ari.view));
    forgot = ari.view.canSayWalking;
    if (!forgot) await ari.until(() => ari.myTurn || ari.view.result);
  }
  const since = Date.now();
  await ari.until(caught);
  expect(Date.now() - since).toBeGreaterThanOrEqual(short.computerCallsOut - 10);
  // It can take a game or two until Ari is walking.
}, 30_000);

test("computers react, and nobody waits for them", async () => {
  const [ari] = await startGame(["Ari"], 4);
  while (ari.reactions.length < 3) {
    if (ari.view.winners) throw new Error("No computer ever reacted");
    if (ari.view.result) await nextRound([ari]);
    if (ari.myTurn) await ari.does(chooseMove(ari.view));
    await ari.until(() => ari.myTurn || ari.view.result);
  }
  expect(ari.reactions.every(({ seat }) => seat > 0)).toBe(true);
});

test("reacting over and over doesn't hold up a computer", async () => {
  const [ari] = await startGame(["Ari"], 1);
  while (!ari.view.result) {
    if (ari.myTurn) await ari.does(chooseMove(ari.view));
    const { length } = ari.view.events;
    const since = Date.now();
    while (!ari.myTurn && !ari.view.result && ari.view.events.length === length) {
      ari.send({ type: "react", reaction: "hurry" });
      await wait(5);
      expect(Date.now() - since).toBeLessThan(1_000);
    }
  }
  expect(ari.reactions.length).toBeGreaterThan(5);
});

test("a game nobody has touched for a week is deleted", async () => {
  const TIMES = bindings.json({ ...short, deleted: 500 });
  const other = createTestServer({ workers: [{ projectDir: ".", envOverrides: { TIMES } }] });
  try {
    const { url } = await other.listen();
    const ari = await new Player(url, await createCode(url), "Ari").connect();
    await ari.does({ type: "join", name: "Ari" });
    await ari.until(() => ari.closed);
    expect(ari.screen).toEqual({ type: "noGame", oldVersion: false });
    await ari.connect();
    expect(ari.screen).toEqual({ type: "noGame", oldVersion: false });
  } finally {
    await other.close();
  }
});

test("a code that was never created", async () => {
  const lost = await open("abcdefghij", "Lost");
  expect(lost.screen).toEqual({ type: "noGame", oldVersion: false });
  const ids = await server.getWorker().listDurableObjectIds("Game");
  await gather("Ari");
  expect((await server.getWorker().listDurableObjectIds("Game")).length).toBe(ids.length + 1);
});

test("http:// goes to https://, except on a laptop", async () => {
  const at = (address: string) => server.fetch(address, { redirect: "manual" });
  for (const path of ["/", "/g/abcdefghij", "/g/abcdefghij?from=text"]) {
    const response = await at(`http://joycedominoes.ariwilson.com${path}`);
    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe(`https://joycedominoes.ariwilson.com${path}`);
    for (const fine of [`https://joycedominoes.ariwilson.com${path}`, new URL(path, url).href]) {
      const page = await at(fine);
      expect(page.status).toBe(200);
      expect(await page.text()).toContain("<title>Joyce Dominoes</title>");
    }
  }
});

test("messages that make no sense", async () => {
  const people = await startGame(["Ari", "Reece"]);
  const [ari, reece] = people;
  await playUntilTurn(people, ari);
  const before = shared(reece);
  const nonsense = [
    "",
    "null",
    "[]",
    "{",
    '{"type":"cheat"}',
    '{"type":"play","tile":[5],"line":0}',
    '{"type":"play","tile":"53","line":0}',
    '{"type":"play","tile":[5,3],"line":-1}',
    '{"type":"callOut","seat":"1"}',
    '{"type":"callOut","seat":99}',
    '{"type":"react","reaction":"boo"}',
    '{"type":"setPersonality","seat":"Computer 1","personality":"mean"}',
    '{"type":"join","name":"Sam","avatar":"dragon"}',
    `{"type":"join","name":"${"a".repeat(1000)}"}`,
  ];
  for (const data of nonsense) {
    ari.sendRaw(data);
    await ari.until(() => ari.closed);
    await ari.connect();
  }
  // Shaped right, but there's no such seat.
  expect(await ari.refusal({ type: "callOut", seat: 7 })).toBe("Nobody sits there");
  await ari.refusal({ type: "play", tile: handOf(ari)[0], line: 7 });
  await reece.until(() => !reece.view.players[0].offline);
  expect(shared(reece)).toEqual(before);
});
