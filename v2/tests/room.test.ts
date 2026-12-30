import { expect, test } from "vitest";
import type { Game } from "../src/game/game";
import { AVATARS, type Avatar } from "../src/game/view";
import {
  type Room,
  type RoomMessage,
  newRoom,
  nextDue,
  playComputer,
  receive,
  screenFor,
  settle,
} from "../src/server/room";
import { times } from "../src/server/times";
import { play, seeded, table } from "./helpers";

// Who sits where, who's here, and what's due (§6), with a pretend clock. Everyone's key is their
// name in small letters.

class Table {
  room: Room = newRoom(0);
  now = 0;
  here = new Set<string>();
  private random = seeded(1);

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
      playComputer(this.room, this.now, times, this.random);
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
    playComputer(t.room, Infinity, times, random);
    t.room.seats[seat].key = before;
    if (t.room.game!.result && t.send("ari", { type: "nextRound" })) break;
  }
});
