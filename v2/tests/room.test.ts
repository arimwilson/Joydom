import { expect, test } from "vitest";
import type { Game, Tile } from "../src/game/game";
import { AVATARS, type Avatar, type Personality } from "../src/game/view";
import {
  type Room,
  type RoomMessage,
  newRoom,
  nextDue,
  oneTapRoom,
  playComputers,
  receive,
  screenFor,
  settle,
} from "../src/server/room";
import { times } from "../src/server/times";
import { play, seeded, table } from "./helpers";

// Who sits where, who's here, and what's due (§6), with a pretend clock. Everyone's key is their
// name in small letters.

class Table {
  room: Room = newRoom("christmas", 0);
  now = 0;
  here = new Set<string>();
  random = seeded(1);

  /** Someone, and computers with these personalities. */
  static with(name: string, ...computers: Personality[]) {
    const t = new Table(name);
    for (const [i, personality] of computers.entries()) {
      t.send(name.toLowerCase(), { type: "addComputer" });
      const seat = `Computer ${i + 1}`;
      expect(t.send(name.toLowerCase(), { type: "setPersonality", seat, personality })).toBeUndefined();
    }
    return t;
  }

  constructor(...names: string[]) {
    for (const name of names) this.arrive(name);
  }

  arrive(name: string, avatar?: Avatar) {
    this.here.add(name.toLowerCase());
    expect(this.send(name.toLowerCase(), { type: "join", name, avatar })).toBeUndefined();
  }

  send(key: string, message: RoomMessage): string | void {
    const refused = receive(this.room, key, message, this.now, this.random);
    if (!refused) this.room.changed = this.now;
    if (message.type === "leave") this.here.delete(key);
    this.settle();
    return refused;
  }

  settle() {
    settle(this.room, this.here, this.now, times, this.random);
  }

  leavePage(key: string) {
    this.here.delete(key);
    this.settle();
  }

  return(key: string) {
    this.here.add(key);
    this.settle();
  }

  /** Lets time pass, doing whatever comes due, as the alarm does. */
  pass(ms: number) {
    const end = this.now + ms;
    for (let due; (due = nextDue(this.room, this.now, times)) <= end; ) {
      this.now = Math.max(this.now, due);
      playComputers(this.room, this.now, times, this.random);
      this.settle();
    }
    this.now = end;
  }

  /** Puts everyone in the middle of this game. */
  play(game: Game) {
    this.room.game = { ...game, players: game.players.map((p, i) => ({ ...p, name: this.names[i] })) };
    this.room.turnSince = this.now;
    this.settle();
  }

  get names() {
    return this.room.seats.map(({ name }) => name);
  }
  get host() {
    return this.room.seats.find(({ host }) => host)?.name;
  }
  get events() {
    return this.room.game!.events;
  }
}

const minute = 60_000;

test("hosting passes to the next connected person in seat order, after a minute", () => {
  const t = new Table("Ari", "Reece", "Ana", "Joe");
  t.leavePage("ari");
  t.leavePage("reece");
  t.pass(minute - 1);
  expect(t.host).toBe("Ari");
  t.pass(1);
  expect(t.host).toBe("Ana");
  t.return("ari");
  // It doesn't pass back, except to whoever is next.
  expect(t.host).toBe("Ana");
  t.send("ana", { type: "leave" });
  expect([t.host, t.names]).toEqual(["Joe", ["Ari", "Reece", "Joe"]]);
});

test("whoever sits down when the host is long gone becomes the host at once", () => {
  const t = new Table("Ari");
  t.leavePage("ari");
  t.pass(5 * minute);
  t.arrive("Sam");
  expect(t.host).toBe("Sam");
});

test('"Let the computer play" comes a minute after the turn starts or they drop, whichever is later', () => {
  const offered = (t: Table) => t.room.seats[1].canCover;
  const hands = [[[5, 1], [4, 4], [4, 0]], [[8, 0], [8, 1]]] as Game["players"][0]["hand"][];
  const lines = [[[9, 5]], [[9, 8]]] as Game["players"][0]["line"][];

  // They drop, and then their turn starts.
  const t = new Table("Ari", "Reece");
  t.play(table({ hands, lines }));
  t.leavePage("reece");
  t.pass(minute * 2);
  expect(offered(t)).toBe(false);
  expect(t.send("ari", play(5, 1, 0))).toBeUndefined();
  t.pass(minute - 1);
  expect(t.send("ari", { type: "letComputerPlay", seat: 1 })).toMatch("not their turn");
  t.pass(1);
  expect(offered(t)).toBe(true);
  expect(t.send("ari", { type: "letComputerPlay", seat: 1 })).toBeUndefined();

  // Their turn starts, and then they drop.
  const u = new Table("Ari", "Reece");
  u.play(table({ hands, lines, turn: 1 }));
  u.pass(minute * 2);
  u.leavePage("reece");
  u.pass(minute - 1);
  expect(offered(u)).toBe(false);
  u.pass(1);
  expect(offered(u)).toBe(true);
});

