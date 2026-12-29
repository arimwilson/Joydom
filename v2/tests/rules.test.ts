import { describe, expect, test } from "vitest";
import { type Game, type Tile, linesFor, mustPass, newGame } from "../src/game/game";
import { viewFor } from "../src/game/view";
import { ok, play, refusal, seeded, table } from "./helpers";

const names = (count: number) => Array.from({ length: count }, (_, i) => `P${i}`);
const pennies = (game: Game) => game.players.map((player) => player.penny);

/** What the table heard about playing on someone else's line (R9). */
const heard = (game: Game) =>
  game.events.flatMap((e) =>
    e.type === "playedElsewhere"
      ? [e.couldPlayOwn ? "Could play on my own" : "Can't play on my own"]
      : [],
  );

/** A random source that leaves the tiles so that seat 0 gets the lowest ones: 0-0, 1-0, 1-1... */
const unshuffled = () => 1 - 1e-9;

describe("R1. Deal", () => {
  test.each([
    [2, 9], [3, 9], [4, 9], [5, 8], [6, 8], [7, 6], [8, 6],
  ])("%i players get %i tiles each", (players, size) => {
    // Seed 1 needs no R2 draws for any number of players.
    const game = newGame(names(players), "quick", seeded(1));
    const dealt = game.players.reduce((sum, { hand }) => sum + hand.length, 0) +
      1 + // the starting double
      game.players.reduce((sum, { line }) => sum + line.length, 0);
    expect(game.events.map((e) => e.type)).toEqual(["started"]);
    expect(dealt).toBe(players * size);
    expect(game.bones).toHaveLength(55 - players * size);
  });

  test("the next round is dealt from all 55 tiles again", () => {
    let game = table({ hands: [[[9, 1]], [[5, 4]]] });
    game = ok(game, 0, play(9, 1, 0));
    game = ok(game, 0, { type: "nextRound" }, seeded(2));
    const tiles = [...game.bones, ...game.players.flatMap((p) => p.hand)];
    expect(tiles).toHaveLength(54);
    expect(new Set(tiles.map(String)).size).toBe(54);
    expect(game.players.every((p) => p.line.length === 0 && !p.penny)).toBe(true);
  });
});

describe("R2. Starting double", () => {
  test("is the highest unplayed one that somebody holds", () => {
    // Unshuffled, two players hold 0-0 to 5-2, so 4-4 is the highest double.
    const game = newGame(names(2), "quick", unshuffled);
    expect(game.startingDoubles).toEqual([4]);
  });

  test("a skipped double is aimed for again", () => {
    let game = table({ hands: [[[9, 1]], [[5, 4]]] });
    game.startingDoubles = [7];
    game.players[0].line = [[7, 9]];
    game = ok(game, 0, play(9, 1, 0));
    expect(viewFor(game, 0).nextDouble).toBe(9);
  });

  test("if nobody holds an unplayed double, everyone draws and we look again", () => {
    // Unshuffled, two players hold doubles 0 to 4, and 5-5 is the third bone after 5-2.
    let game = table({ hands: [[[9, 1]], [[5, 4]]] });
    game.rounds = 10;
    game = ok(game, 0, play(9, 1, 0));
    game.startingDoubles = [0, 1, 2, 3, 4];
    game = ok(game, 0, { type: "nextRound" }, unshuffled);
    expect(game.startingDoubles.at(-1)).toBe(5);
    expect(game.events.filter((e) => e.type === "drew").map((e) => e.seat)).toEqual([0, 1, 0, 1]);
    expect(game.bones).toHaveLength(55 - 18 - 4);
  });

  test("if bones run short, the lowest totals draw, with ties in seat order", () => {
    // Eight players hold 48 tiles. Unshuffled, that's everything up to 9-2, leaving 7 bones.
    let game = newGame(names(8), "full", unshuffled);
    game.players.forEach((p, seat) => (p.total = seat === 0 ? 50 : seat === 3 ? 10 : 20));
    game.result = { winners: [3], points: [], blocked: false };
    game.startingDoubles = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    game = ok(game, 0, { type: "nextRound" }, unshuffled);
    expect(game.events.filter((e) => e.type === "drew").map((e) => e.seat)).toEqual([
      3, 1, 2, 4, 5, 6, 7,
    ]);
    expect(game.startingDoubles.at(-1)).toBe(9);
    expect(game.bones).toHaveLength(0);
  });
});

