import { describe, expect, test } from "vitest";
import { type Game, type Tile, linesFor } from "../src/game/game";
import { viewFor } from "../src/game/view";
import { deal, names, ok, play, refusal, seeded, table } from "./helpers";

const sayWalking = { type: "sayWalking" } as const;
const takeBack = { type: "takeBack" } as const;
const callOut = (seat: number) => ({ type: "callOut", seat }) as const;

const pennies = (game: Game) => game.players.map((player) => player.penny);

/** What the table heard about each turn (R9). */
const heard = (game: Game) =>
  game.events.flatMap((e) => {
    if (e.type === "couldNotFollow") return ["Can't follow"];
    if (e.type !== "playedElsewhere") return [];
    return [e.couldPlayOwn ? "Could play on my own" : "Can't play on my own"];
  });

/** A random source that leaves the tiles so that seat 0 gets the lowest ones: 0-0, 1-0, 1-1... */
const unshuffled = () => 1 - 1e-9;

describe("R1. Deal", () => {
  test.each([
    [2, 9], [3, 9], [4, 9], [5, 8], [6, 8], [7, 6], [8, 6],
  ])("%i players get %i tiles each", (players, size) => {
    // Seed 1 needs no R2 draws for any number of players.
    const game = deal(names(players), "quick", seeded(1));
    expect(game.events).toEqual([]);
    expect(game.players.map(({ hand }) => hand.length)).toEqual(Array(players).fill(size));
    expect(game.bones).toHaveLength(55 - players * size);
  });

  test("the next round is dealt from all 55 tiles again", () => {
    let game = table({ hands: [[[9, 1]], [[5, 4]]] });
    game = ok(game, 0, play(9, 1, 0));
    game = ok(game, 0, { type: "nextRound" }, seeded(2));
    const tiles = [...game.bones, ...game.players.flatMap((p) => p.hand)];
    expect(tiles).toHaveLength(55);
    expect(new Set(tiles.map(String)).size).toBe(55);
    expect(viewFor(game, 0).startingDouble).toBeNull();
    expect(game.players.every((p) => p.line.length === 0 && !p.penny)).toBe(true);
  });
});

