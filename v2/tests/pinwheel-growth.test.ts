import { expect, test } from "vitest";
import { checkMany, layOut, tables } from "./pinwheel-tables";

// The pinwheel layout. A failure names the size of the table, the number of players, and what's wrong.

test.each(tables)("$size, $players players: nothing moves until tiles are hidden", (table) => {
  const empty = layOut(table.area, Array.from({ length: table.players }, () => []));
  expect(empty.size).toBeGreaterThanOrEqual(14);
  expect(empty.size).toBeLessThanOrEqual(58);

  checkMany(table, 5, (lines) => {
    let before = empty;
    const longest = Math.max(...lines.map((line) => line.length));
    for (let length = 1; length <= longest; length++) {
      const shorter = lines.map((line) => line.slice(0, length));
      const layout = layOut(table.area, shorter);
      expect(layout.size).toBe(empty.size);
      layout.lines.forEach((line, i) => {
        const old = before.lines[i];
        expect(line.plate).toEqual(old.plate);
        if (line.hidden < old.hidden) throw new Error("Hidden tiles came back");
        if (line.hidden > old.hidden || lines[i].length < length) return;
        // The new tile is where the layout said it would go.
        const { tile, ...place } = line.tiles.at(-1)!;
        expect(place).toEqual(place.crosswise ? old.nextDouble : old.next);
        expect(line.tiles.slice(0, -1)).toEqual(old.tiles);
      });
      before = layout;
    }
  });
});