describe("R3. First turn", () => {
  const start = (seed: number) => newGame(names(4), "quick", seeded(seed));
  const starterOf = (game: Game) => game.events.find((e) => e.type === "started")!.seat;
  const canFollow = (game: Game) =>
    game.players[starterOf(game)].hand.some((tile) => tile.includes(game.startingDoubles[0]));
  const seeds = Array.from({ length: 50 }, (_, seed) => seed);

  test("the double's player must follow it on their own line", () => {
    const game = seeds.map(start).find(canFollow)!;
    const seat = starterOf(game);
    expect(game.turn.seat).toBe(seat);
    expect(refusal(game, seat, { type: "draw" })).toBe("You can play, so you can't draw");
    const lines = viewFor(game, seat).hand.flatMap((t) => t.lines);
    expect(new Set(lines)).toEqual(new Set([seat]));
  });

  test("without a follow, their turn ends with no draw and no penny", () => {
    const game = seeds.map(start).find((g) => !canFollow(g))!;
    const seat = starterOf(game);
    expect(game.turn.seat).toBe((seat + 1) % 4);
    expect(game.players[seat].hand).toHaveLength(8);
    expect(pennies(game)).toEqual([false, false, false, false]);
  });

  test("play goes clockwise, back around to seat 0", () => {
    let game = table({ hands: [[[9, 1], [1, 0]], [[9, 2], [2, 0]]], turn: 1 });
    game = ok(game, 1, play(9, 2, 1));
    expect(game.turn.seat).toBe(0);
  });
});

test("R4. A tile fits your own line, or any line with a penny", () => {
  const game = table({
    hands: [[[5, 3], [6, 4]], [[1, 0]], [[1, 0]]],
    lines: [[[9, 5]], [[9, 3]], [[9, 3]]],
    pennies: [1],
  });
  expect(linesFor(game, 0, [5, 3])).toEqual([0, 1]);
  expect(linesFor(game, 0, [6, 4])).toEqual([]);
  expect(refusal(game, 0, play(5, 3, 2))).toBe("That tile doesn't fit there");
  // The matching side is placed against the line's end.
  expect(ok(game, 0, play(5, 3, 1)).players[1].line.at(-1)).toEqual([3, 5]);
});

describe("R5. Playing", () => {
  test("if you can play, you must", () => {
    const game = table({ hands: [[[9, 1], [5, 4]], [[1, 0]]] });
    expect(refusal(game, 0, { type: "draw" })).toBe("You can play, so you can't draw");
    expect(refusal(game, 0, { type: "pass" })).toBe("You can't pass");
  });

  test("you play one tile", () => {
    const game = ok(table({ hands: [[[9, 1], [1, 0]], [[1, 0]]] }), 0, play(9, 1, 0));
    expect(refusal(game, 0, play(1, 0, 0))).toBe("It's not your turn");
  });

  test("you must follow a double on that double, if you can", () => {
    let game = table({
      hands: [[[5, 5], [5, 1], [5, 2], [4, 0]], [[1, 0]]],
      lines: [[[9, 5]], [[9, 4]]],
      pennies: [1],
    });
    game = ok(game, 0, play(5, 5, 0));
    expect(game.turn.seat).toBe(0);
    expect(refusal(game, 0, play(4, 0, 1))).toBe("You have to follow your double");
    game = ok(game, 0, play(5, 1, 0));
    expect(game.turn.seat).toBe(1);
  });

  test("the follow can't go on another line with the same end", () => {
    const game = table({
      hands: [[[5, 5], [5, 1], [4, 0]], [[1, 0]]],
      lines: [[[9, 5]], [[9, 5]]],
      pennies: [1],
    });
    expect(linesFor(ok(game, 0, play(5, 5, 1)), 0, [5, 1])).toEqual([1]);
  });

  test("a double nobody followed doesn't limit the next player", () => {
    let game = table({ hands: [[[9, 9], [4, 0]], [[9, 2], [9, 5], [1, 0]]] });
    game.startingDoubles = [8];
    game.players[0].line = [[8, 9]];
    game.players[1].line = [[8, 2]];
    game = ok(game, 0, play(9, 9, 0));
    expect(game.turn.seat).toBe(1);
    expect(linesFor(game, 1, [9, 2])).toEqual([0, 1]);
  });
});

