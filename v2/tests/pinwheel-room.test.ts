import { test } from "vitest";
import { between, box, checkMany, layOut, tables, tileBox } from "./pinwheel-tables";

// The pinwheel layout. A failure names the size of the table, the number of players, and what's wrong.

test.each(tables)("$size, $players players: nothing overlaps or goes off the table", (table) => {
  const { width, height, plate } = table.area;
  checkMany(table, 50, (lines, random) => {
    const layout = layOut(table.area, lines, lines.map(() => random() < 0.5));
    const { size } = layout;
    const boxes = [
      tileBox("the starting double", layout.startingDouble, size),
      ...layout.lines.flatMap((line, i) => [
        ...line.tiles.map((tile) => tileBox(`${tile.tile} on line ${i}`, tile, size)),
        ...(line.more ? [box(`button ${i}`, line.more, 44, 44)] : []),
        ...(line.penny ? [box(`penny ${i}`, line.penny, size, size)] : []),
        box(`plate ${i}`, line.plate, plate.width, plate.height),
        // Only one of these is on the table at a time.
        tileBox(`next ${i}`, line.next, size),
        tileBox(`next ${i}`, line.nextDouble, size),
      ]),
    ];
    boxes.forEach((a, i) => {
      if (a.left < 0 || a.top < 0 || a.right > width || a.bottom > height) {
        throw new Error(`${a.name} is off the table`);
      }
      for (const b of boxes.slice(0, i)) {
        if (a.name !== b.name && between(a, b) < 1.9) {
          throw new Error(`${a.name} is too close to ${b.name}`);
        }
      }
    });
  });
});
