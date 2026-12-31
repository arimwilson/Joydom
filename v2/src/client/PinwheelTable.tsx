import type { CSSProperties, ReactNode } from "react";
import { type Tile, isDouble } from "../game/game";
import { CloseIcon, Domino, TALL, tileName } from "./Domino";
import { EDGE } from "./layout";
import { CallOut, Cover, type LinesProps, Penny, Spot, Start, Tiles, Who, lineAt } from "./pieces";
import { type Point, type Size, beside, pinwheel } from "./pinwheel";

interface PinwheelProps extends LinesProps {
  /** What it's planned for, and how tall the table is now. */
  room: Size;
  height: number;
  /** How much space a player's name gets. */
  plate: Size;
}

type Place = NonNullable<ReturnType<typeof pinwheel>>["lines"][number];

// How big these can get. They match style.css.
export const BIG_PLATE = { width: 168, height: 48 };
export const SMALL_PLATE = { width: 92, height: 40 };
const MORE = { width: 44, height: 44 };
const CALL_OUT = { width: 100, height: 44 };
const COVER = { width: 132, height: 50 };
const SAYING = { width: 124, height: 48 };

/** The Pinwheel layout: lines that go around the starting double, like on a real table. */
export function PinwheelTable({ room, height, plate, ...props }: PinwheelProps) {
  const { view, picked, open, onOpen, send } = props;
  const compact = plate === SMALL_PLATE;
  const starting = view.startingDouble === null;
  const states = view.players.map((_, i) => lineAt(props, (view.seat + i) % view.players.length));
  const places = pinwheel({
    ...room,
    plate,
    lines: states.map(({ player }) => player.line),
    pennies: states.map(({ player }) => player.penny),
  })!;
  const { size, center, startingDouble } = places;
  const lines = states.map((state, i) => {
    const place = places.lines[i];
    const isDoubleNext = state.next !== null && isDouble(state.next);
    return { ...state, place, end: isDoubleNext ? place.nextDouble : place.next };
  });

  /** The room for a tile that lies this way. */
  const roomFor = (angle: number): Size => {
    const [short, long] = [size, size * TALL];
    return angle % 180 ? { width: long, height: short } : { width: short, height: long };
  };

  // What a player says, and what you can do about it, go where they cover the least. That's never
  // a button, a name, or a place to play, if there's anywhere else. The last tile on a line comes
  // next, because it's the one you have to match.
  const taken = lines.flatMap(({ place, end, next }) => [
    { ...place.plate, ...plate, weight: 100 },
    ...(place.more ? [{ ...place.more, ...MORE, weight: 100 }] : []),
    ...(place.penny ? [{ ...place.penny, width: size, height: size, weight: 100 }] : []),
    ...(next ? [{ ...end, ...roomFor(end.angle), weight: 100 }] : []),
    ...place.tiles.map((tile, i) => {
      const isEnd = i === place.tiles.length - 1;
      return { ...tile, ...roomFor(tile.angle), weight: isEnd ? 20 : 1 };
    }),
  ]);
  taken.push({ ...center, ...roomFor(startingDouble.angle), weight: starting ? 100 : 1 });
  const put = (key: string, line: (typeof lines)[number], box: Size, what: ReactNode) => {
    const place = beside({ ...line.place.plate, ...plate }, box, room, taken);
    taken.push({ ...place, weight: 100 });
    return (
      <div key={key} className={`said ${place.side}`} style={{ ...at(place), ...box }}>
        {what}
      </div>
    );
  };
  // Buttons get the best places.
  const buttons = lines.flatMap((line) => {
    const { seat, player, canCallOut } = line;
    const about = { player, seat, send };
    return [
      canCallOut && put(`call ${seat}`, line, CALL_OUT, <CallOut {...about} />),
      player.canCover && put(`cover ${seat}`, line, COVER, <Cover {...about} />),
    ];
  });
  const sayings = lines.map(
    (line) =>
      line.saying &&
      put(`say ${line.seat}`, line, SAYING, <span className="saying">{line.saying}</span>),
  );

  // A tip, or a second row in your hand, only makes everything a little smaller.
  const scale = Math.min(1, height / (room.height + 2 * EDGE) || 1);
  return (
    <div className="pinwheel" style={{ ...room, scale }}>
      {lines.map(({ seat, place, next, end, className, onClick }) => {
        const [path, ...rest] = roadOf(place, plate, size, next && end);
        return (
          <svg key={seat} className={`road ${className}`} aria-hidden="true" onClick={onClick}>
            <path d={[...path, ...rest].map(outline).join("")} />
            {/* You can drop a tile on the path, too. */}
            {path.map(({ x, y, width, height }, i) => (
              <rect
                key={i}
                x={x - width / 2}
                y={y - height / 2}
                {...{ width, height }}
                data-line={seat}
              />
            ))}
          </svg>
        );
      })}
      <div
        className="placed"
        style={at(center)}
        // It goes on every line at once, so any line will do.
        data-line={starting ? view.seat : undefined}
      >
        <Start
          view={view}
          picked={picked}
          size={size}
          upright={startingDouble.angle === 0}
          onPlay={lines[0].play}
        />
      </div>
      {lines.map(({ seat, place, player, next, end, ...line }) => (
        <section
          key={seat}
          className={line.className}
          aria-label={line.name}
          onClick={line.onClick}
        >
          <div className="plate" style={{ ...at(place.plate), ...plate }} data-line={seat}>
            <Who
              player={player}
              seat={seat}
              face={compact ? 20 : 36}
              compact={compact}
              personality={!compact}
            />
          </div>
          {place.more && (
            <button
              type="button"
              className="more"
              style={at(place.more)}
              aria-label={`Show ${place.hidden} more tiles`}
              onClick={() => onOpen(seat)}
            >
              +{place.hidden}
            </button>
          )}
          {/* You can drop a tile on any of these, on the plate, or where the next one goes. If it
              doesn't fit, the server says why. */}
          {place.tiles.map((tile, i) => {
            const isLast = line.isLast && i === place.tiles.length - 1;
            return (
              <div
                key={tileName(tile.tile)}
                className="placed"
                style={{ ...at(tile), rotate: `${tilt(tile.tile)}deg` }}
                data-line={seat}
              >
                <Domino {...lying(tile.tile, tile.angle)} size={size} mark={isLast ? "last" : undefined} />
              </div>
            );
          })}
          {place.penny && (
            <div className="placed" style={at(place.penny)}>
              <Penny size={size} />
            </div>
          )}
          <div className="placed" style={{ ...at(end), ...roomFor(end.angle) }} data-line={seat}>
            {next && (
              <Spot label={line.nextLabel} onPlay={line.play}>
                <Domino {...lying(next, end.angle)} size={size} />
              </Spot>
            )}
          </div>
        </section>
      ))}
      {buttons}
      {sayings}
      {open !== null && <WholeLine {...props} seat={open} onClose={() => onOpen(null)} />}
    </div>
  );
}