describe("R6. Drawing", () => {
  const stuck = (bones: Tile[]) =>
    table({ hands: [[[5, 4]], [[9, 2], [2, 0]]], lines: [[[9, 1]], []], bones });

  test("if the tile you draw fits, you must play it", () => {
    const game = ok(stuck([[1, 0], [3, 3]]), 0, { type: "draw" });
    expect(game.turn.seat).toBe(0);
    expect(refusal(game, 0, { type: "draw" })).toBe("You can play, so you can't draw");
    expect(ok(game, 0, play(1, 0, 0)).turn.seat).toBe(1);
  });

  test("if it doesn't, your turn ends", () => {
    const game = ok(stuck([[3, 3], [1, 0]]), 0, { type: "draw" });
    expect(game.turn.seat).toBe(1);
    expect(game.players[0].hand).toEqual([[5, 4], [3, 3]]);
    expect(pennies(game)).toEqual([true, false]);
  });

  test("a drawn double ends your turn, since a tile to follow it would have fit already", () => {
    let game = ok(stuck([[1, 1], [3, 3]]), 0, { type: "draw" });
    game = ok(game, 0, play(1, 1, 0));
    expect(game.turn.seat).toBe(1);
    expect(pennies(game)).toEqual([true, false]);
  });
});

test("R7. With no bones and nothing that fits, your turn passes and the table is told", () => {
  let game = table({ hands: [[[5, 4]], [[9, 2], [2, 0]]], lines: [[[9, 1]], []], bones: [] });
  expect(mustPass(game)).toBe(true);
  expect(refusal(game, 0, { type: "draw" })).toBe("There are no bones left");
  game = ok(game, 0, { type: "pass" });
  expect(game.events).toEqual([{ type: "passed", seat: 0 }]);
  expect(game.turn.seat).toBe(1);
  expect(pennies(game)).toEqual([true, false]);
});

describe("R8. Pennies", () => {
  test("playing on your own line takes yours off, even if nothing left fits it", () => {
    let game = table({ hands: [[[9, 1], [5, 4], [5, 3]], [[1, 0]]], pennies: [0] });
    game = ok(game, 0, play(9, 1, 0));
    expect(pennies(game)).toEqual([false, false]);
  });

  test("following your double on your own line takes it off", () => {
    let game = table({
      hands: [[[5, 5], [5, 1], [4, 0]], [[1, 0]]],
      lines: [[[9, 5]]],
      pennies: [0],
    });
    game = ok(game, 0, play(5, 5, 0));
    expect(pennies(game)).toEqual([true, false]); // decided only when the turn ends
    game = ok(game, 0, play(5, 1, 0));
    expect(pennies(game)).toEqual([false, false]);
  });

  test("one you already had stays when you play elsewhere, even if you could play your own", () => {
    let game = table({
      hands: [[[3, 1], [5, 2]], [[1, 0]]],
      lines: [[[9, 5]], [[9, 3]]],
      pennies: [0, 1],
    });
    game = ok(game, 0, play(3, 1, 1));
    expect(pennies(game)).toEqual([true, true]);
  });

  test("drawing a tile that doesn't fit gets you one", () => {
    let game = table({ hands: [[[5, 4]], [[1, 0]]], bones: [[3, 3]] });
    game = ok(game, 0, { type: "draw" });
    expect(pennies(game)).toEqual([true, false]);
  });

  test("a drawn tile played on your own line saves you from one", () => {
    let game = table({ hands: [[[5, 4]], [[1, 0]]], bones: [[9, 3]] });
    game = ok(game, 0, { type: "draw" });
    game = ok(game, 0, play(9, 3, 0));
    expect(pennies(game)).toEqual([false, false]);
  });
});