test("a new round starts a new turn, even for whoever had the last one", () => {
  // One of these is whoever starts the next round.
  for (const seat of [0, 1]) {
    const t = new Table("Ari", "Reece");
    t.play(table({ hands: [[], [[1, 0]]], turn: seat }));
    t.room.game!.result = { winners: [0], points: [0, 1] };
    t.pass(5 * minute);
    expect(t.send("ari", { type: "nextRound" })).toBeUndefined();
    expect(t.room.turnSince).toBe(t.now);
  }
});

test("a computer filling in says Walking, and gives the seat back", () => {
  const t = new Table("Ari", "Reece");
  const hands = [[[4, 4], [4, 0]], [[8, 0], [1, 0]]] as Game["players"][0]["hand"][];
  const lines = [[[9, 4]], [[9, 8]]] as Game["players"][0]["line"][];
  t.play(table({ hands, lines, turn: 1 }));
  t.send("reece", { type: "leave" });
  expect(t.send("ari", { type: "letComputerPlay", seat: 1 })).toBeUndefined();
  t.pass(times.computerMoves - 1);
  expect(t.events.map(({ type }) => type)).toEqual(["computerPlaying"]);
  t.pass(1);
  expect(t.events.map(({ type }) => type)).toEqual(["computerPlaying", "played", "saidWalking"]);
  t.return("reece");
  expect(t.room.seats[1]).toMatchObject({ covered: false, left: false });
});

test("computers do nothing while no person is here", () => {
  const t = new Table("Ari");
  t.send("ari", { type: "addComputer" });
  t.play(table({ hands: [[[1, 0], [2, 0]], [[9, 0], [9, 1]]], turn: 1 }));
  t.leavePage("ari");
  t.pass(times.deleted - minute);
  expect(t.events).toEqual([]);
  t.return("ari");
  t.pass(times.computerMoves);
  expect(t.events.length).toBeGreaterThan(0);
});

test("nobody can take over a seat held for someone who dropped out", () => {
  const t = new Table("Ari", "Reece");
  t.send("ari", { type: "start" });
  t.here.add("sam");
  t.leavePage("reece");
  expect(t.send("sam", { type: "takeOver", seat: "Reece", name: "Sam" })).toMatch("already took");
  t.return("reece");
  t.send("reece", { type: "leave" });
  expect(t.send("sam", { type: "takeOver", seat: "Reece", name: "Sam" })).toMatch("already took");
});

test("waiting for the next game", () => {
  const t = new Table("Ari", "Reece");
  t.send("ari", { type: "start" });
  t.arrive("Sam");
  t.arrive("Ana");
  t.here.add("other");
  expect(t.send("other", { type: "join", name: "sam" })).toMatch("Try another name");

  // Sam closes the page and comes back some other way. The name is still theirs.
  t.leavePage("sam");
  expect(t.send("other", { type: "join", name: "Sam" })).toBeUndefined();
  t.return("sam");
  expect(t.room.waiting.map(({ key }) => key)).toEqual(["ana", "other"]);

  // Only people whose page is open sit down, and nobody's computer comes along.
  t.leavePage("ana");
  t.room.seats[1].covered = true;
  t.leavePage("reece");
  t.room.game!.startingDoubles = [9, 8, 7];
  t.room.game!.result = { winners: [0], points: [0, 0] };
  expect(t.send("ari", { type: "playAgain" })).toBeUndefined();
  expect(t.names).toEqual(["Ari", "Reece", "Sam"]);
  expect(t.room.seats.some(({ covered }) => covered)).toBe(false);
  t.return("ana");
  expect(t.names).toEqual(["Ari", "Reece", "Sam", "Ana"]);
});

