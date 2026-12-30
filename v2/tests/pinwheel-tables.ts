import { type Random, type Tile } from "../src/game/game";
import { TALL } from "../src/client/Domino";
import { type Point, pinwheel } from "../src/client/pinwheel";
import { id, seeded } from "./helpers";

// Tables of every size for the pinwheel's tests, with 2 to 8 players and many random lines. Those
// tests are in several files, so that they run at the same time.

export const areas = [
  { width: 1920, height: 800, plate: { width: 180, height: 56 } },
  { width: 1440, height: 640, plate: { width: 160, height: 52 } },
  { width: 1280, height: 560, plate: { width: 160, height: 52 } },
  { width: 1024, height: 600, plate: { width: 140, height: 48 } },
  { width: 768, height: 640, plate: { width: 130, height: 48 } },
  { width: 390, height: 420, plate: { width: 88, height: 40 } },
  { width: 320, height: 300, plate: { width: 64, height: 36 } },
];
export const tables = areas.flatMap((area) =>
  [2, 3, 4, 5, 6, 7, 8].map((players) => ({ size: `${area.width}x${area.height}`, players, area })),
);

type Area = (typeof areas)[number];
export type Layout = NonNullable<ReturnType<typeof pinwheel>>;
export type Place = Point & { angle: number };

export function layOut(area: Area, lines: Tile[][], pennies = lines.map(() => false)): Layout {
  const layout = pinwheel({ ...area, lines, pennies });
  if (!layout) throw new Error("It doesn't fit");
  return layout;
}

/** Lines from one set of tiles, like in a game, up to about this long. */
function randomLines(players: number, length: number, random: Random): Tile[][] {
  const start = Math.floor(random() * 10);
  const used = new Set([id([start, start])]);
  const lines = Array.from({ length: players }, (): Tile[] => []);
  for (let i = 0; i < length * players; i++) {
    const line = lines[Math.floor(random() * players)];
    const end = line.at(-1)?.[1] ?? start;
    const others = [...Array(10).keys()].filter((other) => !used.has(id([end, other])));
    if (others.length === 0) continue;
    // More doubles than in a game, since they're harder to lay out.
    const double = others.includes(end) && random() < 0.4;
    const tile: Tile = [end, double ? end : others[Math.floor(random() * others.length)]];
    used.add(id(tile));
    line.push(tile);
  }
  return lines;
}

/** Checks many random lines, from empty ones to longer ones than most games have. */
export function checkMany(
  { players, area }: (typeof tables)[number],
  count: number,
  check: (lines: Tile[][], random: Random) => void,
) {
  const random = seeded(area.width + players);
  for (let i = 0; i < count; i++) check(randomLines(players, (30 * i) / count, random), random);
}

interface Box {
  name: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const box = (name: string, { x, y }: Point, width: number, height: number): Box => {
  const [w, h] = [width / 2, height / 2];
  return { name, left: x - w, top: y - h, right: x + w, bottom: y + h };
};
export const tileBox = (name: string, place: Place, size: number) =>
  place.angle % 180 ? box(name, place, size * TALL, size) : box(name, place, size, size * TALL);

/** The space between two boxes, or less than 0 if they overlap. */
export const between = (a: Box, b: Box) =>
  Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom);
