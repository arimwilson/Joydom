import type { ReactNode } from "react";
import { type Tile, isDouble } from "../game/game";

// Every tile is drawn here, so a theme can restyle them in one place. A half is 100 by 100.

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
function Pips({ count, x = 0, y = 0, upright = true }: PipsProps) {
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
  upright?: boolean;
}

/** A tile without its svg element, for drawings with several tiles. */
export function DominoShape({ tile: [a, b], upright }: { tile: Tile; upright: boolean }) {
  const [width, height] = upright ? [100, 200] : [200, 100];
  return (
    <>
      <rect width={width} height={height + 9} rx="17" fill="var(--tile-side)" />
      <rect width={width} height={height} rx="17" fill="var(--tile)" />
      <path
        d={upright ? "M16 100H84" : "M100 16V84"}
        stroke="var(--tile-bar)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <Pips count={a} upright={upright} />
      <Pips count={b} upright={upright} x={upright ? 0 : 100} y={upright ? 100 : 0} />
    </>
  );
}

/** How tall a tile is, for each pixel of its short side. The extra is its side, seen from above. */
export const TALL = 2.09;

interface DominoProps {
  /** The first number is on the left, or at the top if it's upright. */
  tile: Tile;
  /** The short side, in pixels. */
  size: number;
  /** On a line, only doubles stand up. */
  upright?: boolean;
}

export function Domino({ tile, size, upright = isDouble(tile) }: DominoProps) {
  const [width, height] = upright ? [100, 209] : [200, 109];
  return (
    <svg
      className="domino"
      width={(width * size) / 100}
      height={(height * size) / 100}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={tileName(tile)}
    >
      <DominoShape tile={tile} upright={upright} />
    </svg>
  );
}

/** "9-7", whichever way around it is. */
export const tileName = ([a, b]: Tile) => `${Math.max(a, b)}-${Math.min(a, b)}`;

/** A row with the look of a tile: pips for the seat number, then whoever's in it. */
export function SeatPips({ seat }: { seat: number }) {
  return (
    <svg className="seat-pips" viewBox="0 0 100 100" aria-hidden="true">
      <Pips count={seat + 1} />
      <path d="M98 16V84" stroke="var(--tile-bar)" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

const Icon = ({ size = 22, children }: { size?: number; children: ReactNode }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    {children}
  </svg>
);

export const MenuIcon = () => <Icon><path d="M4 7h16M4 12h16M4 17h16" /></Icon>;
export const UpIcon = () => <Icon><path d="M6 15l6-6 6 6" /></Icon>;
export const DownIcon = () => <Icon><path d="M6 9l6 6 6-6" /></Icon>;
export const PlusIcon = () => <Icon><path d="M12 5v14M5 12h14" /></Icon>;
export const CloseIcon = ({ size }: { size?: number }) => (
  <Icon size={size}><path d="M6 6l12 12M18 6L6 18" /></Icon>
);
export const BackIcon = () => (
  <Icon size={20}><path d="M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2" /></Icon>
);
export const ComputerMark = () => (
  <span className="computer-mark" role="img" aria-label="computer player">
    <Icon size={18}><path d="M4 5h16v11H4zM9 20h6M12 16v4" /></Icon>
  </span>
);