test("a rematch is a different game, and a new round isn't", () => {
  const t = new Table("Ari", "Reece", "Ana", "Joe");
  const reeceSees = () => screenFor(t.room, "reece");
  const finish = () => {
    t.room.game!.startingDoubles = [9, 8, 7];
    t.room.game!.result = { winners: [0], points: [0, 0, 0, 0] };
  };
  t.send("ari", { type: "start" });
  expect(reeceSees()).toMatchObject({ type: "table", game: 1, view: { round: 1 } });
  t.room.game!.result = { winners: [0], points: [0, 0, 0, 0] };
  t.send("ari", { type: "nextRound" });
  expect(reeceSees()).toMatchObject({ type: "table", game: 1, view: { round: 2 } });

  // Reece's phone is locked through all of this, and comes back to round 1 with fewer people.
  t.leavePage("reece");
  finish();
  t.send("ari", { type: "playAgain" });
  for (const seat of ["Ana", "Joe"]) t.send("ari", { type: "remove", seat });
  t.send("ari", { type: "start" });
  t.return("reece");
  expect(reeceSees()).toMatchObject({ type: "table", game: 2, view: { round: 1 } });

  // A game saved before games were counted goes on, and its rematch is different too.
  delete t.room.games;
  expect(reeceSees()).toMatchObject({ type: "table", game: 0 });
  finish();
  t.send("ari", { type: "playAgain" });
  t.send("ari", { type: "start" });
  expect(reeceSees()).toMatchObject({ type: "table", game: 1 });
});

test("the host picks the theme, until the game starts", () => {
  const t = new Table("Ari", "Reece");
  const july = { type: "setTheme", theme: "july" } as const;
  expect(t.send("reece", july)).toBe("Only the host can do that");
  expect(t.send("ari", july)).toBeUndefined();
  expect(screenFor(t.room, "sam")).toMatchObject({ type: "join", theme: "july" });
  t.send("ari", { type: "start" });
  expect(screenFor(t.room, "reece")).toMatchObject({ type: "table", theme: "july" });
  expect(t.send("ari", { type: "setTheme", theme: "christmas" })).toBe("The game has already started");
});

test("everyone has a different avatar", () => {
  const t = new Table();
  t.arrive("Ari", "pelican");
  const avatars = () => t.room.seats.map(({ avatar }) => avatar);
  const taken = "Someone just took that one. Pick another.";
  t.here.add("reece");
  expect(t.send("reece", { type: "join", name: "Reece", avatar: "pelican" })).toBe(taken);
  t.arrive("Reece", "can");
  for (let i = 0; i < 6; i++) t.send("ari", { type: "addComputer" });
  expect(avatars().slice(0, 2)).toEqual(["pelican", "can"]);
  expect(new Set(avatars()).size).toBe(8);

  // Taking over a computer's seat frees its avatar, so you can keep it.
  t.send("ari", { type: "start" });
  const [, , computer, other] = t.room.seats;
  const sam = { type: "takeOver", seat: computer.name, name: "Sam" } as const;
  t.here.add("sam");
  expect(t.send("sam", { ...sam, avatar: other.avatar })).toBe(taken);
  expect(t.send("sam", { ...sam, avatar: computer.avatar })).toBeUndefined();
  t.here.add("ana");
  const free = AVATARS.find((avatar) => !avatars().includes(avatar))!;
  const ana = { type: "takeOver", seat: other.name, name: "Ana", avatar: free } as const;
  expect(t.send("ana", ana)).toBeUndefined();
  expect(t.room.seats[3]).toMatchObject({ name: "Ana", avatar: free });
});

test("people who are waiting only need a different avatar once they have a seat", () => {
  const t = new Table("Ari");
  t.arrive("Reece", "pelican");
  t.send("ari", { type: "start" });
  t.here.add("sam");
  expect(t.send("sam", { type: "join", name: "Sam", avatar: "pelican" })).toMatch("Pick another");
  const free = AVATARS.find((avatar) => t.room.seats.every((seat) => seat.avatar !== avatar))!;
  for (let i = 0; i < 12; i++) t.arrive(`Waiting ${i}`, free);
  t.room.game = null;
  t.settle();
  // Whoever came first gets it, and the others get one that's free.
  expect(t.room.seats[2]).toMatchObject({ name: "Waiting 0", avatar: free });
  expect(new Set(t.room.seats.map(({ avatar }) => avatar)).size).toBe(8);
});

