import { expect, test } from "vitest";
import { tipFor, tips } from "../src/client/tips";
import type { Game, Tile } from "../src/game/game";
import { viewFor } from "../src/game/view";
import { ok, play, table } from "./helpers";

// When each tip shows (docs/design/hand.md §5). Ari is seat 0, and starts on 9.

const others: Tile[] = [[5, 1], [8, 0], [3, 1]];
const tip = (game: Game, seen: string[] = [], showing: string | null = null) =>
  tipFor(viewFor(game, 0), seen, showing)?.name ?? null;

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

test("each tip shows once, and stays while it matters", () => {
  expect(tip(canPlay(), ["turn"], "turn")).toBe("turn");
  expect(tip(canPlay(), ["turn", "openLine"])).toBe(null);
  expect(tip(stuck([[1, 0]]), ["draw"], "turn")).toBe(null);
});

test("a more important one takes its place", () => {
  expect(tip(stuck([[1, 0]]), ["arrange"], "arrange")).toBe("draw");
});

test("nothing shows between rounds", () => {
  const over = ok(table({ hands: [[[9, 3]], others] }), 0, play(9, 3, 0));
  expect(tip(over)).toBe(null);
});
