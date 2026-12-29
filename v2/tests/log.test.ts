import { expect, test } from "vitest";
import { type Action, type Game, act } from "../src/game/game";
import { describeUpdate } from "../src/game/log";
import { play, seeded, table } from "./helpers";

test("the log says what each player did and what came of it", () => {
  let game: Game = table({
    hands: [[[5, 3], [6, 0], [4, 2]], [[8, 7], [9, 8]], [[9, 1]]],
    lines: [[[9, 5]], [[9, 3]], [[9, 1]]],
    pennies: [1],
    bones: [[4, 4], [7, 6]],
  });
  const log: string[] = [];
  const update = (seat: number, action: Action) => {
    const outcome = act(game, seat, action, seeded(1));
    log.push(describeUpdate(game, seat, action, outcome));
    if ("game" in outcome) game = outcome.game;
  };

  update(0, play(6, 0, 0));
  update(0, play(5, 3, 1));
  update(1, { type: "callOut", seat: 2 });
  update(0, { type: "takeBack" });
  update(0, play(5, 3, 0));
  update(1, { type: "pass" });

  // Columns are lined up with spaces, which don't matter here.
  expect(log.map((line) => line.replace(/ +/g, " "))).toEqual([
    "Ari plays 6-0 on own line. Refused: That tile doesn't fit there 5 3¢ 1 2 6-0 5-3 4-2",
    "Ari plays 5-3 on Reece's line, gets a penny, can't play on own 5¢ 5¢ 1 2 6-0 4-2",
    "Reece calls out Ana: right, they draw 4-4 7-6 5¢ 5¢ 1 0 9-8 8-7",
    "Ari takes back 5-3, loses their penny 5 3¢ 1 0 6-0 5-3 4-2",
    "Ari plays 5-3 on own line 3 3¢ 1 0 6-0 4-2",
    "Reece passes 3 3¢ 1 0 9-8 8-7",
  ]);
});