const at = ({ x, y }: Point): CSSProperties => ({ left: x, top: y });

/** People don't lay tiles perfectly straight. */
const tilt = ([a, b]: Tile) => (((3 * a + 5 * b) % 7) - 3) * 0.5;

/** How to draw a tile at an angle, so that its side always shows below it and on its right. */
const lying = ([a, b]: Tile, angle: number): { tile: Tile; upright: boolean } => ({
  tile: angle === 90 || angle === 180 ? [b, a] : [a, b],
  upright: angle % 180 === 0,
});

interface Box extends Point, Size {
  /** How round its corners are. */
  r: number;
}

/**
 * The ground under a line, as boxes that overlap. First the path from the middle to the player's
 * name, and then the name and a wider part under the tiles, including the one you might play next.
 */
function roadOf(
  place: Place,
  plate: Size,
  size: number,
  next: Place["next"] | null,
): [path: Box[], ...rest: Box[]] {
  const [narrow, wide, r] = [0.6 * size, 1.52 * size, 0.26 * size];
  const strip = (a: Point, b: Point, width: number): Box => ({
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    width: Math.abs(a.x - b.x) + width,
    height: Math.abs(a.y - b.y) + width,
    r,
  });
  const [start, near] = place.road;
  const first = place.more ? start : (place.tiles[0] ?? start);
  const tiles = next ? [...place.tiles, next] : place.tiles;
  // The next tile goes after the penny, so the ground goes on under it.
  const underPenny =
    next && place.penny
      ? [strip(place.tiles.at(-1) ?? start, place.penny, wide), strip(place.penny, next, wide)]
      : [];
  return [
    [strip(first, near, narrow), strip(near, place.plate, narrow)],
    { ...place.plate, ...plate, r: 12 },
    ...underPenny,
    ...tiles.flatMap((tile, i) => {
      const { x, y, angle, crosswise } = tile;
      // Doubles stick out on both sides.
      const half = crosswise ? 0 : ((TALL - 1) * size) / 2;
      const [across, down] = angle % 180 ? [half, 0] : [0, half];
      const under = strip({ x: x - across, y: y - down }, { x: x + across, y: y + down }, wide);
      // A line can turn right after a double, at one end of it.
      const after = tiles[i + 1];
      const turns = crosswise && after && after.angle % 180 === angle % 180;
      return turns ? [under, strip(tile, after, wide)] : [under];
    }),
  ];
}

/** How to draw a box. Drawn together, boxes that overlap have one outline around all of them. */
function outline({ x, y, width, height, r }: Box): string {
  const corner = (x: number, y: number) => `a${r} ${r} 0 0 1 ${x * r} ${y * r}`;
  const [across, down] = [width - 2 * r, height - 2 * r];
  return (
    `M${x - width / 2 + r} ${y - height / 2}h${across}${corner(1, 1)}v${down}${corner(-1, 1)}` +
    `h${-across}${corner(-1, -1)}v${-down}${corner(1, -1)}Z`
  );
}

/** Every tile on a line, over the table. It closes with a tap anywhere. */
function WholeLine({ seat, onClose, ...props }: LinesProps & { seat: number; onClose: () => void }) {
  const { view, layout } = props;
  const { player, name, className, isLast } = lineAt(props, seat);
  const size = layout.small ? 32 : 44;
  return (
    <dialog
      className={`whole ${className}`}
      aria-label={name}
      ref={(dialog) => {
        if (!dialog?.open) dialog?.showModal();
      }}
      onClick={onClose}
      onClose={onClose}
    >
      <div>
        <Who player={player} seat={seat} face={44} words personality />
        <button type="button" className="icon-button" aria-label="Close">
          <CloseIcon />
        </button>
      </div>
      <div className="tiles open">
        <Start view={view} picked={null} size={size} onPlay={onClose} />
        <Tiles tiles={player.line} size={size} isLast={isLast} />
        {player.penny && <Penny size={size - 2} />}
      </div>
    </dialog>
  );
}
