import { type ReactNode, memo } from "react";
import { type Tile, isDouble } from "../game/game";
import type { Personality } from "../game/view";

// Every tile is drawn here, and style.css has its colors and outlines, so a theme can restyle
// them in one place. A half is 100 by 100.

const [near, mid, far] = [26, 50, 74];
const two = [[near, near], [far, far]];
const four = [...two, [near, far], [far, near]];
const six = [...four, [near, mid], [far, mid]];
const spots = [
  [],
  [[mid, mid]],
  two,
  [...two, [mid, mid]],
  four,
  [...four, [mid, mid]],
  six,
  [...six, [mid, mid]],
  [...six, [mid, near], [mid, far]],
  [...six, [mid, near], [mid, far], [mid, mid]],
];

/** The spots on one half. A tile lying on its side is an upright one turned to the left. */
function Pips({ count, x = 0, y = 0, upright }: PipsProps) {
  return (
    <g fill={`var(--pips-${count})`}>
      {spots[count].map(([across, down]) => (
        <circle
          key={`${across} ${down}`}
          cx={x + (upright ? across : down)}
          cy={y + (upright ? down : 100 - across)}
          r="10.5"
        />
      ))}
    </g>
  );
}

interface PipsProps {
  count: number;
  x?: number;
  y?: number;
  upright: boolean;
}

/**
 * What you see of a tile's side: the shape it would leave if you slid it 13 to the right and 18
 * down. The part to the right isn't in the tile's width, so the next tile in a line covers it.
 */
const sideOf = (width: number, height: number) =>
  `M17 4H${width - 17}a13 13 0 0 1 10.5 5.4l13 18a13 13 0 0 1 2.5 7.6V${height + 1}` +
  "a13 13 0 0 1-13 13H30a13 13 0 0 1-10.5-5.4l-13-18a13 13 0 0 1-2.5-7.6V17a13 13 0 0 1 13-13Z";

/** A tile without its svg element, for drawings with several tiles. */
export function DominoShape({ tile: [a, b], upright }: { tile: Tile; upright: boolean }) {
  const [width, height] = upright ? [100, 200] : [200, 100];
  return (
    <>
      <path className="side" d={sideOf(width, height)} />
      <rect className="front" x="4.5" y="4.5" width={width - 9} height={height - 9} rx="13" />
      <path className="bar" d={upright ? "M18 100H82" : "M100 18V82"} />
      <Pips count={a} upright={upright} />
      <Pips count={b} upright={upright} x={upright ? 0 : 100} y={upright ? 100 : 0} />
    </>
  );
}

/** The space a tile's drawing takes. The extra height is its side. */
export const boxOf = (upright: boolean) =>
  upright ? { width: 100, height: 218 } : { width: 200, height: 118 };

/** How tall an upright tile is, for each pixel of its short side. */
export const TALL = boxOf(true).height / 100;

interface DominoProps {
  /** The first number is on the left, or at the top if it's upright. */
  tile: Tile;
  /** The short side, in pixels. */
  size: number;
  /** On a line, only doubles stand up. */
  upright?: boolean;
  /** The starting double is a different color, and the last tile played gets a star. */
  mark?: "start" | "last";
}

/** Only drawn again when it changes, since dragging a tile updates the table often. */
export const Domino = memo(({ tile, size, upright = isDouble(tile), mark }: DominoProps) => {
  const { width, height } = boxOf(upright);
  const last = mark === "last";
  return (
    <svg
      className={mark ? `domino ${mark}` : "domino"}
      width={(width * size) / 100}
      height={(height * size) / 100}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={tileName(tile) + (last ? ", the last tile played" : "")}
    >
      <DominoShape tile={tile} upright={upright} />
      {last && <path className="star" d={star} transform={`translate(${width + 2} -2)`} />}
    </svg>
  );
});

const star =
  "M21 0L33 14 15 15 14 33 0 21-14 33-15 15-33 14-21 0-33-14-15-15-14-33 0-21 14-33 15-15 33-14Z";

/** "9-7", whichever way around it is. */
export const tileName = ([a, b]: Tile) => `${Math.max(a, b)}-${Math.min(a, b)}`;

const Icon = ({ size = 22, children }: { size?: number; children: ReactNode }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    {children}
  </svg>
);

export const MenuIcon = () => <Icon><path d="M4 7h16M4 12h16M4 17h16" /></Icon>;
export const SoundIcon = ({ silent }: { silent: boolean }) => (
  <Icon>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />
    <path d={silent ? "M16 9.5l5 5M21 9.5l-5 5" : "M15.5 9.5q2 2.5 0 5M18.5 7q4 5 0 10"} />
  </Icon>
);
export const UpIcon = () => <Icon><path d="M6 15l6-6 6 6" /></Icon>;
export const DownIcon = () => <Icon><path d="M6 9l6 6 6-6" /></Icon>;
export const PlusIcon = () => <Icon><path d="M12 5v14M5 12h14" /></Icon>;
export const CloseIcon = ({ size }: { size?: number }) => (
  <Icon size={size}><path d="M6 6l12 12M18 6L6 18" /></Icon>
);
export const BackIcon = () => (
  <Icon size={20}><path d="M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2" /></Icon>
);

export const personalityLabel: Record<Personality, string> = {
  kind: "Kind",
  sneaky: "Sneaky",
  forgetful: "Forgetful",
  difficult: "Difficult",
};

/** Marks a computer, and says what it's like if there's room. */
export const ComputerMark = ({ personality }: { personality: Personality | null }) => (
  <span className="computer-mark">
    <span role="img" aria-label="computer player">
      <Icon size={18}><path d="M4 5h16v11H4zM9 20h6M12 16v4" /></Icon>
    </span>
    {personality && personalityLabel[personality]}
  </span>
);