describe("R8 and R9. The examples table", () => {
  /** Your line and Reece's end in these numbers. Only Reece's has a penny. */
  const example = (yours: number, reeces: number, hand: Tile[], bones?: Tile[]) =>
    table({
      hands: [hand, [[8, 7]]],
      lines: [[[9, yours]], [[9, reeces]]],
      pennies: [1],
      bones,
    });

  test("row 1: 3-1 on Reece's, and nothing left fits a 5", () => {
    const game = ok(example(5, 3, [[3, 1], [6, 0]]), 0, play(3, 1, 1));
    expect(game.players[0].penny).toBe(true);
    expect(heard(game)).toEqual(["Can't play on my own"]);
  });

  test("row 2: 3-1 on Reece's, still holding 5-2", () => {
    const game = ok(example(5, 3, [[3, 1], [5, 2]]), 0, play(3, 1, 1));
    expect(game.players[0].penny).toBe(false);
    expect(heard(game)).toEqual(["Could play on my own"]);
  });

  test("row 3: 5-3 on Reece's, and it was your only 5", () => {
    const game = ok(example(5, 3, [[5, 3], [6, 0]]), 0, play(5, 3, 1));
    expect(game.players[0].penny).toBe(true);
    expect(heard(game)).toEqual(["Can't play on my own"]);
  });

  test("row 4: nothing fits, so you draw 5-3 and play it on Reece's", () => {
    let game = ok(example(5, 3, [[6, 0]], [[5, 3], [1, 0]]), 0, { type: "draw" });
    game = ok(game, 0, play(5, 3, 1));
    expect(game.players[0].penny).toBe(true);
    expect(heard(game)).toEqual(["Can't play on my own"]);
  });

  test("row 5: 5-5 on Reece's with no follow, still holding 4-2", () => {
    const game = ok(example(4, 5, [[5, 5], [4, 2]]), 0, play(5, 5, 1));
    expect(game.turn.seat).toBe(1);
    expect(game.players[0].penny).toBe(false);
    expect(heard(game)).toEqual(["Could play on my own"]);
  });

  test("row 6: 5-5 on your own line with no follow", () => {
    const game = ok(example(5, 3, [[5, 5], [6, 0]]), 0, play(5, 5, 0));
    expect(game.turn.seat).toBe(1);
    expect(game.players[0].penny).toBe(true);
    expect(heard(game)).toEqual([]);
  });
});

test("R9. A double and its follow on someone else's line are heard about once", () => {
  let game = table({
    hands: [[[5, 5], [5, 4], [6, 0]], [[1, 0]]],
    lines: [[[9, 4]], [[9, 5]]],
    pennies: [1],
  });
  game = ok(game, 0, play(5, 5, 1));
  expect(heard(game)).toEqual([]);
  game = ok(game, 0, play(5, 4, 1));
  expect(heard(game)).toEqual(["Can't play on my own"]);
});

/** Ari plays 9-5 and is walking with 5-1. */
const walking = (bones?: Tile[]) =>
  ok(
    table({ hands: [[[9, 5], [5, 1]], [[9, 2], [9, 3]], [[9, 6], [6, 0]]], bones }),
    0,
    play(9, 5, 0),
  );

/** Ari plays 9-5 and has only 7-1, which doesn't fit. */
const notWalking = () =>
  ok(
    table({ hands: [[[9, 5], [7, 1]], [[9, 2], [9, 3]], [[9, 6], [6, 0]]] }),
    0,
    play(9, 5, 0),
  );

const sayWalking = { type: "sayWalking" } as const;
const takeBack = { type: "takeBack" } as const;
const callOut = (seat: number) => ({ type: "callOut", seat }) as const;

