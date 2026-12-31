import { type Tile, isDouble } from "../game/game";
import { TALL } from "./Domino";

/** The center of something. */
export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
type Box = Point & Size;
type Table = Size & { plate: Size; lines: Tile[][]; pennies: boolean[] };
type Area = Size & { plate: Size; players: number };
type Kind = "more" | "tile" | "double" | "penny";

/** Something on a line, or its start. `along` is its size the way the line goes, one of WAYS. */
type Piece = Point & { kind: Kind | "start"; way: number; along: number; across: number };

/** A line's pieces, and the room to keep after them. */
type Laid = { path: Piece[]; ends: Piece[] };

const [SMALLEST, BIGGEST] = [14, 58];
const [GAP, PLATE_GAP, BUTTON] = [2, 4, 44];

/** Down, left, up, and right. The next one is always a clockwise turn. */
const WAYS = [{ x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }, { x: 1, y: 0 }];

/** How many lines leave the middle each way, for 2 to 8 players. */
const LEAVING = [
  [1, 0, 1, 0], [1, 1, 0, 1], [1, 1, 1, 1], [1, 1, 2, 1],
  [1, 2, 1, 2], [1, 2, 2, 2], [2, 2, 2, 2],
];

/** About how many tiles a long line gets, for 2 to 8 players. */
const LONG = [16, 11, 8, 8, 7, 6, 6];

/** Things that only touch can seem to overlap a little, because of rounding. */
const overlap = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 - 0.01 &&
  Math.abs(a.y - b.y) < (a.height + b.height) / 2 - 0.01;

/**
 * Where everything goes in the pinwheel layout, or null if this many players don't fit. `lines`
 * and `pennies` start with yours and go in turn order, and `plate` is the size of the box with a
 * player's name. In the result, `size` is the short side of a tile, every x and y is the center of
 * something, and every angle turns an upright tile, with its first number on top, clockwise.
 */
export function pinwheel({ lines, pennies, ...area }: Table) {
  const plan = planFor({ ...area, players: lines.length });
  if (!plan) return null;
  const { size, center, plates, roads, lay } = plan;
  const spot = ({ x, y }: Point) => ({ x, y });
  const place = (piece: Piece) => {
    const crosswise = piece.kind === "double";
    return { ...spot(piece), angle: (piece.way * 90 + (crosswise ? 90 : 0)) % 360, crosswise };
  };

  const placeLine = (line: Tile[], i: number) => {
    const kinds = line.map((tile): Kind => (isDouble(tile) ? "double" : "tile"));
    const from = (hidden: number) => (hidden ? ["more" as const, ...kinds.slice(hidden)] : kinds);
    // Every plan has room for at least the last tile.
    let hidden = 0;
    while (hidden < line.length - 1 && !lay(i, from(hidden))) hidden++;
    const { path, ends } = lay(i, from(hidden))!;
    const [penny, tile, double, tileAfterPenny, doubleAfterPenny] = ends;
    // Exactly where the next tile would go, unless older ones would have to move for it.
    const next = (kind: Kind) => lay(i, [...from(hidden), kind])?.path.at(-1);
    return {
      tiles: path.slice(hidden ? 2 : 1).map((piece, j) => {
        return { tile: line[hidden + j], ...place(piece) };
      }),
      hidden,
      /** The button for the hidden tiles. It has at least 44 by 44 pixels to itself. */
      more: hidden ? spot(path[1]) : null,
      /** Where the next tile goes, after the penny if there is one. */
      next: place(pennies[i] ? tileAfterPenny : (next("tile") ?? tile)),
      nextDouble: place(pennies[i] ? doubleAfterPenny : (next("double") ?? double)),
      /** A penny is as wide as the short side of a tile. */
      penny: pennies[i] ? spot(penny) : null,
      plate: spot(plates[i]),
      /** The way a line starts out, from the middle to beside its plate. */
      road: roads[i].map(spot),
    };
  };
  // With two players, the starting double is crosswise to both lines.
  const startingDouble = { ...center, angle: lines.length === 2 ? 90 : 0 };
  return { size, center, startingDouble, lines: lines.map(placeLine) };
}

type Plan = ReturnType<typeof tryPlan>;
/** Making a plan is slow, and it's the same for a whole round, so this keeps the last few. */
const plans = new Map<string, Plan>();

