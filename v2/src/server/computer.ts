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
  // Each reason outweighs all those after it. Pips never add up to more than 18. Playing two
  // tiles in one turn takes a double and its follow.
  const appeal = (tile: Tile, line: number) =>
    (hand.length === (canFollow(tile) ? 2 : 1) ? 400 : 0) +
    (line === view.seat ? 200 : 0) +
    (canFollow(tile) ? 100 : 0) +
    tile[0] +
    tile[1];
  const plays = view.hand.flatMap(({ tile, lines }) =>
    lines.map((line) => ({ tile, line, appeal: appeal(tile, line) })),
  );
  const [{ tile, line }] = plays.sort((a, b) => b.appeal - a.appeal);
  return { type: "play", tile, line };
}
