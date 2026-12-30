import { expect, test } from "vitest";
import { isDouble } from "../src/game/game";
import { TALL } from "../src/client/Domino";
import type { Point } from "../src/client/pinwheel";
import { type Layout, type Place, between, box, checkMany, layOut, tables, tileBox } from "./pinwheel-tables";

// The pinwheel layout. A failure names the size of the table, the number of players, and what's wrong.

test.each(tables)("$size, $players players: lines are laid out like real ones", (table) => {
  checkMany(table, 50, (lines, random) => {
    const pennies = lines.map(() => random() < 0.5);
    const { size, lines: places } = layOut(table.area, lines, pennies);
    places.forEach(({ tiles, hidden, more, penny, next, nextDouble }, i) => {
      // The latest tiles are the ones that show.
      expect(tiles.map(({ tile }) => tile)).toEqual(lines[i].slice(hidden));
      expect(tiles.length > 0).toBe(lines[i].length > 0);
      expect(more !== null).toBe(hidden > 0);
      expect(penny !== null).toBe(pennies[i]);

      tiles.forEach((tile, j) => {
        if (tile.crosswise !== isDouble(tile.tile)) throw new Error("Only doubles are crosswise");
        if (j > 0) checkTouching(tiles[j - 1], tile, size);
      });
      // After the last tile comes the penny if there is one, and then the next tile.
      const last = tiles.length > 0 ? [tileBox("last", tiles.at(-1)!, size)] : [];
      const middle = penny ? [box("penny", penny, size, size)] : [];
      for (const place of [next, nextDouble]) {
        const row = [...last, ...middle, tileBox("next", place, size)];
        row.slice(1).forEach((each, j) => expect(between(row[j], each)).toBeCloseTo(2));
      }
    });
  });
});

type PlacedTile = Layout["lines"][number]["tiles"][number];

function checkTouching(last: PlacedTile, tile: PlacedTile, size: number) {
  const gap = between(tileBox("last", last, size), tileBox("tile", tile, size));
  if (Math.abs(gap - 2) > 0.01) throw new Error(`The gap before ${tile.tile} is ${gap}`);
  // The way the line goes there, whichever way a double lies.
  const way = ({ angle, crosswise }: PlacedTile) => angle + (crosswise ? 270 : 0);
  const turn = (way(tile) - way(last) + 720) % 360;
  if (turn !== 0 && turn !== 90) throw new Error(`The line turns the wrong way at ${tile.tile}`);
  // Doubles are crosswise to the tiles before and after them, unless the line turns there.
  const parallel = tile.angle % 180 === last.angle % 180;
  const hasDouble = tile.crosswise || last.crosswise;
  if (parallel !== (hasDouble ? turn > 0 : turn === 0)) throw new Error(`${tile.tile} is turned`);
  // Lines never turn at the double itself, only after it.
  if (tile.crosswise && turn > 0) throw new Error(`${tile.tile} is in line with ${last.tile}`);
  // The side nearer the start is the one that touches. A double's sides are just as near.
  const [near, far] = [halfOf(tile, -1, size), halfOf(tile, 1, size)];
  const isBackwards = distance(near, last) >= distance(far, last);
  if (isBackwards && !tile.crosswise) throw new Error(`${tile.tile} is backwards`);
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** The center of a tile's first half (-1) or second half (1). */
function halfOf({ x, y, angle }: Place, side: -1 | 1, size: number): Point {
  const radians = (angle * Math.PI) / 180;
  const out = (side * size * TALL) / 4;
  return { x: x - Math.sin(radians) * out, y: y + Math.cos(radians) * out };
}
