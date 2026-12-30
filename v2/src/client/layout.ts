import { type Tile, isDouble } from "../game/game";
import { TALL } from "./Domino";

export interface Layout {
  /** Phones and tablets: names above the lines, and the hand below the title. */
  small: boolean;
  /** Five or more players on a phone: names beside the lines, and smaller tiles. */
  dense: boolean;
  /** The short side of a tile, in pixels. */
  handTile: number;
  lineTile: number;
  /** How wide a line can be. */
  room: number;
}

/**
 * How big to draw everything (§8). Your hand gets one row if its tiles stay big enough, and two
 * if not. The lines share whatever height is left, after a tip if there is one.
 */
export function layoutFor(
  width: number,
  height: number,
  tiles: number,
  lines: number,
  tip: boolean,
): Layout {
  const small = width < 900;
  const medium = width >= 600;
  const large = width >= 1500;
  const short = small && height < 600;
  const dense = small && !medium && lines > 4;

  const gap = small && !medium ? 8 : 10;
  const handWidth = small ? width - 24 : width - 564;
  const across = (count: number) => Math.floor((handWidth - gap * (count - 1)) / count);
  const biggest = small ? (medium ? 66 : 45) : large ? 80 : 68;
  const count = Math.max(1, tiles);
  const handTile = Math.max(
    30,
    across(count) >= (short ? 34 : 42)
      ? Math.min(biggest, across(count))
      : Math.min(short ? 36 : biggest, across(Math.ceil(count / 2))),
  );
  const rows = Math.ceil(count / Math.max(1, Math.floor((handWidth + gap) / (handTile + gap))));
  const hand = rows * handTile * TALL + (rows - 1) * gap;

  // These heights and widths match style.css.
  const top = small && !medium ? 46 : 56;
  const bottom = hand + (small ? 64 + (medium ? 22 : 14) : 44);
  const between = 9 + (tip ? (width < 360 ? 66 : 50) : 0);
  const each = (height - top - bottom - between) / lines - (dense ? 7 : small ? 32 : 13);
  const least = small ? 15 : 20;
  const most = small ? (medium ? 44 : 30) : large ? 64 : 50;
  const lineTile = Math.max(least, Math.min(most, Math.floor(each / TALL)));
  const room = width - (dense ? 120 : small ? 31 : 279);
  return { small, dense, handTile, lineTile, room };
}

/**
 * Which of a line's tiles to show, after the starting double, and how big. It hides the oldest
 * ones to leave `extra` pixels for what comes after them. It shrinks them only if that isn't
 * enough, or if the line is `open` to show them all.
 */
export function fitLine(line: Tile[], room: number, size: number, extra: number, open: boolean) {
  const needed = (count: number, tile: number) => {
    const shown = line.slice(line.length - count);
    const tiles = shown.reduce((sum, each) => sum + (isDouble(each) ? tile : 2 * tile) + 3, 0);
    const more = count < line.length || open ? 47 : 0;
    return tile + 3 + tiles + more + extra;
  };
  let count = line.length;
  while (!open && count > 1 && needed(count, size) > room) count--;
  const smallest = open ? 12 : (size * 2) / 3;
  while (size > smallest && needed(count, size) > room) size--;
  return { size, hidden: line.length - count };
}
