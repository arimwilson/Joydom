import { expect, test } from "vitest";
import { type Action, type Game, act } from "../src/game/game";
import { describeUpdate } from "../src/game/log";
import { play, seeded, table } from "./helpers";

/** Takes these actions, and returns what the log says about each. */
function logged(game: Game, moves: [seat: number, action: Action][]): string[] {
  return moves.map(([seat, action]) => {
    const outcome = act(game, seat, action, seeded(1));
    const text = describeUpdate(game, seat, action, outcome);
    if ("game" in outcome) game = outcome.game;
    // Columns are lined up with spaces, which don't matter here.
    return text.replace(/ +/g, " ").trim();
  });
}

test("the log says what each player did and what came of it", () => {
  const game = table({
    hands: [[[5, 3], [6, 0], [4, 2]], [[8, 7], [9, 8]], [[9, 1]]],
    lines: [[[9, 5]], [[9, 3]], [[9, 1]]],
    pennies: [1],
    bones: [[4, 4], [7, 6]],
  });
  const log = logged(game, [
    [0, play(6, 0, 0)],
    [0, play(5, 3, 1)],
    [1, { type: "callOut", seat: 2 }],
    [0, { type: "takeBack" }],
    [0, play(5, 3, 0)],
    [1, { type: "pass" }],
  ]);
  expect(log).toEqual([
    "Ari plays 6-0 on own line. Refused: That tile doesn't fit there 5 3¢ 1 2 6-0 5-3 4-2",
    "Ari plays 5-3 on Reece's line, gets a penny, can't play on own 5¢ 5¢ 1 2 6-0 4-2",
    "Reece calls out Ana: right, they draw 4-4 7-6 5¢ 5¢ 1 0 9-8 8-7",
    "Ari takes back 5-3, loses their penny 5 3¢ 1 0 6-0 5-3 4-2",
    "Ari plays 5-3 on own line 3 3¢ 1 0 6-0 4-2",
    "Reece passes 3 3¢ 1 0 9-8 8-7",
  ]);
});

test("the log covers a round from the starting double to the scores", () => {
  const game = table({
    hands: [[[9, 9], [9, 5], [5, 5], [5, 1], [6, 0]], [[8, 7]], [[9, 6], [6, 1]]],
    bones: [[4, 3], [7, 2]],
  });
  game.started = false;
  const log = logged(game, [
    [0, play(9, 9, 0)],
    [2, { type: "callOut", seat: 1 }],
    [0, play(9, 5, 0)],
    [1, { type: "draw" }],
    [2, play(9, 6, 2)],
    [0, play(5, 5, 0)],
    [0, play(5, 1, 0)],
    [1, { type: "draw" }],
    [2, play(6, 1, 2)],
    [2, { type: "nextRound" }],
  ]);
  expect(log.slice(0, 8)).toEqual([
    "Ari starts the round with 9-9, has to follow it 9 9 9 2 9-5 6-0 5-5 5-1",
    "Ana calls out Reece: wrong 9 9 9 2 9-6 6-1",
    "Ari plays 9-5 on own line 5 9 9 2 6-0 5-5 5-1",
    "Reece draws 4-3, can't play, gets a penny 5 9¢ 9 1 8-7 4-3",
    "Ana plays 9-6 on own line 5 9¢ 6 1 6-1",
    "Ari plays 5-5 on own line, has to follow it 5 9¢ 6 1 6-0 5-1",
    "Ari plays 5-1 on own line 1 9¢ 6 1 6-0",
    "Reece draws 7-2, can't play 1 9¢ 6 0 8-7 7-2 4-3",
  ]);
  expect(log[8].split("\n").map((line) => line.trim())).toEqual([
    "Ana plays 6-1 on own line 1 9¢ 1 0",
    "",
    "Round over: Ana went out",
    "Ari +6, total 6",
    "Reece +31, total 31",
    "Ana +0, total 0",
  ]);
  expect(log[9]).toMatch(/^Round 2 of 3\n[^]*Ari is dealt - - - /);
});

test("the log says when a double that can't be followed also blocks the round", () => {
  const game = table({
    hands: [[[5, 5], [3, 2]], [[6, 4]]],
    lines: [[[9, 5]], [[9, 7]]],
    bones: [],
  });
  const [text] = logged(game, [[0, play(5, 5, 0)]]);
  expect(text).toContain("plays 5-5 on own line, can't follow it, gets a penny");
  expect(text).toContain("Round over: nobody can play, and Ari had the fewest pips");
});
