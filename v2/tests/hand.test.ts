import { expect, test } from "vitest";
import { type Order, arrange, ifThisRound, moveTile } from "../src/client/hand";
import { tileName } from "../src/client/Domino";
import type { Game, Tile } from "../src/game/game";
import { viewFor } from "../src/game/view";
import { ok, play, table } from "./helpers";

// The order you keep your hand in (docs/design/hand.md §4). Ari is seat 0, and it's Ari's turn.

const hand: Tile[] = [[4, 2], [9, 3], [7, 7], [7, 5], [6, 1]];
const start = () => table({ hands: [hand, [[1, 1], [8, 0]]] });

const shown = (game: Game, order: Order) =>
  arrange(viewFor(game, 0).hand, order).map(({ tile }) => tileName(tile));

test("your hand is sorted until you change it", () => {
  expect(shown(start(), null)).toEqual(["9-3", "7-7", "7-5", "6-1", "4-2"]);
});

test("a tile goes where you put it", () => {
  const view = viewFor(start(), 0);
  const cases: [Tile, number, string[]][] = [
    [[4, 2], 0, ["4-2", "9-3", "7-7", "7-5", "6-1"]],
    [[9, 3], 4, ["7-7", "7-5", "6-1", "4-2", "9-3"]],
    [[7, 7], 2, ["9-3", "7-5", "7-7", "6-1", "4-2"]],
    [[7, 7], 1, ["9-3", "7-7", "7-5", "6-1", "4-2"]],
  ];
  for (const [tile, to, expected] of cases) {
    expect(shown(start(), moveTile(view, null, tile, to))).toEqual(expected);
  }
});

test("once you've changed it, a tile you draw goes at the right end", () => {
  const order = moveTile(viewFor(start(), 0), null, [4, 2], 0);
  const drew = table({ hands: [[...hand, [8, 6]], [[1, 1], [8, 0]]] });
  expect(shown(drew, order)).toEqual(["4-2", "9-3", "7-7", "7-5", "6-1", "8-6"]);
  expect(shown(drew, null)).toEqual(["9-3", "8-6", "7-7", "7-5", "6-1", "4-2"]);
});

test("a tile you take back returns to where it was", () => {
  let game = start();
  const order = moveTile(viewFor(game, 0), null, [9, 3], 2);
  expect(shown(game, order)).toEqual(["7-7", "7-5", "9-3", "6-1", "4-2"]);
  game = ok(game, 0, play(9, 3, 0));
  expect(shown(game, order)).toEqual(["7-7", "7-5", "6-1", "4-2"]);
  game = ok(game, 0, { type: "takeBack" });
  expect(shown(game, order)).toEqual(["7-7", "7-5", "9-3", "6-1", "4-2"]);
});

test("an order you saved counts only in the same round", () => {
  let game = start();
  const order = moveTile(viewFor(game, 0), null, [9, 3], 2);
  expect(ifThisRound(order, viewFor(game, 0))).toBe(order);
  // You've played one of them, and drawn another.
  game = ok(game, 0, play(9, 3, 0));
  game.players[0].hand.push([8, 6]);
  expect(ifThisRound(order, viewFor(game, 0))).toBe(order);
  // A new round, or a new game at the same link, even if some tiles are the same.
  const next = table({ hands: [[[9, 3], [7, 7], [8, 1], [2, 1], [3, 0]], [[1, 1]]] });
  expect(ifThisRound(order, viewFor(next, 0))).toBe(null);
  expect(ifThisRound(null, viewFor(next, 0))).toBe(null);
});

test("that's true even if you changed the order after you played it", () => {
  let game = ok(start(), 0, play(9, 3, 0));
  const order = moveTile(viewFor(game, 0), null, [4, 2], 1);
  game = ok(game, 0, { type: "takeBack" });
  expect(shown(game, order)).toEqual(["9-3", "7-7", "4-2", "7-5", "6-1"]);
});
