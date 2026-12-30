import { expect, test } from "vitest";
import { type Game, type GameEvent, type Tile, isGameOver } from "../src/game/game";
import type { Reaction } from "../src/game/reactions";
import { PERSONALITIES, type Personality, viewFor } from "../src/game/view";
import { chooseMove, chooseReaction, opens } from "../src/server/computer";
import { deal, names, ok, play, seeded, table } from "./helpers";

// The plain computer player (§7). It's seat 0, and the starting double is 9-9.

const choice = (game: Game, personality: Personality | null = null) =>
  chooseMove(viewFor(game, 0), personality);

test("goes out if it can, even on someone else's line", () => {
  const lines: Tile[][] = [[[9, 5]], [[9, 3]]];
  expect(choice(table({ hands: [[[3, 1]], [[0, 0]]], lines, pennies: [1] }))).toEqual(play(3, 1, 1));
  // A double and its follow go out in one turn.
  const hands: Tile[][] = [[[5, 3], [3, 3]], [[0, 0]]];
  expect(choice(table({ hands, lines, pennies: [1] }))).toEqual(play(3, 3, 1));
});

test("prefers its own line, then its highest tile", () => {
  const lines: Tile[][] = [[[9, 5]], [[9, 8]]];
  const hands: Tile[][] = [[[8, 7], [5, 4], [5, 1]], [[0, 0]]];
  expect(choice(table({ hands, lines, pennies: [1] }))).toEqual(play(5, 4, 0));
  const elsewhere: Tile[][] = [[[8, 7], [8, 1], [2, 1]], [[0, 0]]];
  expect(choice(table({ hands: elsewhere, lines, pennies: [1] }))).toEqual(play(8, 7, 1));
});

test("plays a double first when it can follow it", () => {
  const lines: Tile[][] = [[[9, 5]], [[9, 8]]];
  const follow: Tile[][] = [[[9, 5], [5, 5], [2, 1]], [[0, 0]]];
  expect(choice(table({ hands: follow, lines }))).toEqual(play(5, 5, 0));
  const alone: Tile[][] = [[[5, 5], [2, 1], [1, 0]], [[0, 0]]];
  expect(choice(table({ hands: alone, lines }))).toEqual(play(5, 5, 0));
});

test("draws or passes when nothing fits", () => {
  const hands: Tile[][] = [[[2, 1]], [[0, 0]]];
  expect(choice(table({ hands }))).toEqual({ type: "draw" });
  expect(choice(table({ hands, bones: [] }))).toEqual({ type: "pass" });
});

// Personalities (docs/design/computers.md §3)

/** Reece has a penny, and has shown they have none of the numbers their line ended in then. */
function withReece(line: Tile[], stuckAfter: number, hand: Tile[]) {
  const game = table({ hands: [hand, [[7, 0], [6, 0]]], lines: [[[9, 5]], line], pennies: [1] });
  const stuck: GameEvent = { type: "couldNotPlay", seat: 1 };
  game.events = line.map((tile): GameEvent => ({ type: "played", seat: 0, tile, line: 1 }));
  game.events.splice(stuckAfter, 0, stuck);
  return game;
}

test("kind opens a line that someone is stuck on, and sneaky plays on its own", () => {
  const game = withReece([[9, 3]], 1, [[5, 4], [3, 1]]);
  expect(choice(game, "kind")).toEqual(play(3, 1, 1));
  expect(choice(game, "sneaky")).toEqual(play(5, 4, 0));
});

test("sneaky leaves its own line to block someone, and kind doesn't", () => {
  // Reece was stuck on the 9.
  const game = withReece([[9, 6], [6, 3]], 0, [[5, 4], [9, 3]]);
  expect(choice(game, "sneaky")).toEqual(play(9, 3, 1));
  expect(choice(game, "kind")).toEqual(play(5, 4, 0));
});

test("difficult gets rid of what it can't play later, and keeps its own run", () => {
  const lines: Tile[][] = [[[9, 5]], [[9, 8]]];
  const hands: Tile[][] = [[[5, 1], [2, 1], [2, 0], [8, 6]], [[7, 0], [6, 0]]];
  const game = table({ hands, lines, pennies: [1] });
  expect(choice(game, "difficult")).toEqual(play(8, 6, 1));
  expect(choice(game)).toEqual(play(5, 1, 0));
});

test("every personality goes out if it can", () => {
  const lines: Tile[][] = [[[9, 5]], [[9, 3]]];
  for (const personality of PERSONALITIES) {
    const one = table({ hands: [[[3, 1]], [[0, 0]]], lines, pennies: [1] });
    expect(choice(one, personality)).toEqual(play(3, 1, 1));
    const two = table({ hands: [[[5, 3], [3, 3]], [[0, 0]]], lines, pennies: [1] });
    expect(choice(two, personality)).toEqual(play(3, 3, 1));
  }
});

