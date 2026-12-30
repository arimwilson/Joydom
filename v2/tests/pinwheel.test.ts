import { expect, test } from "vitest";
import type { Tile } from "../src/game/game";
import { TALL } from "../src/client/Domino";
import { type Point, beside, pinwheel, tileSize } from "../src/client/pinwheel";
import { areas, between, box, layOut, tables } from "./pinwheel-tables";

// The pinwheel layout. The slow tests are in files of their own.

test("you're at the bottom, and the others go around clockwise", () => {
  for (const { area, players } of tables) {
    const lines = Array.from({ length: players }, (_, i): Tile[] => [[9, i]]);
    const layout = layOut(area, lines);
    // How far clockwise from straight down a spot is, or from another angle.
    const around = ({ x, y }: Point, from = 0) => {
      const degrees = (Math.atan2(layout.center.x - x, y - layout.center.y) * 180) / Math.PI;
      return (degrees - from + 720) % 360;
    };
    const first = layout.lines[0].tiles[0];
    expect(first.y).toBeGreaterThan(layout.center.y);
    const [, ...angles] = layout.lines.map(({ tiles }) => around(tiles[0], around(first)));
    expect(angles).toEqual([...angles].sort((a, b) => a - b));
  }
});

test("plates are beside their own lines, or in front of them", () => {
  for (const { size: name, area, players } of tables) {
    // There's no room for that on the smallest table.
    if (area.width < 390 && players > 6) continue;
    const layout = layOut(area, Array.from({ length: players }, (_, i): Tile[] => [[9, i]]));
    layout.lines.forEach(({ tiles: [tile], plate }, i) => {
      const [across, along] = [Math.abs(plate.x - tile.x), Math.abs(plate.y - tile.y)];
      const sideways = tile.angle % 180 > 0;
      const aside = sideways ? along - area.plate.height / 2 : across - area.plate.width / 2;
      const room = Math.max(44, layout.size * TALL) / 2 + 5;
      if (aside > room) throw new Error(`Plate ${i} of ${players} on ${name} is ${aside} away`);
    });
  }
});

test("with 2 or 3 players, every long line gets more of the table than with 4", () => {
  const long = Array.from({ length: 60 }, (_, i): Tile => (i % 2 ? [8, 9] : [9, 8]));
  for (const area of areas) {
    const [two, three, four] = [2, 3, 4].map((players) => {
      const { size, lines } = layOut(area, Array(players).fill(long));
      return size ** 2 * Math.min(...lines.map(({ tiles }) => tiles.length));
    });
    expect(two).toBeGreaterThan(three);
    expect(three).toBeGreaterThan(four);
  }
});

test("on a computer, 6 ordinary tiles always fit without hiding any", () => {
  for (const { area, players } of tables) {
    if (area.width < 768) continue;
    const line = Array.from({ length: 6 }, (_, i): Tile => (i % 2 ? [8, 9] : [9, 8]));
    const { lines } = layOut(area, Array(players).fill(line));
    expect(lines.map(({ hidden }) => hidden)).toEqual(Array(players).fill(0));
  }
});

test("a table that's too small has no layout", () => {
  const plate = { width: 88, height: 40 };
  const lines: Tile[][] = [[], [], [], []];
  expect(pinwheel({ width: 200, height: 150, plate, lines, pennies: [] })).toBe(null);
});

test("what goes beside a plate stays on the table, and covers as little as it can", () => {
  const area = { width: 600, height: 400 };
  const plate = { width: 160, height: 48 };
  const size = { width: 124, height: 50 };
  const taken = [
    { x: 500, y: 200, width: 100, height: 100, weight: 100 },
    { x: 80, y: 200, width: 100, height: 100, weight: 1 },
    { x: 300, y: 120, width: 300, height: 60, weight: 1 },
  ];
  const put = (x: number, y: number, count = taken.length) =>
    beside({ ...plate, x, y }, size, area, taken.slice(0, count));
  expect(put(300, 200, 0).side).toBe("right");
  expect(put(300, 200, 1).side).toBe("left");
  expect(put(300, 200, 2).side).toBe("above");
  expect(put(300, 200, 3).side).toBe("below");

  for (let x = 80; x <= 520; x += 20) {
    for (let y = 24; y <= 376; y += 16) {
      const place = put(x, y);
      const { left, top, right, bottom } = box("", place, size.width, size.height);
      expect(Math.min(left, top, area.width - right, area.height - bottom)).toBeGreaterThanOrEqual(0);
      const own = box("", { x, y }, plate.width, plate.height);
      expect(between(own, { name: "", left, top, right, bottom })).toBeCloseTo(7);
    }
  }
});

test("planning a table is fast, and only happens once", () => {
  const plan = (width: number, height: number, players: number) => {
    const start = performance.now();
    tileSize({ width, height, players, plate: { width: 168, height: 48 } });
    return performance.now() - start;
  };
  for (const players of [7, 8]) {
    // The fastest of a few, since this computer may be busy. It's about 8 on a laptop that isn't.
    const times = [1264, 1266, 1268, 1270].map((width) => plan(width, 477, players));
    expect(Math.min(...times)).toBeLessThan(25);
  }
  // This is remembered even if there's no room, and even after a look at another size.
  plan(500, 200, 6);
  plan(1200, 500, 6);
  expect(plan(500, 200, 6) + plan(1200, 500, 6)).toBeLessThan(1);
});
