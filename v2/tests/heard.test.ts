import { expect, test } from "vitest";
import { heard } from "../src/client/sound/heard";
import type { Action, Game, GameEvent, Tile } from "../src/game/game";
import { type Sitter, viewFor } from "../src/game/view";
import type { Screen, SeatInfo } from "../src/server/messages";
import { ok, play, table } from "./helpers";

// What you hear when something happens (docs/design/sound.md §4). You're Ari, in seat 0.

const spare: Tile[] = [[1, 0], [2, 0]];
const at = (game: Game, sitters?: Sitter[]): Screen => ({
  type: "table",
  game: 1,
  theme: "july",
  view: viewFor(game, 0, sitters),
});
/** What you hear when this seat does something. */
const after = (game: Game, seat: number, action: Action) => heard(at(game), at(ok(game, seat, action)));

const yours = (hand: Tile[], more: Partial<Parameters<typeof table>[0]> = {}) =>
  table({ hands: [hand, [...spare], [...spare]], ...more });

test("moves", () => {
  expect(after(yours([[9, 5], [5, 1]]), 0, play(9, 5, 0))).toEqual(["placeTile"]);
  // Nothing follows it, so there's a penny.
  const double = yours([[5, 5], [2, 1]], { lines: [[[9, 5]]] });
  expect(after(double, 0, play(5, 5, 0))).toEqual(["placeDouble", "pennyOn"]);
  expect(after(yours([[2, 1], [4, 3]]), 0, { type: "draw" })).toEqual(["draw", "pennyOn"]);
  const stuck = yours([[4, 3], [2, 1]], { bones: [], lines: [[], [[9, 1]]] });
  expect(after(stuck, 0, { type: "pass" })).toEqual(["pass", "pennyOn"]);
  const penny = yours([[9, 5], [5, 1]], { pennies: [0] });
  expect(after(penny, 0, play(9, 5, 0))).toEqual(["placeTile", "pennyOff"]);
  const elsewhere = yours([[9, 5], [9, 1], [3, 1]], { pennies: [1] });
  expect(after(elsewhere, 0, play(9, 5, 1))).toEqual(["placeTile", "couldPlayOwn"]);
  const played = ok(yours([[9, 5], [5, 1]]), 0, play(9, 5, 0));
  expect(after(played, 0, { type: "takeBack" })).toEqual(["takeBack", "yourTurn"]);
});

test("your turn, but nobody else's", () => {
  const game = table({ hands: [[[4, 1], [4, 2]], [[9, 5], [5, 1]], [[9, 7], [7, 1]]], turn: 1 });
  expect(after(game, 1, play(9, 5, 1))).toEqual(["placeTile"]);
  expect(after(ok(game, 1, play(9, 5, 1)), 2, play(9, 7, 2))).toEqual(["placeTile", "yourTurn"]);
});

test("walking, being caught, and a wrong call", () => {
  const walking = yours([[1, 0]], { lines: [[[9, 1]]], turn: 1 });
  expect(after(walking, 0, { type: "sayWalking" })).toEqual(["walking"]);
  expect(after(walking, 1, { type: "callOut", seat: 0 })).toEqual(["caught"]);
  const not = yours([[2, 0]], { lines: [[[9, 1]]], turn: 1 });
  expect(after(not, 1, { type: "callOut", seat: 0 })).toEqual(["wrongCall"]);
});

test("shedding a lot of points", () => {
  const game = ok(yours([[7, 7], [8, 7], [2, 1], [8, 2]], { lines: [[[9, 7]]] }), 0, play(7, 7, 0));
  expect(after(game, 0, play(8, 7, 0))).toEqual(["placeTile", "sheddingBig"]);
  // You hear it even if it opened your line, or it was their last two tiles.
  const hands: Tile[][] = [[[7, 2], [3, 0]], [[8, 8], [8, 7]]];
  const theirs = table({ hands, lines: [[[9, 8]]], pennies: [0], turn: 1 });
  expect(after(ok(theirs, 1, play(8, 8, 0)), 1, play(8, 7, 0))).toEqual([
    "placeTile", "sheddingBig", "roundOver",
  ]); // prettier-ignore
  // A tile that was taken back doesn't get in the way.
  const mine = table({ hands: [[[8, 8], [8, 0], [8, 7], [2, 1]], spare], lines: [[[9, 8]]] });
  const redone = ok(ok(ok(mine, 0, play(8, 8, 0)), 0, play(8, 0, 0)), 0, { type: "takeBack" });
  expect(after(redone, 0, play(8, 7, 0))).toContain("sheddingBig");
  // Two turns don't add up.
  const apart = table({ hands: [[[4, 1], [4, 2]], [[8, 8], [9, 7], [1, 1]]], lines: [[], [[9, 8]]], turn: 1 });
  const passed = { ...ok(apart, 1, play(8, 8, 1)) };
  passed.events = [...passed.events, { type: "passed", seat: 0 }];
  passed.turn = { ...passed.turn, seat: 1 };
  passed.players[0].penny = true;
  expect(after(passed, 1, play(9, 7, 0))).not.toContain("sheddingBig");
});

