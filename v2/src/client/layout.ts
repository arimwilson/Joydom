import { type Tile, isDouble } from "../game/game";
import { TALL } from "./Domino";

/** Three sizes of screen. The widths match style.css. */
const screenOf = (width: number) => ({
  /** Phones and tablets: names above the lines, and the hand below the title. */
  small: width < 900,
  phone: width < 600,
  large: width >= 1500,
});

export interface Layout extends ReturnType<typeof screenOf> {
  /** Five or more players on a phone: names beside the lines, and smaller tiles. */
  dense: boolean;
  /** A tablet without the height for its players: names beside the lines, as on a desktop. */
  low: boolean;
  /** The short side of a tile, in pixels. */
  handTile: number;
  lineTile: number;
  /** How wide a line can be. */
  room: number;
}

/** The size of your tiles, and how tall your hand is. It's two rows if one would be too small. */
function handFor(width: number, height: number, tiles: number) {
  const { small, phone, large } = screenOf(width);
  const short = small && height < 600;
  const gap = phone ? 6 : 10;
  const across = (count: number) =>
    Math.floor(((small ? width - 24 : width - 564) - gap * (count - 1)) / count);
  // Not much bigger than the tiles on the table, but still easy to grab
  const biggest = phone ? 35 : small ? 44 : large ? 64 : 52;
  const count = Math.max(1, tiles);
  const rows = across(count) >= 34 ? 1 : 2;
  // On a wide screen, two rows can't take too much of the height.
  const most = rows === 1 ? biggest : short ? 36 : small ? biggest : Math.min(biggest, height / 19);
  const size = Math.max(30, Math.floor(Math.min(most, across(Math.ceil(count / rows)))));
  return { size, height: rows * size * TALL + (rows - 1) * gap };
}

/** The space around the pinwheel, for what pokes out of it, such as the star. */
export const EDGE = 8;

/**
 * The room for the pinwheel. It's what there is at the start of a round, without a tip, so nothing
 * that happens during a round changes it, and every tile keeps its place. That includes opening or
 * closing the reactions, so it has them the way they start: closed on phones and tablets.
 */
export function pinwheelRoom(width: number, height: number, players: number) {
  const { small, phone } = screenOf(width);
  const table = Math.max(height, width > height && height < 520 ? 640 : 520);
  // How many tiles everyone's dealt
  const hand = handFor(width, height, players <= 4 ? 9 : players <= 6 ? 8 : 6);
  const [header, reactions] = [phone ? 46 : 56, small ? 1.5 : 56.5];
  // On phones and tablets, the title is above your hand.
  const footer = small ? 70 + (phone ? 14 : 22) + hand.height : 44 + hand.height;
  const lines = Math.floor(table - header - reactions - footer);
  return { width: width - 2 * EDGE, height: lines - 2 * EDGE };
}

/**
 * How big to draw everything (§8). The lines share the height that's left for them, `area`. Every
 * number here matches style.css.
 */
export function layoutFor(
  width: number,
  height: number,
  area: number,
  tiles: number,
  lines: number,
): Layout {
  const screen = screenOf(width);
  const { small, phone, large } = screen;
  const dense = phone && lines > 4;
  // It doesn't depend on `area`, so nothing that happens during a round moves the names.
  const low = small && !phone && height < 100 * lines + 200;
  const above = small && !dense && !low;
  const handTile = handFor(width, height, tiles).size;

  const each = (area - 4) / lines - (above ? 41 : small ? 7 : 13);
  const least = small ? 15 : 20;
  const most = small ? (phone ? 30 : 44) : large ? 64 : 50;
  const lineTile = Math.max(least, Math.min(most, Math.floor(each / TALL)));
  const room = width - (dense ? 126 : low ? 256 : small ? 31 : 293);
  return { ...screen, dense, low, handTile, lineTile, room };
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
