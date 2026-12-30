import { expect, test } from "vitest";
import { act, type Game, type Tile } from "../src/game/game";
import { offerFor } from "../src/game/reactions";
import { ok, play, seeded, table } from "./helpers";

// When the game offers you a reaction (docs/design/reactions.md §5). Ari, Reece, and Ana are playing.
// The starting double is 9, and it's Ari's turn.

const spare: Tile[] = [[1, 0], [2, 0]];

/** What each seat is offered. */
const about = (game: Game) =>
  game.players.map((_, seat) => offerFor(game, seat)?.about ?? null);

const oneOpen = (reece: Tile[]) =>
  table({ hands: [[[9, 5], ...spare], reece, [[4, 1], [4, 0]]], pennies: [1] });

test("only you are told that a play opened or blocked your line", () => {
  const opened = ok(oneOpen([[5, 3], [8, 7]]), 0, play(9, 5, 1));
  expect(about(opened)).toEqual([null, "opened", null]);
  expect(offerFor(opened, 1)).toEqual({
    about: "opened",
    seat: 0,
    event: 0,
    reactions: ["joy", "sneaky", "sadness"],
  });
  const blocked = ok(oneOpen([[9, 3], [8, 7]]), 0, play(9, 5, 1));
  expect(about(blocked)).toEqual([null, "blocked", null]);
  expect(offerFor(blocked, 1)!.reactions).toEqual(["sadness", "shock", "joy"]);
});

test("if you could play there both before and after, or neither, nothing is offered", () => {
  for (const reece of [[[8, 7], [8, 6]], [[9, 3], [5, 3]]] as Tile[][]) {
    expect(about(ok(oneOpen(reece), 0, play(9, 5, 1)))).toEqual([null, null, null]);
  }
});

test("your own plays, and plays on other lines, don't open or block your line", () => {
  const game = table({ hands: [[[9, 5], [5, 1], [2, 0]], [[5, 3], [8, 7]], spare], pennies: [2] });
  expect(about(ok(game, 0, play(9, 5, 0)))).toEqual([null, null, null]);
  expect(about(ok(game, 0, play(9, 5, 2)))).toEqual([null, null, null]);
});

test("the next move ends it, and so does taking it back", () => {
  const game = ok(oneOpen([[5, 3], [8, 7], [7, 7]]), 0, play(9, 5, 1));
  expect(about(ok(game, 0, { type: "takeBack" }))).toEqual([null, null, null]);
  expect(about(ok(game, 1, play(5, 3, 1)))).toEqual([null, null, null]);
});

test("shedding 25 points in one turn", () => {
  const shed = (first: Tile, second: Tile, end: number) => {
    const hands = [[first, second, ...spare], spare, spare];
    const game = table({ hands, lines: [[[9, end]]] });
    return about(ok(ok(game, 0, play(...first, 0)), 0, play(...second, 0)));
  };
  expect(shed([7, 7], [8, 7], 7)).toEqual(["shed", "shed", "shed"]);
  expect(shed([7, 7], [7, 4], 7)).toEqual(["shed", "shed", "shed"]);
  expect(shed([7, 7], [7, 3], 7)).toEqual([null, null, null]);
  // One tile is never enough by itself.
  const game = table({ hands: [[[8, 8], [8, 7], ...spare], spare, spare], lines: [[[9, 8]]] });
  expect(about(ok(game, 0, play(8, 8, 0)))).toEqual([null, null, null]);
});

test("only the tiles that stayed on the table count", () => {
  const lines: Tile[][] = [[[9, 8]]];
  const game = table({ hands: [[[8, 8], [8, 7], [8, 0], [8, 1]], spare, spare], lines });
  const twice = (first: Tile, second: Tile) => {
    const after = ok(ok(ok(game, 0, play(8, 8, 0)), 0, play(...first, 0)), 0, { type: "takeBack" });
    return about(ok(after, 0, play(...second, 0)));
  };
  // 16 and 8 aren't enough, whatever was taken back. 16 and 9 are.
  expect(twice([8, 7], [8, 0])).toEqual([null, null, null]);
  expect(twice([8, 0], [8, 1])).toEqual(["shed", "shed", "shed"]);
});

