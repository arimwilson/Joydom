// The pieces that both layouts draw the lines with.

import type { MouseEvent, ReactNode } from "react";
import { type Tile, turnedToFit } from "../game/game";
import type { PlayerView, View } from "../game/view";
import type { Send } from "./connection";
import { ComputerMark, Domino, TALL, tileName } from "./Domino";
import type { Layout } from "./layout";
import { Face } from "./Reactions";

export interface LinesProps {
  view: View;
  layout: Layout;
  /** What each player is saying. */
  sayings: (string | null)[];
  /** The line that has the last tile played. */
  last: number | null;
  /** The tile you're about to play, and the lines it fits. */
  picked: Tile | null;
  fits: number[];
  /** The line that a tile is being dragged over. */
  under: number | null;
  /** The line whose hidden tiles are showing. */
  open: number | null;
  onOpen: (seat: number | null) => void;
  send: Send;
}

/** What's happening on one player's line. */
export function lineAt({ view, sayings, last, picked, fits, under, send }: LinesProps, seat: number) {
  const { players, startingDouble } = view;
  const player = players[seat];
  const mine = seat === view.seat;
  const name = mine ? "Your line" : `${player.name}’s line`;
  const canPlay = picked !== null && fits.includes(seat);
  // Before the round starts, the only tile you can pick is the starting double, which goes on
  // every line at once.
  const next =
    canPlay && startingDouble !== null
      ? turnedToFit(picked, player.line.at(-1)?.[1] ?? startingDouble)
      : null;
  const play = () => picked && send({ type: "play", tile: picked, line: seat });
  // Everyone else's colors take turns.
  const color = ((seat - view.seat - 1 + players.length) % players.length) % 3;
  const classes = [
    mine ? "mine" : `color-${color + 1}`,
    view.turn === seat && "turn",
    picked && (canPlay ? "fits" : "dim"),
    under === seat && "under",
  ];
  return {
    seat,
    player,
    name,
    className: classes.filter(Boolean).join(" "),
    /** The tile you picked, turned the way it would lie at the end of this line. */
    next,
    nextLabel: next ? `Play ${tileName(next)} on ${mine ? "your line" : name}` : undefined,
    play,
    /** A tap anywhere on the line plays the tile you picked, unless it's on another button. */
    onClick: (event: MouseEvent) => {
      if (canPlay && !(event.target as Element).closest("button")) play();
    },
    isLast: last === seat && !picked,
    // These would be in the way of the tile you picked.
    saying: next ? null : sayings[seat],
    canCallOut: player.canCallOut && !next,
  };
}

interface WhoProps {
  player: PlayerView;
  seat: number;
  /** How big their avatar is. */
  face: number;
  /** For the smallest spaces: everything else goes below their name. */
  compact?: boolean;
  /** Whether there's room for the word "tiles", and to say what a computer is like. */
  words?: boolean;
  personality?: boolean;
}

/** A player's avatar and name, how many tiles they have left, and whether a computer is playing. */
export const Who = ({ player, seat, face, compact, words, personality }: WhoProps) => (
  <div className={compact ? "who compact" : "who"}>
    <Face avatar={player.avatar} size={face} seat={seat} />
    <strong>
      <span>{player.name}</span>
    </strong>
    {player.computer && <ComputerMark personality={personality ? player.personality : null} />}
    {player.offline && <span className="offline">offline</span>}
    <span
      className="tiles-left"
      role="img"
      aria-label={`${player.tiles} ${player.tiles === 1 ? "tile" : "tiles"} left`}
    >
      <b>
        {player.tiles}
        {!words ? <i /> : player.tiles === 1 ? " tile" : " tiles"}
      </b>
    </span>
  </div>
);

interface StartProps {
  view: View;
  picked: Tile | null;
  size: number;
  upright?: boolean;
  onPlay: () => void;
}

/** The starting double, or the empty place where it goes. */
export function Start({ view, picked, size, upright = true, onPlay }: StartProps) {
  const { startingDouble } = view;
  if (startingDouble !== null) {
    return (
      <Domino tile={[startingDouble, startingDouble]} size={size} upright={upright} mark="start" />
    );
  }
  if (picked) {
    return (
      <Spot label="Start the round here" onPlay={onPlay}>
        <Domino tile={picked} size={size} upright={upright} />
      </Spot>
    );
  }
  const [width, height] = upright ? [size, size * TALL] : [size * TALL, size];
  return (
    <span
      className="empty-start"
      role="img"
      aria-label="Waiting for the starting double"
      style={{ width, height }}
    />
  );
}

interface SpotProps {
  label?: string;
  onPlay: () => void;
  children: ReactNode;
}

/** Somewhere the tile you picked can go. */
export const Spot = ({ label, onPlay, children }: SpotProps) => (
  <button type="button" className="spot" aria-label={label} onClick={onPlay}>
    <span>{children}</span>
  </button>
);

interface LineButtonProps {
  player: PlayerView;
  seat: number;
  send: Send;
}

export const CallOut = ({ player, seat, send }: LineButtonProps) => (
  <button
    type="button"
    className="plain"
    aria-label={`Call out ${player.name} for not saying Walking`}
    onClick={() => send({ type: "callOut", seat })}
  >
    Call out
  </button>
);

/** Lets the computer play for someone who's offline. */
export const Cover = ({ seat, send }: LineButtonProps) => (
  <button type="button" className="go" onClick={() => send({ type: "letComputerPlay", seat })}>
    Let the
    <br />
    computer play
  </button>
);

/** Some or all of a line's tiles, side by side. */
export const Tiles = ({ tiles, size, isLast }: { tiles: Tile[]; size: number; isLast: boolean }) =>
  tiles.map((tile, i) => (
    <Domino
      key={tileName(tile)}
      tile={tile}
      size={size}
      mark={isLast && i === tiles.length - 1 ? "last" : undefined}
    />
  ));

export const Penny = ({ size }: { size: number }) => (
  <svg
    className="penny"
    width={size}
    height={size}
    viewBox="0 0 40 40"
    role="img"
    aria-label="Penny: anyone can play here"
  >
    <circle cx="20" cy="22" r="16.5" fill="#8c3d10" stroke="var(--ink)" strokeWidth="3" />
    <circle cx="20" cy="18" r="16.5" fill="#f08a4b" stroke="var(--ink)" strokeWidth="3" />
    <text x="20" y="24.5" textAnchor="middle" fontSize="18" fontWeight="700" fill="var(--ink)">
      1¢
    </text>
  </svg>
);