/** The biggest tiles that leave room for a long line, or the smallest ones and room for fewer. */
function planFor(area: Area): Plan {
  const key = JSON.stringify(area);
  const known = plans.get(key);
  if (known !== undefined) return known;
  let plan: Plan = null;
  let tiles = LONG[area.players - 2];
  for (let size = BIGGEST; !plan && size >= SMALLEST; size--) plan = tryPlan(area, size, tiles);
  while (!plan && tiles > 1) plan = tryPlan(area, SMALLEST, --tiles);
  if (plans.size === 8) plans.delete(plans.keys().next().value!);
  plans.set(key, plan);
  return plan;
}

/** The size of the tiles in the pinwheel layout, or 0 if this many players don't fit. */
export const tileSize = (area: Area) => planFor(area)?.size ?? 0;

/**
 * Divides the table between the lines, and puts the plates where lines of `tiles` tiles don't need
 * the room. Plates are next to their own lines, except as a last resort, when `tiles` is 1.
 */
function tryPlan({ width, height, players, plate }: Area, size: number, tiles: number) {
  const plateSize = { width: plate.width + PLATE_GAP, height: plate.height + PLATE_GAP };
  const long = size * TALL;
  const button = Math.max(BUTTON, long);
  const lane = button + GAP;
  const leaving = LEAVING[players - 2];
  /** The way each line leaves the middle, and whether it's the second of two that do. */
  const ways = leaving.flatMap((count, way) => Array<number>(count).fill(way));
  const second = ways.map((way, line) => way === ways[line - 1]);
  const lanes = ways.map((way, line) => ((second[line] ? 1 : 1 - leaving[way]) * lane) / 2);
  // Nobody's line goes up with 3 players, so the others get some of that room.
  const center = { x: width / 2, y: height * (players === 3 ? 0.4 : 0.5) };

  /** The spot that's `out` from another one way, and `over` toward the next way. */
  const move = ({ x, y }: Point, way: number, out: number, over: number): Point => {
    const ahead = WAYS[way];
    const aside = WAYS[(way + 1) % 4];
    return { x: x + ahead.x * out + aside.x * over, y: y + ahead.y * out + aside.y * over };
  };
  /** How far out from the center a spot is, one way. */
  const outTo = ({ x, y }: Point, way: number) =>
    (x - center.x) * WAYS[way].x + (y - center.y) * WAYS[way].y;

  // Lines stay off the edge, the starting double, and the parts of the table that belong to other
  // lines. Every box includes half of the gap around it, so boxes can touch.
  const [doubleWidth, doubleHeight] = players === 2 ? [long, size] : [size, long];
  const middle = { ...center, width: doubleWidth + GAP, height: doubleHeight + GAP };
  const blocks: (Box & { line?: number })[] = [middle];
  const block = (way: number, out: number[], over: number[], line?: number) => {
    const [a, b] = [move(center, way, out[0], over[0]), move(center, way, out[1], over[1])];
    const [x, y] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    blocks.push({ x, y, width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y), line });
  };
  const far = width + height;
  const edgeOf = (way: number) =>
    Math.max(outTo({ x: 0, y: 0 }, way), outTo({ x: width, y: height }, way));
  const sideStart = (way: number) => (Math.max(1, leaving[(way + 1) % 4]) * lane) / 2;
  for (const way of WAYS.keys()) {
    block(way, [edgeOf(way) + GAP / 2, 2 * far], [-far, far]);
    // A side that nobody's line leaves from goes to the line that turns into it.
    const line = ways.indexOf(leaving[way] ? way : (way + 3) % 4);
    block(way, [sideStart(way), far], [(-leaving[way] * lane) / 2, far], line);
  }

  // Lines that go left or right start at the double, and the others start past those. Two lines
  // that go up or down together start far enough out for a plate to fit before they turn.
  const forPlate = size > SMALLEST ? Math.max(0, plateSize.height - (long + size) / 2 - GAP) : 0;
  const starts = ways.map((way, line): Piece => {
    const past = (leaving[1] * lane - GAP) / 2 + (leaving[way] === 2 ? forPlate : 0);
    const out = way % 2 || players === 2 ? size / 2 : past;
    return { kind: "start", ...move(center, way, out, lanes[line]), way, along: 0, across: 0 };
  });

  const boxOf = ({ x, y, way, along, across }: Piece): Box =>
    way % 2
      ? { x, y, width: along + GAP, height: across + GAP }
      : { x, y, width: across + GAP, height: along + GAP };
  /** An ordinary tile keeps as much room beside it as a double needs. */
  const roomFor = (piece: Piece) =>
    boxOf(piece.kind === "tile" ? { ...piece, across: long } : piece);

  /** The free places that touch the end of a line: straight ahead, and then around a corner. */
  function* options(line: number, path: Piece[], kind: Kind) {
    const last = path.at(-1)!;
    const along = { more: button, tile: long, double: size, penny: size }[kind];
    const across = { more: button, tile: size, double: long, penny: size }[kind];
    const at = (out: number, over: number, way = (last.way + 1) % 4): Piece => {
      const { x, y } = move(last, last.way, out, over);
      return { kind, x, y, way, along, across };
    };
    const end = last.along / 2 + GAP;
    const ahead = at(end + along / 2, 0, last.way);
    const pastEnd = at(end + (last.kind === "start" ? long : size) / 2, (along - size) / 2);
    const beside = at(0, last.across / 2 + GAP + along / 2);
    const short = last.kind === "double" || last.kind === "penny";
    const corners = short ? [beside] : last.kind === "more" ? [pastEnd, beside] : [pastEnd];
    for (const piece of [ahead, ...corners]) {
      const [box, room] = [boxOf(piece), roomFor(piece)];
      // Around a corner, only the piece itself has to stay clear of the last two.
      const isTaken =
        blocks.some((other) => (other.line ?? -1) !== line && overlap(room, other)) ||
        path.some((other, i) => overlap(i < path.length - 2 ? room : box, boxOf(other)));
      if (!isTaken) yield piece;
    }
  }

  /** The room to keep after a line, with and without a penny. It's null if there isn't enough. */
  const endsOf = (line: number, path: Piece[]) => {
    // There's always a tile after the button.
    if (path.at(-1)!.kind === "more") return [];
    const either = (path: Piece[]) => {
      const tile = options(line, path, "tile").next().value;
      const double = tile && options(line, path, "double").next().value;
      return double && [tile, double];
    };
    const next = either(path);
    if (!next) return null;
    for (const penny of options(line, path, "penny")) {
      const afterPenny = either([...path, penny]);
      if (afterPenny) return [penny, ...next, ...afterPenny];
    }
    return null;
  };

  /** Every line that's been laid out, since longer ones start the same way. */
  const laid = new Map<string, Laid | null>();
  /**
   * Lays out a line, or returns null if it doesn't fit. It turns when it couldn't turn any later.
   * That only depends on the tiles so far, so they don't move when the line grows.
   */
  const lay = (line: number, kinds: Kind[]): Laid | null => {
    const key = `${line} ${kinds}`;
    if (!laid.has(key)) laid.set(key, layNext(line, kinds));
    return laid.get(key)!;
  };
  const layNext = (line: number, kinds: Kind[]): Laid | null => {
    const before = kinds.length > 0 ? lay(line, kinds.slice(0, -1)) : { path: [] };
    if (!before) return null;
    const { path } = before;
    const places = kinds.length > 0 ? options(line, path, kinds.at(-1)!) : [starts[line]];
    for (const piece of places) {
      const ends = endsOf(line, [...path, piece]);
      if (ends) return { path: [...path, piece], ends };
    }
    return null;
  };

  // Sample lines show how much room to keep free of plates, and how far out each line turns.
  const taken = blocks.filter((other) => other.line === undefined);
  const turns: number[] = [];
  for (const line of ways.keys()) {
    const way = ways[line];
    laid.clear();
    for (const first of ["tile", "more"] as const) {
      for (const doubles of [[1], [2], [1, 3], []]) {
        const kinds = Array<Kind>(Math.max(2, tiles)).fill("tile").fill(first, 0, 1);
        for (const i of doubles) if (i < kinds.length) kinds[i] = "double";
        const sample = lay(line, kinds);
        if (!sample) return null;
        turns[line] = Math.max(...sample.path.map((piece) => outTo(piece, way)));
      }
    }
    const used = [...laid.values()].flatMap((each) => [each!.path.at(-1)!, ...each!.ends]);
    taken.push(...used.map(roomFor));
    // The first of two lines turns along the edge, and the second one turns before that.
    if (second[line + 1]) {
      const turned = used.filter((piece) => piece.way !== way);
      const edge = Math.min(far, ...turned.map((piece) => outTo(piece, way) - (long + GAP) / 2));
      blocks.splice(blocks.findIndex((other) => other.line === line), 1);
      block(way, [sideStart(way), far], [-lane, 0], line);
      block(way, [edge, far], [0, far], line);
      block(way, [sideStart(way), edge], [0, far], line + 1);
    }
  }

  // Each plate goes beside its line or in front of it, as near as it can to the first turn.
  const anywhere = Array.from({ length: far / 2 }, (_, i) => 2 * i - far / 2);
  const plates: Box[] = [];
  for (const line of [...ways.keys()].sort((a, b) => Number(second[b]) - Number(second[a]))) {
    const way = ways[line];
    const { width: w, height: h } = plateSize;
    const [along, across] = way % 2 ? [w, h] : [h, w];
    const near = [across + lane, -across - lane, across - lane, lane - across].map((n) => n / 2);
    let best = Infinity;
    for (const over of tiles > 1 ? near : anywhere) {
      const at = (out: number) => move(center, way, out, lanes[line] + over);
      // Only what's this far over can be in the way.
      const reach = way % 2 ? { width: 2 * far, height: h } : { width: w, height: 2 * far };
      const strip = { ...at(0), ...reach };
      const inWay = taken.filter((other) => overlap(strip, other));
      for (let out = sideStart(way) + along / 2; out < edgeOf(way); out++) {
        const { x, y } = at(out);
        const box = { x, y, width: w, height: h };
        const distance = Math.abs(out - turns[line]) + 3 * Math.abs(over);
        if (distance >= best || inWay.some((other) => overlap(box, other))) continue;
        [best, plates[line]] = [distance, box];
      }
    }
    if (!plates[line]) return null;
    taken.push(plates[line]);
  }
  blocks.push(...plates);
  laid.clear();
  const roads = starts.map((start, line) => {
    const out = outTo(plates[line], start.way) - outTo(start, start.way);
    return [start, move(start, start.way, out, 0)];
  });
  return { size, center, plates, roads, lay };
}