describe("R10. Walking", () => {
  test("you can say it from the end of your turn until your next one starts", () => {
    let game = walking();
    expect(viewFor(game, 0).canSayWalking).toBe(true);
    game = ok(game, 1, play(9, 2, 1));
    expect(ok(game, 0, sayWalking).players[0].saidWalking).toBe(true);
    game = ok(game, 2, play(9, 6, 2));
    expect(refusal(game, 0, sayWalking)).toBe("You can't say \"Walking\" now");
  });

  test("not if your last tile doesn't fit your own line", () => {
    refusal(notWalking(), 0, sayWalking);
  });

  test("not if your line has a penny", () => {
    const game = walking();
    game.players[0].penny = true;
    refusal(game, 0, sayWalking);
  });

  test("not with two tiles, and not twice", () => {
    const game = walking();
    refusal(game, 1, sayWalking);
    refusal(ok(game, 0, sayWalking), 0, sayWalking);
  });

  test("only you are told you're walking, and nobody learns you forgot to say it", () => {
    const seen = (game: Game, seat: number) => {
      const { players, canSayWalking, events } = viewFor(game, seat);
      return { players, canSayWalking, events };
    };
    expect(viewFor(notWalking(), 0).canSayWalking).toBe(false);
    for (const seat of [1, 2]) expect(seen(walking(), seat)).toEqual(seen(notWalking(), seat));

    // Ari's next turn starts, and Ari got away with it.
    let game = ok(walking(), 1, play(9, 2, 1));
    game = ok(game, 2, play(9, 6, 2));
    expect(game.events.map((e) => e.type)).toEqual(["played", "played", "played"]);
  });
});

describe("R11. Calling out", () => {
  test("right: they draw two tiles", () => {
    const game = ok(walking(), 2, callOut(0));
    expect(game.players[0].hand).toHaveLength(3);
    expect(game.events.at(-1)).toEqual({ type: "calledOut", seat: 0, by: 2, right: true, drew: 2 });
    refusal(game, 0, sayWalking);
  });

  test.each([[1], [0]])("right, with %i bones left: they draw those", (left) => {
    const game = ok(walking([[4, 4]].slice(0, left) as Tile[]), 1, callOut(0));
    expect(game.players[0].hand).toHaveLength(1 + left);
    expect(game.bones).toHaveLength(0);
  });

  test("wrong: nothing happens, but the table sees it", () => {
    const game = ok(notWalking(), 1, callOut(0));
    expect(game.players[0].hand).toHaveLength(1);
    expect(viewFor(game, 2).events.at(-1)).toEqual({
      type: "calledOut", seat: 0, by: 1, right: false, drew: 0,
    });
  });

  test("not after they've said it, not with two tiles, and not yourself", () => {
    refusal(ok(walking(), 0, sayWalking), 1, callOut(0));
    refusal(walking(), 0, callOut(1));
    refusal(walking(), 0, callOut(0));
  });

  test("one call each, until the suspect's next turn", () => {
    let game = ok(notWalking(), 1, callOut(0));
    expect(viewFor(game, 1).players[0].canCallOut).toBe(false);
    refusal(game, 1, callOut(0));
    expect(viewFor(game, 2).players[0].canCallOut).toBe(true);

    game = ok(game, 1, play(9, 2, 1));
    game = ok(game, 2, play(9, 6, 2));
    refusal(game, 2, callOut(0)); // it's Ari's turn, so Ari got away with it
    game.bones = [];
    game = ok(game, 0, { type: "pass" });
    ok(game, 1, callOut(0));
  });
});