test("nobody gets stuck at the door of a full game, however many are waiting", () => {
  const t = new Table("Ari");
  for (let i = 0; i < 7; i++) t.send("ari", { type: "addComputer" });
  for (let i = 0; i < 6; i++) t.arrive(`Waiting ${i}`);
  t.send("ari", { type: "start" });
  const avatars = () => t.room.seats.map(({ avatar }) => avatar);
  const free = AVATARS.filter((avatar) => !avatars().includes(avatar));
  t.here.add("sam");
  const sam = { type: "takeOver", seat: "Computer 1", name: "Sam" } as const;
  expect(t.send("sam", { ...sam, avatar: t.room.seats[0].avatar })).toMatch("Pick another");
  expect(t.send("sam", { ...sam, avatar: free[0] })).toBeUndefined();
  expect(new Set(avatars()).size).toBe(8);
});

// Computers with personalities (docs/design/computers.md)

const others: Tile[] = [[8, 0], [8, 1], [7, 1]];
const walking = { lines: [[[9, 1]]] as Tile[][], hands: [[[1, 0]], others] as Tile[][] };
const calls = (t: Table) => t.events.filter(({ type }) => type === "calledOut");

test("new computers have different personalities, and only the host can change one", () => {
  const t = new Table("Ari", "Reece");
  for (let i = 0; i < 4; i++) t.send("ari", { type: "addComputer" });
  const personalities = t.room.seats.map(({ personality }) => personality);
  expect(personalities.slice(0, 2)).toEqual([null, null]);
  expect(new Set(personalities.slice(2)).size).toBe(4);
  const change = { type: "setPersonality", seat: "Computer 2", personality: "kind" } as const;
  expect(t.send("reece", change)).toBe("Only the host can do that");
  expect(t.send("ari", { ...change, seat: "Reece" })).toBe("Reece isn't a computer");
  expect(t.send("ari", change)).toBeUndefined();
  expect(t.room.seats[3].personality).toBe("kind");
  const seen = () => JSON.parse(JSON.stringify(screenFor(t.room, "reece")));
  expect(seen().seats[3].personality).toBe("kind");

  t.send("ari", { type: "start" });
  expect(seen().view.players[3].personality).toBe("kind");
  t.here.add("sam");
  t.send("sam", { type: "takeOver", seat: "Computer 2", name: "Sam" });
  expect(t.room.seats[3].personality).toBe(null);
  const oneTap = oneTapRoom("july", { name: "" }, "you", 0, seeded(3)).seats.map((seat) => seat.personality);
  expect([oneTap[0], new Set(oneTap.slice(1)).size]).toEqual([null, 3]);
});

test("a difficult computer catches you after 4 seconds, and waits to play until then", () => {
  const t = Table.with("Ari", "difficult");
  t.play(table({ ...walking, turn: 1 }));
  t.pass(times.computerCallsOut - 1);
  // It would have played by now, and that would have ended the chance.
  expect(t.events).toEqual([]);
  t.pass(1);
  expect(t.events).toEqual([{ type: "calledOut", seat: 0, by: 1, right: true, drew: 2 }]);
  t.pass(times.computerMoves);
  expect(t.events.length).toBeGreaterThan(1);
});

test("if you say it in time, nobody calls", () => {
  const t = Table.with("Ari", "difficult");
  t.play(table({ ...walking, turn: 1 }));
  t.pass(times.computerCallsOut - 1);
  expect(t.send("ari", { type: "sayWalking" })).toBeUndefined();
  t.pass(minute);
  expect(calls(t)).toEqual([]);
});

test("only the computer that would end your chance waits", () => {
  const t = Table.with("Ari", "kind", "difficult");
  const hands: Tile[][] = [[[1, 0]], others, [[7, 2], [7, 3], [6, 3]]];
  t.play(table({ hands, lines: walking.lines, turn: 1 }));
  t.pass(times.computerMoves);
  expect(t.events.length).toBeGreaterThan(0);
  expect(calls(t)).toEqual([]);
  t.pass(times.computerCallsOut - times.computerMoves);
  expect(calls(t)).toMatchObject([{ seat: 0, by: 2 }]);
});