/** How far from a plate to put something that belongs to it. */
const BESIDE = 7;

/**
 * Where to put something that belongs to a plate, such as what its player says: on the side where
 * it covers the least of what's `taken`. The more a box weighs, the worse it is to cover.
 */
export function beside(plate: Box, size: Size, area: Size, taken: (Box & { weight: number })[]) {
  const [across, down] = [plate.width + size.width, plate.height + size.height].map(
    (both) => both / 2 + BESIDE,
  );
  // On every side, it can slide along until its middle is at a corner of the plate.
  const places = [0, -0.25, 0.25, -0.5, 0.5].flatMap((slide) => {
    const [x, y] = [plate.x + slide * plate.width, plate.y + slide * plate.height];
    return [
      { side: "right", ...size, x: plate.x + across, y },
      { side: "left", ...size, x: plate.x - across, y },
      { side: "above", ...size, x, y: plate.y - down },
      { side: "below", ...size, x, y: plate.y + down },
    ];
  });
  const fits = ({ x, y }: Point) =>
    2 * Math.abs(x - area.width / 2) <= area.width - size.width &&
    2 * Math.abs(y - area.height / 2) <= area.height - size.height;
  const costs = places.map((place) =>
    fits(place)
      ? taken.reduce((sum, other) => sum + other.weight * shared(place, other), 0)
      : Infinity,
  );
  return places[costs.indexOf(Math.min(...costs))];
}

/** The area that two boxes share. */
function shared(a: Box, b: Box): number {
  const along = (x: number, width: number, otherX: number, otherWidth: number) =>
    Math.min(x + width / 2, otherX + otherWidth / 2) - Math.max(x - width / 2, otherX - otherWidth / 2);
  const width = along(a.x, a.width, b.x, b.width);
  const height = along(a.y, a.height, b.y, b.height);
  return Math.max(0, width) * Math.max(0, height);
}
