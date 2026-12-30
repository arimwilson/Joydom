import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { type Action, type Game, type Tile, act } from "../src/game/game";
import type { Personality } from "../src/game/view";
import { Feelings, computerReactions } from "../src/server/feelings";
import type { Reacted } from "../src/server/messages";
import { type Room, newRoom, receive, settle } from "../src/server/room";
import { times } from "../src/server/times";
import { play, seeded, table } from "./helpers";

// When computers show how they feel (docs/design/computers.md §4)

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const spare: Tile[] = [[2, 0], [3, 0], [4, 0]];
const long = times.computerReacts * 3;

/** Ari, some computers, and everything they show. It's Ari's turn. */
function gather(game: Game, ...computers: Personality[]) {
  const random = seeded(1);
  const room = newRoom("christmas", 0);
  receive(room, "ari", { type: "join", name: "Ari" }, 0, random);
  settle(room, new Set(["ari"]), 0, times, random);
  for (const personality of computers) {
    receive(room, "ari", { type: "addComputer" }, 0, random);
    room.seats.at(-1)!.personality = personality;
  }
  room.game = game;
  const shown: Reacted[] = [];
  // It always reacts, and never bluffs or waits longer than it has to.
  const feelings = new Feelings(room, times, () => 0, (reacted) => shown.push(reacted));
  const does = (seat: number, action: Action) => {
    const outcome = act(room.game!, seat, action, random);
    if ("refused" in outcome) throw new Error(outcome.refused);
    room.game = outcome.game;
    feelings.notice(room);
  };
  return { room, shown, does, feelings };
}

/** Ari can open Computer 1's line. */
const canOpen = () =>
  table({ hands: [[[9, 5], ...spare], [[5, 1], [8, 7]], [[9, 7], [8, 6]]], pennies: [1], turn: 0 });

test("they show how they feel about a play on their line once it can't be taken back", () => {
  const { shown, does } = gather(canOpen(), "kind", "kind");
  does(0, play(9, 5, 1));
  vi.advanceTimersByTime(60_000);
  expect(shown).toEqual([]);
  does(1, play(5, 1, 1));
  vi.advanceTimersByTime(times.computerReacts - 1);
  expect(shown).toEqual([]);
  vi.advanceTimersByTime(long);
  expect(shown).toEqual([{ seat: 1, reaction: "joy" }]);
});

test("they never show how they felt about a play that was taken back", () => {
  const { shown, does } = gather(canOpen(), "kind", "kind");
  for (let i = 0; i < 5; i++) {
    does(0, play(9, 5, 1));
    vi.advanceTimersByTime(1_500);
    does(0, { type: "takeBack" });
  }
  does(0, play(9, 5, 1));
  does(0, { type: "takeBack" });
  vi.advanceTimersByTime(60_000);
  expect(shown).toEqual([]);
});

const goesOut = (players: number) =>
  table({ hands: [[[9, 1]], ...Array(players - 1).fill(spare)].slice(0, 4) as Tile[][] });

test("they react once to something big, after a moment", () => {
  const { room, shown, does, feelings } = gather(goesOut(3), "kind", "kind");
  const before = JSON.stringify(room.seats);
  does(0, play(9, 1, 0));
  feelings.notice(room);
  vi.advanceTimersByTime(times.computerReacts - 1);
  expect(shown).toEqual([]);
  vi.advanceTimersByTime(60_000);
  expect(shown).toEqual([1, 2].map((seat) => ({ seat, reaction: "applause" })));
  expect(JSON.stringify(room.seats)).toBe(before);
});

test("something that isn't a move doesn't make them react again", () => {
  const game = table({ hands: [[[1, 0]], [[9, 5], ...spare], spare], lines: [[[9, 1]]], turn: 1 });
  const { shown, does } = gather(game, "difficult", "kind");
  does(1, { type: "callOut", seat: 0 });
  vi.advanceTimersByTime(60_000);
  const count = shown.length;
  expect(shown).toContainEqual({ seat: 2, reaction: "sympathy" });
  // Ari has three tiles now, so make Computer 1 say something that everyone hears.
  const { room, feelings } = gather(game, "kind");
  room.game!.events.push({ type: "saidWalking", seat: 1 });
  feelings.notice(room);
  vi.advanceTimersByTime(60_000);
  expect(shown.length).toBe(count);
});

test("after a restart, old news isn't news", () => {
  const { room, does } = gather(goesOut(3), "kind", "kind");
  does(0, play(9, 1, 0));
  const shown: Reacted[] = [];
  const again = new Feelings(room, times, () => 0, (reacted) => shown.push(reacted));
  again.notice(room);
  vi.advanceTimersByTime(60_000);
  expect(shown).toEqual([]);
});

test("someone who takes over a computer doesn't react by themselves", () => {
  const { room, shown, does } = gather(goesOut(3), "kind", "kind");
  does(0, play(9, 1, 0));
  room.seats[1].personality = null;
  vi.advanceTimersByTime(60_000);
  expect(shown.map(({ seat }) => seat)).toEqual([2]);
});

test("nobody reacts if nobody is here to see it", () => {
  const { room, shown, does } = gather(goesOut(3), "kind", "kind");
  room.seats[0].goneSince = 0;
  does(0, play(9, 1, 0));
  vi.advanceTimersByTime(60_000);
  expect(shown).toEqual([]);
});

test("no more than three react to the same thing", () => {
  const seat = (room: Room) => room.seats.at(-1)!;
  const { room } = gather(goesOut(2), "kind");
  const outcome = act(room.game!, 0, play(9, 1, 0), seeded(1));
  room.game = (outcome as { game: Game }).game;
  // Four more computers, with nothing in front of them.
  for (let i = 0; i < 4; i++) {
    room.seats.push({ ...seat(room) });
    room.game.players.push({ ...room.game.players[1] });
  }
  expect(computerReactions(room, () => 0).length).toBe(3);
});
