// The plain computer player (§7).

import { type Action, type Tile, isDouble } from "../game/game";
import type { View } from "../game/view";

/** Chooses a move for the seat whose turn it is, knowing only what that seat may see. */
export function chooseMove(view: View): Action {
  if (view.canDraw) return { type: "draw" };
  if (view.canPass) return { type: "pass" };

  const hand = view.hand.map(({ tile }) => tile);
  const canFollow = (double: Tile) =>
    isDouble(double) && hand.some((tile) => tile !== double && tile.includes(double[0]));
  // Compared from left to right. Playing two tiles in one turn takes a double and its follow.
  const appeal = (tile: Tile, line: number) => [
    hand.length === (canFollow(tile) ? 2 : 1),
    line === view.seat,
    canFollow(tile),
    tile[0] + tile[1],
  ];
  const plays = view.hand.flatMap(({ tile, lines }) =>
    lines.map((line) => ({ tile, line, appeal: appeal(tile, line).map(Number) })),
  );
  const [{ tile, line }] = plays.sort((a, b) => {
    const i = a.appeal.findIndex((value, at) => value !== b.appeal[at]);
    return i < 0 ? 0 : b.appeal[i] - a.appeal[i];
  });
  return { type: "play", tile, line };
}