test("you get the whole 4 seconds after you come back, or take over a computer", () => {
  const t = Table.with("Ari", "difficult");
  t.play(table({ ...walking, turn: 1 }));
  t.pass(1_000);
  t.leavePage("ari");
  t.pass(minute / 2);
  t.return("ari");
  t.pass(times.computerCallsOut - 1);
  expect(calls(t)).toEqual([]);
  t.pass(1);
  expect(calls(t).length).toBe(1);

  const u = Table.with("Ari", "forgetful", "difficult");
  u.random = () => 0;
  u.play(table({ hands: [others, [[1, 0]], [[7, 2], [7, 3]]], lines: [[], [[9, 1]]] }));
  u.pass(times.computerCallsOut - 200);
  u.here.add("sam");
  expect(u.send("sam", { type: "takeOver", seat: "Computer 1", name: "Sam" })).toBeUndefined();
  u.pass(times.computerCallsOut - 1);
  expect(calls(u)).toEqual([]);
  u.pass(1);
  expect(calls(u)).toMatchObject([{ seat: 1, by: 2, right: true }]);
});

test("the 4 seconds don't run while you can't say it", () => {
  // Reece plays, so Ari's turn starts, and takes it back much later.
  const t = new Table("Ari", "Reece");
  t.send("ari", { type: "addComputer" });
  t.send("ari", { type: "setPersonality", seat: "Computer 1", personality: "difficult" });
  t.send("ari", { type: "moveSeat", seat: "Computer 1", by: -1 });
  const hands: Tile[][] = [[[1, 0]], [[7, 2], [7, 3]], [[9, 8], [8, 1], [7, 0]]];
  t.play(table({ hands, lines: walking.lines, turn: 2 }));
  t.pass(500);
  expect(t.send("reece", play(9, 8, 2))).toBeUndefined();
  t.pass(10_000);
  expect(t.send("reece", { type: "takeBack" })).toBeUndefined();
  t.pass(times.computerCallsOut - 1);
  expect(calls(t)).toEqual([]);
  t.pass(1);
  expect(calls(t).length).toBe(1);

  // Ari's phone is locked when Sam takes over a computer. The others don't wait for Ari.
  const u = Table.with("Ari", "kind", "difficult", "kind");
  const four: Tile[][] = [[[1, 0]], others, [[7, 2], [7, 3], [6, 3]], [[5, 4], [5, 3], [4, 3]]];
  u.play(table({ hands: four, lines: walking.lines, turn: 1 }));
  u.pass(1_000);
  u.leavePage("ari");
  u.pass(minute / 2);
  u.here.add("sam");
  expect(u.send("sam", { type: "takeOver", seat: "Computer 1", name: "Sam" })).toBeUndefined();
  u.pass(minute);
  expect(calls(u)).toEqual([]);
});

test("how often each one calls you out", () => {
  const rate = (personality: Personality) => {
    const called = Array.from({ length: 300 }, (_, seed) => {
      const t = Table.with("Ari", personality);
      t.random = seeded(seed);
      t.play(table({ ...walking, turn: 1 }));
      return t.room.seats[0].suspected!.callers.length;
    });
    return called.reduce((sum, n) => sum + n, 0) / called.length;
  };
  expect([rate("kind"), rate("difficult")]).toEqual([0, 1]);
  expect(rate("sneaky")).toBeCloseTo(0.5, 1);
  expect(rate("forgetful")).toBeCloseTo(0.2, 1);
});

test("a take-back doesn't make a computer think again", () => {
  const t = Table.with("Ari", "forgetful");
  t.random = () => 0;
  const hands: Tile[][] = [[[9, 8], [8, 0], [8, 1]], [[1, 0]]];
  t.play(table({ hands, lines: [[], [[9, 1]]] }));
  const { forgot } = t.room.seats[1].suspected!;
  expect(forgot).toBe(true);
  t.random = () => 0.99;
  expect(t.send("ari", play(9, 8, 0))).toBeUndefined();
  expect(t.send("ari", { type: "takeBack" })).toBeUndefined();
  expect(t.room.seats[1].suspected).toMatchObject({ forgot: true });
  expect(t.events.some(({ type }) => type === "saidWalking")).toBe(false);
});

test("if someone takes over the computer that would call, another one does", () => {
  const t = Table.with("Ari", "difficult", "difficult");
  const hands: Tile[][] = [[[1, 0]], others, [[7, 2], [7, 3]]];
  t.play(table({ hands, lines: walking.lines, turn: 1 }));
  t.here.add("sam");
  expect(t.send("sam", { type: "takeOver", seat: "Computer 1", name: "Sam" })).toBeUndefined();
  t.pass(times.computerCallsOut);
  expect(calls(t)).toMatchObject([{ seat: 0, by: 2 }]);
});

