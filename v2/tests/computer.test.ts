import { expect, test } from "vitest";
import type { Game } from "../src/game/game";
import { viewFor } from "../src/game/view";
import { chooseMove } from "../src/server/computer";
import { play, table } from "./helpers";

// The plain computer player (§7). It's seat 0, and the starting double is 9-9.

const choice = (game: Game) => chooseMove(viewFor(game, 0));

test("goes out if it can, even on someone else's line", () => {
  const lines = [[[9, 5]], [[9, 3]]] as [number, number][][];
  expect(choice(table({ hands: [[[3, 1]], [[0, 0]]], lines, pennies: [1] }))).toEqual(play(3, 1, 1));
  // A double and its follow go out in one turn.
  const hands = [[[5, 3], [3, 3]], [[0, 0]]] as [number, number][][];
  expect(choice(table({ hands, lines, pennies: [1] }))).toEqual(play(3, 3, 1));
});

test("prefers its own line, then its highest tile", () => {
  const lines = [[[9, 5]], [[9, 8]]] as [number, number][][];
  const hands = [[[8, 7], [5, 4], [5, 1]], [[0, 0]]] as [number, number][][];
  expect(choice(table({ hands, lines, pennies: [1] }))).toEqual(play(5, 4, 0));
  const elsewhere = [[[8, 7], [8, 1], [2, 1]], [[0, 0]]] as [number, number][][];
  expect(choice(table({ hands: elsewhere, lines, pennies: [1] }))).toEqual(play(8, 7, 1));
});

test("plays a double first when it can follow it", () => {
  const lines = [[[9, 5]], [[9, 8]]] as [number, number][][];
  const follow = [[[9, 5], [5, 5], [2, 1]], [[0, 0]]] as [number, number][][];
  expect(choice(table({ hands: follow, lines }))).toEqual(play(5, 5, 0));
  const alone = [[[5, 5], [2, 1], [1, 0]], [[0, 0]]] as [number, number][][];
  expect(choice(table({ hands: alone, lines }))).toEqual(play(5, 5, 0));
});

test("draws or passes when nothing fits", () => {
  const hands = [[[2, 1]], [[0, 0]]] as [number, number][][];
  expect(choice(table({ hands }))).toEqual({ type: "draw" });
  expect(choice(table({ hands, bones: [] }))).toEqual({ type: "pass" });
});