test("the ends of rounds and games", () => {
  const last = yours([[9, 1]]);
  expect(after(last, 0, play(9, 1, 0))).toEqual(["placeTile", "roundWon"]);
  const theirs = table({ hands: [spare, [[9, 1]]], turn: 1 });
  expect(after(theirs, 1, play(9, 1, 1))).toEqual(["placeTile", "roundOver"]);
  const blocked = table({ hands: [[[9, 1], [3, 2]], [[4, 3]]], bones: [] });
  expect(after(blocked, 0, play(9, 1, 0)).at(-1)).toBe("roundBlocked");
  for (const [game, seat, sound] of [[last, 0, "gameWon"], [theirs, 1, "gameOver"]] as const) {
    game.startingDoubles = [7, 8, 9];
    game.players[seat ? 0 : 1].total = 50;
    expect(after(game, seat, play(9, 1, seat)).at(-1)).toBe(sound);
  }
  const over = ok(yours([[9, 1]]), 0, play(9, 1, 0));
  expect(after(over, 0, { type: "nextRound" })[0]).toBe("roundStart");
});

test("people coming and going", () => {
  const event = (event: GameEvent) => {
    const game = yours([[4, 1]]);
    return heard(at(game), at({ ...game, events: [event] }));
  };
  // Reece drops out, a computer fills in, and Reece comes back. You hear each once.
  const sitter = (more: Partial<Sitter> = {}): Sitter => ({
    avatar: "can", computer: false, personality: null, offline: false, host: false, canCover: false, ...more,
  }); // prettier-ignore
  const game = yours([[4, 1]]);
  const reece = (more: Partial<Sitter>, ...events: GameEvent[]) =>
    at({ ...game, events }, [sitter(), sitter(more), sitter()]);
  const covered: GameEvent = { type: "computerPlaying", seat: 1 };
  const back: GameEvent = { type: "cameBack", seat: 1 };
  expect(heard(reece({}), reece({ offline: true }))).toEqual(["dropOut"]);
  expect(heard(reece({ offline: true }), reece({ computer: true }, covered))).toEqual(["computerPlays"]);
  expect(heard(reece({ computer: true }, covered), reece({}, covered))).toEqual(["comeBack"]);
  expect(heard(reece({ offline: true }), reece({}, back))).toEqual(["comeBack"]);
  expect(event({ type: "tookOver", seat: 1, from: "Computer 1" })).toEqual(["sitDown"]);
  expect(event({ type: "computerPlaying", seat: 1 })).toEqual(["computerPlays"]);

  const seat = (name: string, offline = false): SeatInfo => ({
    name, avatar: "can", personality: null, host: false, computer: false, offline,
  });
  const room = (...seats: SeatInfo[]): Screen => ({
    type: "waitingRoom", theme: "july", seat: 0, seats, length: "quick",
  });
  const [ari, other] = [seat("Ari"), seat("Reece")];
  expect(heard(room(ari), room(ari, other))).toEqual(["sitDown"]);
  expect(heard(room(ari, other), room(ari))).toEqual(["dropOut"]);
  expect(heard(room(ari, other), room(ari, seat("Reece", true)))).toEqual(["dropOut"]);
  expect(heard(room(ari, seat("Reece", true)), room(other, ari))).toEqual(["comeBack"]);
  expect(heard(room(ari, other), at(table({ hands: [[[4, 1]], spare], turn: 1 })))).toEqual(["roundStart"]);
  expect(heard(room(ari, other), at(yours([[4, 1]])))).toEqual(["roundStart", "yourTurn"]);
});

test("a page that just opened is quiet", () => {
  const game = ok(yours([[9, 5], [5, 1]]), 0, play(9, 5, 0));
  expect(heard(null, at(game))).toEqual([]);
  expect(heard(at(game), at(game))).toEqual([]);
});