test("the starting double doesn't count toward them", () => {
  const game = table({ hands: [[[9, 9], [9, 8], ...spare], spare, spare] });
  game.started = false;
  const next = ok(ok(game, 0, play(9, 9, 0)), 0, play(9, 8, 0));
  expect(about(next)).toEqual([null, null, null]);
});

test("being caught, but not a wrong call", () => {
  const lines: Tile[][] = [[[9, 1]]];
  const walking = table({ hands: [[[1, 0]], [[4, 0], [4, 1]], spare], lines, turn: 1 });
  const caught = ok(walking, 1, { type: "callOut", seat: 0 });
  expect(about(caught)).toEqual(["caught", "caught", "caught"]);
  expect(offerFor(caught, 0)!.reactions).not.toEqual(offerFor(caught, 1)!.reactions);
  const not = table({ hands: [[[2, 0]], [[4, 0], [4, 1]], spare], lines, turn: 1 });
  expect(about(ok(not, 1, { type: "callOut", seat: 0 }))).toEqual([null, null, null]);
});

test("the ways to go out", () => {
  const out = (game: Game) => about(ok(game, 0, play(9, 1, 0)));
  const last = () => table({ hands: [[[9, 1]], spare, spare] });
  const all = (what: string) => [what, what, what];

  expect(out(last())).toEqual(all("gotAway"));
  const said = last();
  said.players[0].saidWalking = true;
  expect(out(said)).toEqual(all("out"));
  // They were caught, but there were no bones to draw.
  const caught = table({ hands: [[[9, 1]], spare, spare], bones: [], turn: 2 });
  const after = ok(caught, 1, { type: "callOut", seat: 0 });
  expect(out({ ...after, turn: { ...after.turn, seat: 0 } })).toEqual(all("out"));
  // With a penny, you weren't walking.
  expect(out(table({ hands: [[[9, 1]], spare, spare], pennies: [0] }))).toEqual(all("out"));
  // It fit your own line too, so you had to say it, wherever you played it.
  const either = table({ hands: [[[9, 1]], spare, spare], pennies: [1] });
  expect(about(ok(either, 0, play(9, 1, 1)))).toEqual(all("gotAway"));
  // It fit only someone else's line, so you didn't have to say anything.
  const elsewhere = table({ hands: [[[9, 1]], spare, spare], lines: [[[9, 5]]], pennies: [1] });
  expect(about(ok(elsewhere, 0, play(9, 1, 1)))).toEqual(all("out"));

  const two = table({ hands: [[[5, 5], [9, 5]], spare, spare], lines: [[[9, 5]]] });
  expect(about(ok(ok(two, 0, play(5, 5, 0)), 0, play(9, 5, 0)))).toEqual(all("twoAtOnce"));
});

test("whoever did it is offered something else than everyone who saw it", () => {
  const game = ok(table({ hands: [[[9, 1]], spare, spare], pennies: [0] }), 0, play(9, 1, 0));
  expect(offerFor(game, 0)!.reactions).toEqual(["joy", "sneaky", "sympathy"]);
  for (const seat of [1, 2]) {
    expect(offerFor(game, seat)!.reactions).toEqual(["applause", "sadness", "shock"]);
  }
});

test("an offer says which event it's about, and comes only while the round is on", () => {
  let game = table({ hands: [[[9, 7], ...spare], [[9, 5], [5, 2], ...spare], [[5, 3], [8, 7]]], pennies: [2] });
  game = ok(game, 0, play(9, 7, 0));
  game = ok(game, 1, play(9, 5, 2));
  expect(offerFor(game, 2)).toMatchObject({ about: "opened", event: 1 });
  // The same play, but now it blocks everyone for good.
  const hands: Tile[][] = [[[9, 5], [2, 0]], [[9, 3], [1, 0]]];
  const over = ok(table({ hands, bones: [], pennies: [1], lines: [[[9, 5]]] }), 0, play(9, 5, 1));
  expect(over.result).not.toBe(null);
  expect(about(over)).toEqual([null, null]);
});

test("a refused move offers nothing new", () => {
  const game = oneOpen([[5, 3], [8, 7]]);
  expect("refused" in act(game, 0, play(9, 9, 1), seeded(1))).toBe(true);
  expect(about(game)).toEqual([null, null, null]);
});
