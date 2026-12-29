import { type ReactNode, useEffect, useRef, useState } from "react";
import { type Tile, isDouble, turnedToFit } from "../game/game";
import type { View } from "../game/view";
import { useWindowSize } from "./browser";
import type { Send } from "./connection";
import { BackIcon, ComputerMark, Domino, TALL, tileName } from "./Domino";
import { type Layout, fitLine, layoutFor } from "./layout";
import { NOTICE, lastPlayed, useSayings } from "./sayings";

interface TableProps {
  view: View;
  send: Send;
  online: boolean;
  menu: ReactNode;
  onSeeScores: () => void;
}

const same = (a: Tile, b: Tile) => a[0] === b[0] && a[1] === b[1];

/** It keeps nothing from one round to the next, so give it a new key every round. */
export function Table({ view, send, online, menu, onSeeScores }: TableProps) {
  const { width, height } = useWindowSize();
  const layout = layoutFor(width, height, view.hand.length, view.players.length);
  const [tapped, setTapped] = useState<Tile | null>(null);
  const pick = view.hand.find(({ tile, lines }) => tapped && same(tile, tapped) && lines.length > 0);
  const picked = pick?.tile ?? null;
  // So that a tile you take back isn't still picked.
  useEffect(() => {
    if (!picked) setTapped(null);
  }, [view]);
  const drawn = useDrawn(view, setTapped);
  const sayings = useSayings(view);
  const last = lastPlayed(view.events);
  /** The line whose hidden tiles are showing. */
  const [open, setOpen] = useState<number | null>(null);

  const myTurn = view.turn === view.seat;
  const title = titleFor(view);
  // Your line is at the bottom, and the others are above it in turn order.
  const order = view.players.map((_, i) => (view.seat + 1 + i) % view.players.length);

  return (
    <div className={`table ${layout.small ? "small" : ""} ${layout.dense ? "dense" : ""}`}>
      <header>
        <span className="round">
          Round {view.round} of {view.rounds}
        </span>
        <span className="quiet">
          {view.bones || "No"} {view.bones === 1 ? "bone" : "bones"} left
        </span>
        {menu}
      </header>
      <main className={online ? "" : "away"}>
        {order.map((seat) => (
          <Line
            key={seat}
            view={view}
            seat={seat}
            layout={layout}
            saying={sayings[seat]}
            isLast={last === seat && !picked}
            picked={picked}
            fits={pick?.lines.includes(seat) ?? false}
            open={open === seat}
            onOpen={() => setOpen(open === seat ? null : seat)}
            send={send}
          />
        ))}
      </main>
      <footer className={`${myTurn ? "my-turn" : ""} ${online ? "" : "away"}`}>
        <h1 aria-live="polite" className={/\S{10}/.test(title) ? "long" : ""}>
          {title}
        </h1>
        <div className="hand">
          {view.hand.map(({ tile, lines }) => {
            const isPicked = tile === picked;
            const isDrawn = drawn.some((other) => same(tile, other));
            const cannotPlay = myTurn && lines.length === 0;
            const note = isDrawn ? ", the tile you drew" : cannotPlay ? ", doesn’t fit" : "";
            return (
              <button
                key={tileName(tile)}
                type="button"
                className={`${isPicked || isDrawn ? "raised" : ""} ${cannotPlay ? "gray" : ""}`}
                aria-pressed={isPicked}
                aria-label={tileName(tile) + note}
                onClick={() => lines.length > 0 && setTapped(isPicked ? null : tile)}
              >
                <Domino tile={tile} size={layout.handTile} upright />
              </button>
            );
          })}
        </div>
        <div className="actions">
          {view.canSayWalking && (
            <button type="button" className="outlined" onClick={() => send({ type: "sayWalking" })}>
              Walking
            </button>
          )}
          {view.canTakeBack && (
            <button type="button" className="outlined" onClick={() => send({ type: "takeBack" })}>
              <BackIcon />
              Take back
            </button>
          )}
          {view.canDraw && (
            <button type="button" className="gold" onClick={() => send({ type: "draw" })}>
              Draw
            </button>
          )}
          {view.canPass && (
            <button type="button" className="gold" onClick={() => send({ type: "pass" })}>
              Pass
            </button>
          )}
          {view.result && (
            <button type="button" className="gold" onClick={onSeeScores}>
              See scores
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

function titleFor({ players, turn, seat }: View): string {
  if (turn === seat) return "Your turn";
  if (turn !== null) return `Waiting for ${players[turn].name}`;
  const wentOut = players.findIndex(({ tiles }) => tiles === 0);
  if (wentOut < 0) return "Nobody can play";
  return `${wentOut === seat ? "You" : players[wentOut].name} went out`;
}

/**
 * The tiles you just drew, or were made to draw, for 5 seconds. A tile you can play is picked
 * for you instead. The view doesn't say which tiles are new, so this compares your last two hands.
 */
function useDrawn(view: View, pick: (tile: Tile | null) => void): Tile[] {
  const before = useRef(view);
  const [drawn, setDrawn] = useState<Tile[]>([]);

  useEffect(() => {
    const { hand, events } = before.current;
    before.current = view;
    const iDrew = view.events
      .slice(events.length)
      .some(
        (event) =>
          event.seat === view.seat &&
          (event.type === "drew" || (event.type === "calledOut" && event.right)),
      );
    if (!iDrew) return;
    const added = view.hand.filter(({ tile }) => !hand.some((other) => same(tile, other.tile)));
    const playable = added.find(({ lines }) => lines.length > 0);
    if (playable) pick(playable.tile);
    else setDrawn(added.map(({ tile }) => tile));
  }, [view]);

  useEffect(() => {
    if (drawn.length === 0) return;
    const timer = setTimeout(() => setDrawn([]), NOTICE);
    return () => clearTimeout(timer);
  }, [drawn]);
  return drawn;
}

interface LineProps {
  view: View;
  seat: number;
  layout: Layout;
  saying: string | null;
  /** Whether the last tile played is on this line. */
  isLast: boolean;
  /** The tile you're about to play, on any line. */
  picked: Tile | null;
  fits: boolean;
  open: boolean;
  onOpen: () => void;
  send: Send;
}

function Line(props: LineProps) {
  const { view, seat, layout, picked, fits, open, onOpen, send } = props;
  const player = view.players[seat];
  const { startingDouble } = view;
  const { lineTile } = layout;

  // Before the round starts, the only tile you can pick is the starting double, which goes on
  // every line at once.
  const starting = startingDouble === null;
  const ghost =
    fits && picked && !starting
      ? turnedToFit(picked, player.line.at(-1)?.[1] ?? startingDouble)
      : null;
  const play = () => picked && send({ type: "play", tile: picked, line: seat });
  const saying = ghost ? null : props.saying;
  const canCallOut = player.canCallOut && !ghost;

  // The most that can come after the tiles. These widths match style.css.
  const said = [saying ? 112 : 0, canCallOut ? 100 : 0, player.canCover ? 124 : 0];
  const extra =
    (ghost ? (isDouble(ghost) ? 1 : 2) * lineTile + 14 : 0) +
    (player.penny ? lineTile + 8 : 0) +
    (layout.dense ? Math.max(...said) : said[0] + said[1] + said[2]);
  const { size, hidden } = fitLine(player.line, layout.room, lineTile, extra, open);
  const shown = player.line.slice(hidden);
  const height = lineTile * TALL;
  const tapHeight = Math.max(44, height);

  return (
    <section
      className={`line ${picked && !fits ? "dim" : ""}`}
      aria-label={seat === view.seat ? "Your line" : `${player.name}’s line`}
    >
      <div className="who">
        <strong>
          <span className={view.turn === seat ? "turn" : ""}>{player.name}</span>
        </strong>
        {player.computer && <ComputerMark />}
        {player.offline && <span className="offline quiet">offline</span>}
        <span
          className="tiles-left"
          role="img"
          aria-label={`${player.tiles} ${player.tiles === 1 ? "tile" : "tiles"} left`}
        >
          {Array.from({ length: Math.min(player.tiles, layout.dense ? 1 : 12) }, (_, i) => (
            <i key={i} />
          ))}
          <b>{player.tiles}</b>
        </span>
      </div>
      <div
        className={open ? "tiles open" : "tiles"}
        style={open ? { minHeight: height } : { height }}
      >
        {!starting ? (
          <Domino tile={[startingDouble, startingDouble]} size={size} />
        ) : picked ? (
          <Spot label="Start the round here" height={tapHeight} onPlay={play}>
            <Domino tile={picked} size={size} />
          </Spot>
        ) : (
          <span
            className="empty-start"
            role="img"
            aria-label="Waiting for the starting double"
            style={{ width: size, height: size * TALL }}
          />
        )}
        {(hidden > 0 || open) && (
          <button
            type="button"
            className="more quiet"
            aria-label={open ? "Show fewer tiles" : `Show ${hidden} more tiles`}
            onClick={onOpen}
          >
            {open ? "Less" : `+${hidden}`}
          </button>
        )}
        {shown.map((tile, i) => (
          <span
            key={tileName(tile)}
            className={props.isLast && i === shown.length - 1 ? "laid last" : "laid"}
          >
            <Domino tile={tile} size={size} />
          </span>
        ))}
        {ghost && (
          <Spot
            label={`Play ${tileName(ghost)} on ${seat === view.seat ? "your" : `${player.name}’s`} line`}
            height={tapHeight}
            onPlay={play}
          >
            <Domino tile={ghost} size={lineTile} />
          </Spot>
        )}
        {player.penny && <Penny size={lineTile - 2} />}
        <div className="said">
          {canCallOut && (
            <button
              type="button"
              className="outlined"
              aria-label={`Call out ${player.name} for not saying Walking`}
              onClick={() => send({ type: "callOut", seat })}
            >
              Call out
            </button>
          )}
          {player.canCover && (
            <button
              type="button"
              className="gold"
              onClick={() => send({ type: "letComputerPlay", seat })}
            >
              Let the
              <br />
              computer play
            </button>
          )}
          {saying && <span className="saying">{saying}</span>}
        </div>
      </div>
    </section>
  );
}

/** Somewhere the tile you picked can go. */
function Spot(props: { label: string; height: number; onPlay: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      className="spot"
      aria-label={props.label}
      style={{ minHeight: props.height }}
      onClick={props.onPlay}
    >
      <span>{props.children}</span>
    </button>
  );
}

const Penny = ({ size }: { size: number }) => (
  <svg
    className="penny"
    width={size}
    height={size}
    viewBox="0 0 40 40"
    role="img"
    aria-label="Penny: anyone can play here"
  >
    <circle cx="20" cy="21.5" r="18.5" fill="#7a3b17" />
    <circle cx="20" cy="19" r="18.5" fill="#d98249" />
    <circle cx="20" cy="19" r="14.5" fill="none" stroke="#a85a2a" strokeWidth="1.6" />
    <text x="20" y="25.5" textAnchor="middle" fontSize="18" fontWeight="700" fill="#3a1a08">
      1¢
    </text>
  </svg>
);