describe("R2. Starting double", () => {
  test("is the highest unplayed one that somebody holds", () => {
    // Unshuffled, two players hold 0-0 to 5-2, so 4-4 is the highest double.
    const game = deal(names(2), "quick", unshuffled);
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
    let game = deal(names(8), "full", unshuffled);
    game.players.forEach((p, seat) => (p.total = seat === 0 ? 50 : seat === 3 ? 10 : 20));
    game.result = { winners: [3], points: [] };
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
  // Seat 3 holds 9-9 in both of these deals. Only the first hand has another 9.
  const canFollow = () => deal(names(4), "quick", seeded(4));
  const cannotFollow = () => deal(names(4), "quick", seeded(26));

  test("whoever holds the starting double has to play it first", () => {
    const game = canFollow();
    expect(game.turn.seat).toBe(3);
    expect(viewFor(game, 3).hand.filter(({ lines }) => lines.length > 0)).toEqual([
      { tile: [9, 9], lines: [0, 1, 2, 3] },
    ]);
    const [high, low] = game.players[3].hand.find((tile) => tile[0] !== tile[1])!;
    expect(refusal(game, 3, play(high, low, 3))).toBe("You have to start with your double");
    expect(refusal(game, 3, { type: "draw" })).toBe("You can play, so you can't draw");
  });

  test("it starts every line, and nobody else sees which double it is before that", () => {
    let game = canFollow();
    expect(viewFor(game, 0)).toMatchObject({ startingDouble: null, nextDouble: null });
    expect(refusal(game, 0, { type: "draw" })).toBe("It's not your turn");
    game = ok(game, 3, play(9, 9, 0));
    expect(viewFor(game, 0).startingDouble).toBe(9);
    expect(game.events).toEqual([{ type: "started", seat: 3, tile: [9, 9] }]);
    expect(game.players.map(({ line }) => line)).toEqual([[], [], [], []]);
    expect(game.players[3].hand).toHaveLength(8);
  });

  test("then they must follow it on their own line, if they can", () => {
    const game = ok(canFollow(), 3, play(9, 9, 3));
    expect(game.turn.seat).toBe(3);
    expect(refusal(game, 3, { type: "draw" })).toBe("You can play, so you can't draw");
    expect(new Set(viewFor(game, 3).hand.flatMap((t) => t.lines))).toEqual(new Set([3]));
  });

  test("if they can't, their turn ends with no draw and no penny, and the table is told", () => {
    const game = ok(cannotFollow(), 3, play(9, 9, 3));
    expect(game.events.at(-1)).toEqual({ type: "couldNotFollow", seat: 3 });
    expect(game.turn.seat).toBe(0);
    expect(game.players[3].hand).toHaveLength(8);
    expect(pennies(game)).toEqual([false, false, false, false]);
  });

  test("taking back the follow leaves the starting double, with no penny", () => {
    let game = ok(canFollow(), 3, play(9, 9, 3));
    const follow = viewFor(game, 3).hand.find(({ lines }) => lines.length > 0)!.tile;
    game = ok(ok(game, 3, play(...follow, 3)), 3, takeBack);
    expect(viewFor(game, 3)).toMatchObject({ turn: 3, startingDouble: 9, canTakeBack: false });
    expect(game.players[3]).toMatchObject({ line: [], penny: false });
    expect(game.players[3].hand).toHaveLength(8);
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

  test("you must follow a double on that double, even if another line ends the same", () => {
    let game = table({
      hands: [[[5, 5], [5, 1], [4, 0]], [[1, 0]]],
      lines: [[[9, 5]], [[9, 5]]],
      pennies: [1],
    });
    game = ok(game, 0, play(5, 5, 1));
    expect(game.turn.seat).toBe(0);
    expect(refusal(game, 0, play(5, 1, 0))).toBe("You have to follow your double");
    expect(ok(game, 0, play(5, 1, 1)).turn.seat).toBe(1);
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

/** Ari has only 5-4, which doesn't fit. A 1 would fit Ari's line. */
const stuck = (bones: Tile[]) =>
  table({ hands: [[[5, 4]], [[9, 2], [2, 0]]], lines: [[[9, 1]], []], bones });

describe("R6. Drawing", () => {
  test("while there are bones, you can't pass instead", () => {
    expect(viewFor(stuck([[1, 0]]), 0)).toMatchObject({ canPass: false, canDraw: true });
    expect(refusal(stuck([[1, 0]]), 0, { type: "pass" })).toBe("You can't pass");
  });

  test("if the tile you draw fits, you must play it", () => {
    const game = ok(stuck([[1, 0], [3, 3]]), 0, { type: "draw" });
    expect(game.turn.seat).toBe(0);
    expect(game.events).toEqual([{ type: "drew", seat: 0 }]);
    expect(refusal(game, 0, { type: "draw" })).toBe("You can play, so you can't draw");
    expect(ok(game, 0, play(1, 0, 0)).turn.seat).toBe(1);
  });

  test("if it doesn't, your turn ends, and the table is told", () => {
    const game = ok(stuck([[3, 3], [1, 0]]), 0, { type: "draw" });
    expect(game.turn.seat).toBe(1);
    expect(game.events).toEqual([{ type: "drew", seat: 0 }, { type: "couldNotPlay", seat: 0 }]);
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

test("R7. With no bones and nothing that fits, all you can do is pass, and the table is told", () => {
  let game = stuck([]);
  expect(viewFor(game, 0)).toMatchObject({ canPass: true, canDraw: false });
  expect(viewFor(game, 1).canPass).toBe(false);
  expect(refusal(game, 1, { type: "pass" })).toBe("It's not your turn");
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
    expect(heard(game)).toEqual(["Can't follow"]);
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

/** Ari plays 9-5 on Ari's own line and has this tile left. */
const leftWith = (tile: Tile, bones?: Tile[]) =>
  ok(
    table({ hands: [[[9, 5], tile], [[9, 2], [9, 3]], [[9, 6], [6, 0]]], bones }),
    0,
    play(9, 5, 0),
  );
const walking = (bones?: Tile[]) => leftWith([5, 1], bones);
const notWalking = (bones?: Tile[]) => leftWith([7, 1], bones);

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
    refusal(game, 2, sayWalking);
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

  test("not while they have a penny, since everyone can see they aren't walking", () => {
    const game = notWalking();
    game.players[0].penny = true;
    expect(viewFor(game, 1).players[0].canCallOut).toBe(false);
    refusal(game, 1, callOut(0));
  });

  test("not after they've said it, not with two tiles, and not yourself", () => {
    refusal(ok(walking(), 0, sayWalking), 1, callOut(0));
    refusal(walking(), 0, callOut(2));
    refusal(walking(), 0, callOut(0));
  });

  test("a refused call doesn't tell you whether you were right", () => {
    const again = (game: Game) => refusal(ok(game, 1, callOut(0)), 1, callOut(0));
    expect(again(walking([]))).toBe(again(notWalking([])));
  });

  test("one call each, until the suspect's next turn", () => {
    let game = ok(notWalking(), 1, callOut(0));
    expect(viewFor(game, 1).players[0].canCallOut).toBe(false);
    refusal(game, 1, callOut(0));
    expect(viewFor(game, 2).players[0].canCallOut).toBe(true);

    game = ok(game, 1, play(9, 2, 1));
    game = ok(game, 2, play(9, 6, 2));
    refusal(game, 2, callOut(0)); // it's Ari's turn, so Ari got away with it
    game.bones = [[5, 2]];
    game = ok(game, 0, { type: "draw" });
    game = ok(game, 0, play(5, 2, 0));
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
    expect(game.events.at(-1)).toEqual({ type: "tookBack", seat: 0 });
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

  test("gives the next player back the time between their turns", () => {
    // Ari is walking and forgets. Ana's play starts Ari's turn, and taking it back undoes that.
    let game = ok(walking(), 1, play(9, 2, 1));
    game = ok(game, 2, play(9, 6, 2));
    refusal(game, 1, callOut(0));
    game = ok(game, 2, takeBack);
    ok(game, 0, sayWalking);
    ok(game, 1, callOut(0));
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

  test("leaves alone calls already used on the next player", () => {
    // Joe wrongly called Reece before Ari's turn.
    let game = table({
      hands: [[[9, 1], [1, 0]], [[5, 4]], [[9, 6], [6, 0]], [[9, 7], [7, 0]]],
    });
    game = ok(game, 3, callOut(1));
    game = ok(ok(game, 0, play(9, 1, 0)), 0, takeBack);
    expect(viewFor(game, 3).players[1].canCallOut).toBe(false);
    expect(viewFor(game, 2).players[1].canCallOut).toBe(true);
  });

  test("not once the next player plays or draws", () => {
    let game = walking();
    expect(refusal(ok(game, 1, play(9, 2, 1)), 0, takeBack)).toBe("Too late, Reece already moved");
    game.players[1].hand = [[5, 4], [4, 0]];
    game.bones = [[9, 9], [9, 1]]; // Reece draws a tile that fits, so it's still Reece's turn
    game = ok(game, 1, { type: "draw" });
    expect(game.turn.seat).toBe(1);
    expect(refusal(game, 0, takeBack)).toBe("Too late, Reece already moved");
  });

  test("not while the next player still has to follow a double", () => {
    let game = walking();
    game.players[1].hand = [[9, 9], [9, 3], [4, 0]];
    game.players[1].line = [[9, 9]];
    game = ok(game, 1, play(9, 9, 1));
    expect(game.turn.seat).toBe(1);
    expect(refusal(game, 0, takeBack)).toBe("Too late, Reece already moved");
  });

  test("not once the next player passes", () => {
    let game = walking([]);
    game.players[1].hand = [[4, 3], [4, 0]];
    ok(game, 0, takeBack);
    game = ok(game, 1, { type: "pass" });
    expect(refusal(game, 0, takeBack)).toBe("Too late, Reece already moved");
  });

  test("not the starting double or a draw", () => {
    // Seat 3 starts with 9-9. In the first deal they can follow it, and in the second they can't.
    for (const seed of [4, 26]) {
      const started = ok(deal(names(4), "quick", seeded(seed)), 3, play(9, 9, 3));
      expect(viewFor(started, 3).canTakeBack).toBe(false);
      for (const seat of [0, 1, 2, 3]) refusal(started, seat, takeBack);
      expect(refusal(started, 3, takeBack)).toBe("You can't take that back");
    }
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
    expect(game.result).toMatchObject({ winners: [0] });
    expect(viewFor(game, 0).turn).toBeNull();
    expect(refusal(game, 1, { type: "draw" })).toBe("The round is over");
  });

  test("going out on someone else's line gets no penny, and the table hears nothing about it", () => {
    let game = table({ hands: [[[9, 1]], [[1, 0]]], lines: [[[9, 5]], []], pennies: [1] });
    game = ok(game, 0, play(9, 1, 1));
    expect(game.result!.winners).toEqual([0]);
    expect(pennies(game)).toEqual([false, true]);
    expect(heard(game)).toEqual([]);
  });

  test("can end on the starting double, if nobody can play after it", () => {
    const game = table({ hands: [[[9, 9], [3, 2]], [[6, 4]]], bones: [] });
    game.started = false;
    expect(ok(game, 0, play(9, 9, 0)).result).not.toBeNull();
  });

  test("ends when the bones are gone and nothing fits any line, penny or not", () => {
    let game = table({
      hands: [[[9, 1], [5, 4]], [[6, 4], [3, 2]]],
      lines: [[], [[9, 7]]],
      bones: [],
    });
    game = ok(game, 0, play(9, 1, 0));
    expect(game.result).not.toBeNull();
  });

  test("goes on while something fits a line, even one with no penny", () => {
    let game = table({
      hands: [[[9, 1], [5, 4]], [[6, 4], [3, 1]]],
      lines: [[], [[9, 7]]],
      bones: [],
    });
    game = ok(game, 0, play(9, 1, 0));
    expect(game.result).toBeNull();
    expect(viewFor(game, 1).canPass).toBe(true);
  });

  test("ends when the last bone is drawn and doesn't help", () => {
    const game = table({
      hands: [[[6, 4], [3, 2]], [[5, 4]]],
      lines: [[[9, 1]], [[9, 7]]],
      bones: [[2, 0]],
    });
    expect(ok(game, 0, { type: "draw" }).result).not.toBeNull();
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

  test("everyone sees what everyone was left holding, but only once the round is over", () => {
    const before = table({ hands: [[[9, 1]], [[0, 0]], [[2, 1], [9, 8], [9, 9]]] });
    const held = (game: Game, seat: number) => viewFor(game, seat).players.map((p) => p.held);
    const over = ok(before, 0, play(9, 1, 0));
    const next = ok(over, 0, { type: "nextRound" });
    for (const seat of [0, 1, 2]) {
      expect(held(before, seat)).toEqual([[], [], []]);
      expect(held(over, seat)).toEqual([[], [[0, 0]], [[9, 9], [9, 8], [2, 1]]]);
      expect(held(next, seat)).toEqual([[], [], []]);
    }
  });

  test("a blocked round is won by whoever has the fewest pips in it, and a tie is shared", () => {
    let game = table({
      hands: [[[9, 1], [5, 4]], [[6, 3]], [[6, 4]]],
      lines: [[], [[9, 7]], [[9, 7]]],
      bones: [],
    });
    game.players[0].total = 50;
    game = ok(game, 0, play(9, 1, 0));
    expect(game.result).toEqual({ winners: [0, 1], points: [9, 9, 10] });
  });
});

describe("R15. End of the game", () => {
  /** Ends the last round with Ari going out and these totals before it. */
  const finish = (rounds: number, totals: number[]) => {
    const game = table({ hands: [[[9, 1]], [[1, 0]]] });
    game.rounds = rounds;
    game.startingDoubles = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].slice(-rounds);
    game.players.forEach((player, seat) => (player.total = totals[seat]));
    return ok(game, 0, play(9, 1, 0));
  };

  test("a Quick game is three rounds and a Full game is ten", () => {
    expect(deal(names(2), "quick", seeded(1)).rounds).toBe(3);
    expect(deal(names(2), "full", seeded(1)).rounds).toBe(10);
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