/** Each player's total after a Full game, and how open each left other people's lines. */
function playGame(players: (Personality | null)[], seed: number) {
  const random = seeded(seed);
  let game = deal(names(players.length), "full", random);
  const opened: number[][] = players.map(() => []);
  while (!isGameOver(game)) {
    const { seat } = game.turn;
    const view = viewFor(game, seat);
    const move = game.result ? ({ type: "nextRound" } as const) : chooseMove(view, players[seat]);
    if (move.type === "play" && move.line !== seat) opened[seat].push(opens(view, move));
    game = ok(game, seat, move, random);
  }
  return { totals: game.players.map(({ total }) => total), opened };
}

const average = (all: number[]) => all.reduce((sum, n) => sum + n, 0) / all.length;

test("over many games, each one plays the way it should", () => {
  const games = Array.from({ length: 60 }, (_, i) => {
    // Everyone gets every seat equally often.
    const seats = PERSONALITIES.map((_, seat) => PERSONALITIES[(seat + i) % 4]);
    const { opened } = playGame(seats, i);
    return (who: Personality) => opened[seats.indexOf(who)];
  });
  const opened = (who: Personality) => average(games.flatMap((game) => game(who)));
  expect(opened("kind")).toBeGreaterThan(opened("sneaky") + 1);
});

test("difficult beats plain computers by a lot", () => {
  const totals = Array.from({ length: 60 }, (_, i) => {
    const seats = [0, 1, 2, 3].map((seat) => (seat === i % 4 ? "difficult" : null));
    const { totals } = playGame(seats, i);
    return { difficult: totals.splice(i % 4, 1)[0], plain: average(totals) };
  });
  const difficult = average(totals.map((each) => each.difficult));
  expect(difficult).toBeLessThan(0.8 * average(totals.map((each) => each.plain)));
});

/** How often each reaction comes, out of 1, for whoever sits in this seat. */
function reactionsTo(game: Game, seat: number, personality: Personality) {
  const random = seeded(5);
  const counts: Partial<Record<Reaction, number>> = {};
  for (let i = 0; i < 2_000; i++) {
    const reaction = chooseReaction(viewFor(game, seat), personality, random);
    if (reaction) counts[reaction] = (counts[reaction] ?? 0) + 1 / 2_000;
  }
  return counts;
}

test("what each one shows when its own line opens", () => {
  const hands: Tile[][] = [[[9, 5], [2, 0], [1, 0]], [[5, 3], [8, 7]]];
  const opened = ok(table({ hands, pennies: [1] }), 0, play(9, 5, 1));
  const shows = (who: Personality) => reactionsTo(opened, 1, who);
  expect(shows("kind")).toEqual({ joy: expect.closeTo(0.7, 1) });
  expect(shows("forgetful")).toEqual({ joy: expect.closeTo(0.4, 1) });
  // Half of what Sneaky shows is a bluff, and a third of what Difficult does.
  expect(shows("sneaky")).toEqual({
    sneaky: expect.closeTo(0.35, 1),
    sadness: expect.closeTo(0.35, 1),
  });
  expect(shows("difficult")).toEqual({
    joy: expect.closeTo(0.2, 1),
    sadness: expect.closeTo(0.1, 1),
  });
  // Playing on Reece's line is something only Sneaky is proud of.
  expect(reactionsTo(opened, 0, "sneaky")).toEqual({ sneaky: expect.closeTo(0.35, 1) });
  expect(reactionsTo(opened, 0, "kind")).toEqual({});
});

test("what each one shows when its own line is blocked, or someone is caught", () => {
  const hands: Tile[][] = [[[9, 5], [2, 0], [1, 0]], [[9, 3], [8, 7]]];
  const blocked = ok(table({ hands, pennies: [1] }), 0, play(9, 5, 1));
  const shows = (who: Personality) => reactionsTo(blocked, 1, who);
  expect(shows("kind")).toEqual({ sadness: expect.closeTo(0.7, 1) });
  // The bluff
  expect(shows("sneaky")).toEqual({ shock: expect.closeTo(0.35, 1), joy: expect.closeTo(0.35, 1) });
  const walking = table({ hands: [[[1, 0]], [[4, 0], [4, 1]]], lines: [[[9, 1]]], turn: 1 });
  const caught = ok(walking, 1, { type: "callOut", seat: 0 });
  expect(reactionsTo(caught, 1, "kind")).toEqual({ sympathy: expect.closeTo(0.8, 1) });
  expect(reactionsTo(caught, 0, "kind")).toEqual({ sadness: expect.closeTo(0.8, 1) });
});

test("a play that was taken back doesn't say what someone doesn't have", () => {
  // Reece's line ended in 6 only for a moment, and was a 9 when they were stuck.
  const game = withReece([[9, 3]], 0, [[5, 4], [9, 6], [6, 3]]);
  game.events.unshift({ type: "played", seat: 1, tile: [9, 6], line: 1 }, { type: "tookBack", seat: 1 });
  expect(choice(game, "sneaky")).toEqual(play(5, 4, 0));
});