describe("R12. Taking back", () => {
  test("puts back the tile, your penny, and saying \"Walking\"", () => {
    const before = table({
      hands: [[[9, 5], [5, 1]], [[9, 2]]],
      pennies: [0],
    });
    let game = ok(ok(before, 0, play(9, 5, 0)), 0, sayWalking);
    expect(pennies(game)).toEqual([false, false]);
    game = ok(game, 0, takeBack);
    expect(viewFor(game, 0).hand).toEqual(viewFor(before, 0).hand);
    expect(game.players[0]).toMatchObject({ line: [], penny: true, saidWalking: false });
    expect(game.turn).toEqual(before.turn);
  });

  test("puts back a penny you got as well as one you lost", () => {
    let game = table({
      hands: [[[5, 3], [6, 0]], [[1, 0]]],
      lines: [[[9, 5]], [[9, 3]]],
      pennies: [1],
    });
    game = ok(game, 0, play(5, 3, 1));
    expect(pennies(game)).toEqual([true, true]);
    expect(pennies(ok(game, 0, takeBack))).toEqual([false, true]);
  });

  test("goes one tile at a time", () => {
    const before = table({ hands: [[[5, 5], [5, 1], [4, 0]], [[1, 0]]], lines: [[[9, 5]]] });
    let game = ok(ok(before, 0, play(5, 5, 0)), 0, play(5, 1, 0));
    game = ok(game, 0, takeBack);
    expect(game.players[0].line).toEqual([[9, 5], [5, 5]]);
    expect(refusal(game, 0, { type: "draw" })).toBe("You can play, so you can't draw");
    game = ok(game, 0, takeBack);
    expect(game.players[0].line).toEqual([[9, 5]]);
    expect(refusal(game, 0, takeBack)).toBe("You can't take that back");
  });

  test("works before you've followed your double", () => {
    let game = table({ hands: [[[5, 5], [5, 1]], [[1, 0]]], lines: [[[9, 5]]] });
    game = ok(ok(game, 0, play(5, 5, 0)), 0, takeBack);
    expect(game.players[0].hand).toHaveLength(2);
  });

  test("leaves alone what others did since", () => {
    // Ana is walking. Reece plays, Ana says so, and Joe is caught. Then Reece takes it back.
    let game = table({
      hands: [[[9, 1], [1, 0]], [[9, 2], [9, 3], [9, 4]], [[9, 6]], [[9, 7]]],
      turn: 1,
    });
    game = ok(game, 1, play(9, 2, 1));
    game = ok(game, 1, callOut(3));
    game = ok(game, 1, takeBack);
    game = ok(game, 2, sayWalking);
    game = ok(game, 1, play(9, 3, 1));
    game = ok(game, 1, takeBack);
    expect(game.players[3].hand).toHaveLength(3);
    expect(game.players[2].saidWalking).toBe(true);
    refusal(game, 0, callOut(2));
  });

  test("not once the next player plays or draws", () => {
    let game = walking();
    expect(refusal(ok(game, 1, play(9, 2, 1)), 0, takeBack)).toBe("Too late, Reece already played");
    game.players[1].hand = [[5, 4], [4, 0]];
    game.bones = [[9, 9], [9, 1]]; // Reece draws a tile that fits, so it's still Reece's turn
    game = ok(game, 1, { type: "draw" });
    expect(game.turn.seat).toBe(1);
    expect(refusal(game, 0, takeBack)).toBe("Too late, Reece already played");
  });

  test("not once the next player's turn has passed by itself", () => {
    let game = walking([]);
    game.players[1].hand = [[4, 3], [4, 0]];
    ok(game, 0, takeBack);
    game = ok(game, 1, { type: "pass" });
    expect(refusal(game, 0, takeBack)).toBe("Too late, Reece already played");
  });

  test("not the starting double or a draw", () => {
    const start = newGame(names(4), "quick", seeded(1));
    for (const seat of [0, 1, 2, 3]) refusal(start, seat, takeBack);
    let game = table({ hands: [[[5, 4]], [[1, 0]]], bones: [[3, 3], [9, 1]] });
    game = ok(game, 0, { type: "draw" });
    expect(refusal(game, 0, takeBack)).toBe("You can't take that back");
  });

  test("not a play that ended the round", () => {
    const game = ok(table({ hands: [[[9, 1]], [[1, 0]]] }), 0, play(9, 1, 0));
    expect(refusal(game, 0, takeBack)).toBe("The round is over");
  });

  test("not after you've been called out, right or wrong", () => {
    for (const game of [walking(), notWalking()]) {
      expect(viewFor(game, 0).canTakeBack).toBe(true);
      const called = ok(game, 1, callOut(0));
      expect(viewFor(called, 0).canTakeBack).toBe(false);
      expect(refusal(called, 0, takeBack)).toBe("You can't take that back");
    }
  });
});

