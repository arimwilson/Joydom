import { expect, test } from "vitest";
import { startNews, tipFor, tips } from "../src/client/tips";
import { type Game, type Tile, newGame } from "../src/game/game";
import { viewFor } from "../src/game/view";
import { names, ok, play, seeded, table } from "./helpers";

// When each tip shows (docs/design/hand.md §5). Ari is seat 0, and starts on 9.

const others: Tile[] = [[5, 1], [8, 0], [3, 1]];
const tip = (game: Game, seen: string[] = []) => tipFor(viewFor(game, 0), seen)?.name ?? null;

const canPlay = () => table({ hands: [[[9, 3], [4, 2]], others], pennies: [1] });
const waiting = () => table({ hands: [[[4, 2], [5, 4]], others], turn: 1 });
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
    ["goal", waiting()],
  ];
  for (const [name, game] of cases) expect(tip(game)).toBe(name);
  expect(tip(waiting(), ["goal"])).toBe("arrange");

  // These two matter on turns when an earlier one would show first.
  expect(tip(canPlay(), ["turn"])).toBe("openLine");
  expect(tip(table({ hands: [[[4, 2]], others], pennies: [0], turn: 1 }))).toBe("myPenny");
  expect(new Set([...cases.map(([name]) => name), "openLine", "myPenny", "arrange"]).size).toBe(tips.length);
});

test("you don't see one twice", () => {
  expect(tip(canPlay(), ["turn", "openLine", "goal"])).toBe(null);
  expect(tip(stuck([[1, 0]]), ["draw", "goal"])).toBe(null);
});

test("the starting double fits every line, but there's no penny on them", () => {
  const game = table({ hands: [[[9, 9], [4, 2]], others] });
  game.started = false;
  expect(tip(game, ["start", "turn", "goal"])).toBe(null);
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

// Why a round starts on a lower double, or with extra tiles (R2).

test("the strip says which double was missing, once you can know which one starts", () => {
  const game = table({ hands: [[[7, 7], [4, 2]], others], turn: 0 });
  game.startingDoubles = [7];
  game.started = false;
  const news = (seat: number, of = game) => startNews(viewFor(of, seat));
  const why = "Nobody had the double 9, so the double 7 starts. We’ll try the 9 again next round.";
  // Ari has it, and nobody else is told until it's played.
  expect([news(0), news(1)]).toEqual([why, null]);
  const started = ok(game, 0, play(7, 7, 0));
  // It stays until you've made a move. Starting is one.
  expect([news(0, started), news(1, started)]).toEqual([null, why]);
  const later = structuredClone(started);
  later.events.push({ type: "drew", seat: 1 });
  expect(news(1, later)).toBe(null);
  // There's no next round after the last.
  started.startingDoubles = [9, 8, 6];
  expect(news(1, started)).toBe("Nobody had the double 7, so the double 6 starts.");
  // The one everybody expects needs no explaining.
  started.startingDoubles = [9];
  expect(news(1, started)).toBe(null);
});

test("it says how many tiles everyone drew before the round", () => {
  const drew = (...seats: number[]) => {
    const game = table({ hands: [[[4, 2]], [[5, 1]], [[3, 1]]], turn: 1 });
    game.startingDoubles = [9, 8, 7, 4];
    game.rounds = 10;
    game.started = false;
    game.events = seats.map((seat) => ({ type: "drew", seat }));
    // Something that isn't a draw doesn't count.
    game.events.push({ type: "computerPlaying", seat: 2 });
    return game;
  };
  const unused = "Nobody had an unused double to start with, so";
  const twice = drew(0, 1, 2, 0, 1, 2);
  expect(startNews(viewFor(twice, 0))).toBe(`${unused} everyone drew 2.`);
  // When bones run short, not everyone gets the same.
  expect(startNews(viewFor(drew(0, 1, 2, 1), 0))).toBe(`${unused} people drew until someone did.`);
  twice.started = true;
  twice.events.push({ type: "started", seat: 1, tile: [4, 4] });
  expect(startNews(viewFor(twice, 0))).toBe(
    `${unused} everyone drew 2. There’s still no double 6, so the double 4 starts.`,
  );
});

test("in real deals, it always matches what happened", () => {
  let lower = 0;
  for (let seed = 0; seed < 200; seed++) {
    const game = newGame(names(4), "quick", seeded(seed));
    const [double] = game.startingDoubles;
    const has = (n: number) => game.players.some(({ hand }) => hand.some(([a, b]) => a === n && b === n));
    const news = startNews(viewFor(game, game.turn.seat));
    expect(news === null).toBe(has(9));
    if (news) expect(news).toContain(`so the double ${double} starts`);
    lower += Number(news !== null);
  }
  expect(lower).toBeGreaterThan(20);
});