test("a wrong call isn't repeated by the other computers", () => {
  const t = Table.with("Ari", "difficult", "difficult", "difficult");
  const hands: Tile[][] = [[[2, 0]], others, [[6, 6], [6, 5]], [[5, 4], [4, 3]]];
  t.play(table({ hands, lines: walking.lines, turn: 1 }));
  t.pass(times.computerCallsOut);
  expect(calls(t)).toEqual([{ type: "calledOut", seat: 0, by: 1, right: false, drew: 0 }]);
  while (t.room.game!.turn.seat !== 0) t.pass(1_000);
  expect(calls(t).length).toBe(1);
});

test("kind never calls you out, and computers wait for someone to be here", () => {
  const t = Table.with("Ari", "kind");
  t.play(table({ ...walking, turn: 1 }));
  t.pass(times.computerCallsOut);
  expect(calls(t)).toEqual([]);
  const u = Table.with("Ari", "difficult");
  u.play(table({ ...walking, turn: 1 }));
  u.leavePage("ari");
  u.pass(minute / 2);
  expect(u.events).toEqual([]);
});

test("a forgetful computer often forgets, and doesn't change its mind", () => {
  const forgot = Array.from({ length: 300 }, (_, seed) => {
    const t = Table.with("Ari", "forgetful");
    t.random = seeded(seed);
    t.play(table({ hands: [others, [[1, 0]]], lines: [[], [[9, 1]]] }));
    const { length } = t.events;
    for (let i = 0; i < 20; i++) t.settle();
    expect(t.events.length).toBe(length);
    return length === 0;
  }).filter(Boolean).length;
  expect(forgot / 300).toBeCloseTo(0.6, 1);
  for (const personality of ["kind", "sneaky", "difficult"] as const) {
    const t = Table.with("Ari", personality);
    t.play(table({ hands: [others, [[1, 0]]], lines: [[], [[9, 1]]] }));
    expect(t.events).toEqual([{ type: "saidWalking", seat: 1 }]);
  }
});

test("a computer filling in never calls anyone out", () => {
  const t = new Table("Ari", "Reece");
  t.play(table({ ...walking, turn: 1 }));
  t.send("reece", { type: "leave" });
  t.send("ari", { type: "letComputerPlay", seat: 1 });
  t.pass(times.computerMoves);
  expect(t.events.length).toBeGreaterThan(1);
  expect(calls(t)).toEqual([]);
});

test("nothing anyone is sent or told depends on tiles they can't see", () => {
  const random = seeded(7);
  const t = new Table("Ari", "Reece", "Ana");
  t.send("ari", { type: "start" });
  t.arrive("Sam");
  const tries: RoomMessage[] = [
    ...[0, 1, 2].flatMap((line) => [play(9, 8, line), play(5, 5, line), play(3, 1, line)]),
    ...[0, 1, 2].map((seat) => ({ type: "callOut", seat }) as const),
    ...(["draw", "pass", "takeBack", "sayWalking", "nextRound"] as const).map((type) => ({ type })),
  ];
  for (let step = 0; step < 300; step++) {
    const game = t.room.game!;
    for (const [seat, key] of [...["ari", "reece", "ana"].entries(), [-1, "sam"] as const]) {
      const hidden = [...game.bones, ...game.players.flatMap(({ hand }, i) => (i === seat ? [] : hand))]
        .sort(() => random() - 0.5);
      const redealt = structuredClone(t.room);
      for (const [i, player] of redealt.game!.players.entries()) {
        if (i !== seat) player.hand = hidden.splice(0, player.hand.length);
      }
      redealt.game!.bones = hidden;
      expect(screenFor(redealt, key)).toEqual(screenFor(t.room, key));
      const answers = [t.room, redealt].map((room) =>
        tries.map((message) => {
          const refused = receive(structuredClone(room), key, message, 0, seeded(1));
          // Being told you caught someone does depend on their tile. That's the rule (R11).
          return refused ?? "allowed";
        }),
      );
      expect(answers[1]).toEqual(answers[0]);
    }
    const seat = game.turn.seat;
    const before = t.room.seats[seat].key;
    t.room.seats[seat].key = null;
    playComputers(t.room, Infinity, times, random);
    t.room.seats[seat].key = before;
    if (t.room.game!.result && t.send("ari", { type: "nextRound" })) break;
  }
});