describe("R13. End of a round", () => {
  test("ends when someone plays their last tile, even a double", () => {
    const game = ok(table({ hands: [[[9, 9]], [[1, 0]]] }), 0, play(9, 9, 0));
    expect(game.result).toMatchObject({ winners: [0], blocked: false });
    expect(viewFor(game, 0).turn).toBeNull();
    expect(refusal(game, 1, { type: "draw" })).toBe("The round is over");
  });

  test("ends when the bones are gone and nothing fits any line, penny or not", () => {
    let game = table({
      hands: [[[9, 1], [5, 4]], [[6, 4], [3, 2]]],
      lines: [[], [[9, 7]]],
      bones: [],
    });
    game = ok(game, 0, play(9, 1, 0));
    expect(game.result).toMatchObject({ blocked: true });
  });

  test("goes on while something fits a line, even one with no penny", () => {
    let game = table({
      hands: [[[9, 1], [5, 4]], [[6, 4], [3, 1]]],
      lines: [[], [[9, 7]]],
      bones: [],
    });
    game = ok(game, 0, play(9, 1, 0));
    expect(game.result).toBeNull();
    expect(mustPass(game)).toBe(true);
  });

  test("ends when the last bone is drawn and doesn't help", () => {
    const game = table({
      hands: [[[6, 4], [3, 2]], [[5, 4]]],
      lines: [[[9, 1]], [[9, 7]]],
      bones: [[2, 0]],
    });
    expect(ok(game, 0, { type: "draw" }).result).toMatchObject({ blocked: true });
  });
});

describe("R14. Scoring", () => {
  test("everyone adds the pips left in their hand, and 0-0 is 0", () => {
    let game = table({ hands: [[[9, 1]], [[0, 0]], [[9, 8], [2, 1]]] });
    game.players.forEach((player) => (player.total = 10));
    game = ok(game, 0, play(9, 1, 0));
    expect(game.result!.points).toEqual([0, 0, 20]);
    expect(game.result!.winners).toEqual([0]); // Reece also has 0, but Ari went out
    expect(game.players.map((p) => p.total)).toEqual([10, 10, 30]);
  });

  test("a blocked round is won by whoever has the fewest pips, and a tie is shared", () => {
    let game = table({
      hands: [[[9, 1], [5, 4]], [[6, 3]], [[6, 4]]],
      lines: [[], [[9, 7]], [[9, 7]]],
      bones: [],
    });
    game = ok(game, 0, play(9, 1, 0));
    expect(game.result).toEqual({ winners: [0, 1], points: [9, 9, 10], blocked: true });
  });
});

describe("R15. End of the game", () => {
  /** Ends the last round with Ari going out and these totals before it. */
  const finish = (rounds: number, totals: number[]) => {
    const game = table({ hands: [[[9, 1]], [[1, 0]]] });
    game.rounds = rounds;
    game.startingDoubles = [...Array(rounds).keys()].map((n) => 10 - rounds + n);
    game.players.forEach((player, seat) => (player.total = totals[seat]));
    return ok(game, 0, play(9, 1, 0));
  };

  test("a Quick game is three rounds and a Full game is ten", () => {
    expect(newGame(names(2), "quick", seeded(1)).rounds).toBe(3);
    expect(newGame(names(2), "full", seeded(1)).rounds).toBe(10);
    for (const rounds of [3, 10]) {
      const game = finish(rounds, [0, 0]);
      expect(refusal(game, 0, { type: "nextRound" })).toBe("The game is over");
      expect(viewFor(game, 0).nextDouble).toBeNull();
    }
  });

  test("the lowest total wins, whoever won the last round", () => {
    expect(viewFor(finish(3, [20, 5]), 0).winners).toEqual([1]);
  });

  test("a tie is a shared win", () => {
    expect(viewFor(finish(3, [6, 5]), 0).winners).toEqual([0, 1]);
  });

  test("the next round waits for this one", () => {
    const game = table({ hands: [[[9, 1]], [[1, 0]]] });
    expect(refusal(game, 0, { type: "nextRound" })).toBe("This round isn't over");
    expect(viewFor(game, 0).winners).toBeNull();
  });
});
