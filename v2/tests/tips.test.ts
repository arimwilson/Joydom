import { expect, test } from "vitest";
import { tipFor, tips } from "../src/client/tips";
import type { Game, Tile } from "../src/game/game";
import { viewFor } from "../src/game/view";
import { ok, play, table } from "./helpers";

// When each tip shows (docs/design/hand.md §5). Ari is seat 0, and starts on 9.

const others: Tile[] = [[5, 1], [8, 0], [3, 1]];
const tip = (game: Game, seen: string[] = []) => tipFor(viewFor(game, 0), seen)?.name ?? null;

const canPlay = () => table({ hands: [[[9, 3], [4, 2]], others], pennies: [1] });
const stuck = (bones: Tile[]) => table({ hands: [[[4, 2], [5, 4]], others], bones });

test("each tip shows when it matters", () => {
  const starting = table({ hands: [[[9, 9], [4, 2]], others] });
  starting.started = false;
  const oneLeft = table({ hands: [[[4, 2]], others], lines: [[[9, 4]]], turn: 1 });
  const theyHaveOne = table({ hands: [[[4, 2], [5, 4]], [[5, 1]]] });
  const double = table({ hands: [[[3, 3], [3, 1], [4, 2]], others], lines: [[[9, 3]]] });

  const cases: [string, Game][] = [
    ["walking", oneLeft],
    ["callOut", theyHaveOne],
    ["draw", stuck([[1, 0]])],
    ["pass", stuck([])],
    ["start", starting],
    ["follow", ok(double, 0, play(3, 3, 0))],
    ["turn", canPlay()],
    ["arrange", table({ hands: [[[4, 2], [5, 4]], others], turn: 1 })],
  ];
  for (const [name, game] of cases) expect(tip(game)).toBe(name);

  // These two matter on turns when an earlier one would show first.
  expect(tip(canPlay(), ["turn"])).toBe("openLine");
  expect(tip(table({ hands: [[[4, 2]], others], pennies: [0], turn: 1 }))).toBe("myPenny");
  expect(new Set([...cases.map(([name]) => name), "openLine", "myPenny"]).size).toBe(tips.length);
});

test("you don't see one twice", () => {
  expect(tip(canPlay(), ["turn", "openLine"])).toBe(null);
  expect(tip(stuck([[1, 0]]), ["draw"])).toBe(null);
});

test("the starting double fits every line, but there's no penny on them", () => {
  const game = table({ hands: [[[9, 9], [4, 2]], others] });
  game.started = false;
  expect(tip(game, ["start", "turn"])).toBe(null);
});

test("a double from an earlier turn doesn't have to be followed", () => {
  const hands: Tile[][] = [[[9, 9], [9, 4], [3, 3], [3, 1]], [[8, 0], [7, 0]]];
  const game = table({ hands, lines: [[[9, 3]]], bones: [], pennies: [0] });
  game.events = [{ type: "played", seat: 0, tile: [3, 3], line: 0 }, { type: "passed", seat: 1 }];
  expect(tip(game)).toBe("turn");
});

test("nothing shows between rounds", () => {
  const over = ok(table({ hands: [[[9, 3]], others] }), 0, play(9, 3, 0));
  expect(tip(over)).toBe(null);
});
