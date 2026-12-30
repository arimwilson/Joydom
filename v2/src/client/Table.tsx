import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type Tile, isDouble, turnedToFit } from "../game/game";
import type { View } from "../game/view";
import { useWindowSize } from "./browser";
import type { Send } from "./connection";
import { BackIcon, CloseIcon, ComputerMark, Domino, TALL, tileName } from "./Domino";
import { useDrag } from "./drag";
import { useHand, useSliding } from "./hand";
import { type Layout, fitLine, layoutFor } from "./layout";
import { Face } from "./Reactions";
import { lastPlayed, sayingsOf } from "./sayings";
import { useStrip } from "./tips";

interface TableProps {
  view: View;
  /** This game's code. */
  code: string;
  send: Send;
  online: boolean;
  menu: ReactNode;
  /** Nothing if they're closed. The smiley opens them. */
  reactions: ReactNode;
  smiley: ReactNode;
  onSeeScores: () => void;
}

const same = (a: Tile, b: Tile) => a[0] === b[0] && a[1] === b[1];

export function Table(props: TableProps) {
  const { view, code, send, online, menu, reactions, smiley, onSeeScores } = props;
  const { width, height } = useWindowSize();
  const [tip, closeTip] = useStrip(view);
  const lines = useRef<HTMLElement>(null);
  /** How much height there is for the lines. It doesn't depend on how big they are. */
  const [area, setArea] = useState(0);
  useLayoutEffect(() => setArea(lines.current!.clientHeight));
  const layout = layoutFor(width, height, area, view.hand.length, view.players.length);
  const { hand, preview, move } = useHand(view, code);
  const handElement = useRef<HTMLDivElement>(null);
  const { dragging, ghost, onPointerDown } = useDrag({
    lines,
    hand: handElement,
    onStart: () => setTapped(null),
    onPlay: (tile, line) => send({ type: "play", tile, line }),
    onMove: move,
  });
  // While you drag a tile over your hand, the others make room for it.
  const shown = dragging && dragging.to !== null ? preview(dragging.tile, dragging.to) : hand;
  useSliding(handElement);
  // Dragging a tile shows where it fits, just as tapping it does.
  const [tapped, setTapped] = useState<Tile | null>(null);
  const chosen = dragging?.tile ?? tapped;
  const pick = view.hand.find(({ tile, lines }) => chosen && same(tile, chosen) && lines.length > 0);
  const picked = pick?.tile ?? null;
  // So that a tile you take back isn't still picked.
  useEffect(() => {
    if (!picked) setTapped(null);
  }, [view]);
  const drawn = useDrawn(view, setTapped);
  const sayings = sayingsOf(view);
  const last = lastPlayed(view.events);
  /** The line whose hidden tiles are showing. */
  const [open, setOpen] = useState<number | null>(null);

  const myTurn = view.turn === view.seat;
  const title = titleFor(view);
  // On the smallest phones, the lines can take more room than there is. Yours is the last.
  useLayoutEffect(() => {
    lines.current!.scrollTop = lines.current!.scrollHeight;
  }, [myTurn, area]);
  const names = layout.dense ? "dense" : layout.low ? "low" : layout.small ? "above" : "";
  // Your line is at the bottom, and the others are above it in turn order.
  const order = view.players.map((_, i) => (view.seat + 1 + i) % view.players.length);

  return (
    <div className={`table ${layout.small ? "small" : ""} ${names}`}>
      <header>
        <span className="round">
          Round {view.round} of {view.rounds}
        </span>
        <span>
          {view.bones || "No"} {view.bones === 1 ? "bone" : "bones"} left
        </span>
        {menu}
      </header>
      <main ref={lines} className={online ? "" : "away"}>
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
            under={dragging?.line === seat}
            open={open === seat}
            onOpen={() => setOpen(open === seat ? null : seat)}
            send={send}
          />
        ))}
      </main>
      {tip && (
        <div className="tip" role="status">
          <p>
            {tip.rule && <strong>Joyce’s rule: </strong>}
            {tip.text}
          </p>
          <button type="button" className="icon-button" aria-label="Close this tip" onClick={closeTip}>
            <CloseIcon />
          </button>
        </div>
      )}
      <div className={online ? "tray" : "tray away"}>
        {reactions}
        <footer className={`${myTurn ? "my-turn" : ""} ${view.canSayWalking ? "one-left" : ""}`}>
          <h1 aria-live="polite" className={/\S{10}/.test(title) ? "long" : ""}>
            {title}
          </h1>
          {/* Once you've gone out it's empty, but nothing around it moves. */}
          <div className="hand" ref={handElement} style={{ minHeight: layout.handTile * TALL }}>
            {hand.map((each) => {
              const { tile, lines } = each;
              const isHeld = dragging !== null && same(tile, dragging.tile);
              const isPicked = tile === picked;
              const isDrawn = drawn.some((other) => same(tile, other));
              const cannotPlay = myTurn && lines.length === 0;
              const note = isDrawn ? ", the tile you drew" : cannotPlay ? ", doesn’t fit" : "";
              return (
                <button
                  key={tileName(tile)}
                  type="button"
                  className={`${isHeld ? "held" : isPicked || isDrawn ? "raised" : ""} ${cannotPlay ? "gray" : ""}`}
                  // The one you're touching has to stay where it is on the page, or the drag ends.
                  style={{ order: shown.indexOf(each) }}
                  aria-pressed={isPicked}
                  aria-label={tileName(tile) + note}
                  onPointerDown={(event) => onPointerDown(event, tile)}
                  onClick={() => lines.length > 0 && setTapped(isPicked ? null : tile)}
                >
                  <Domino tile={tile} size={layout.handTile} upright />
                </button>
              );
            })}
          </div>
          <div className="actions">
            {view.canSayWalking && (
              <button
                type="button"
                className="plain walking"
                onClick={() => send({ type: "sayWalking" })}
              >
                Walking
              </button>
            )}
            {view.canTakeBack && (
              <button type="button" className="plain" onClick={() => send({ type: "takeBack" })}>
                <BackIcon />
                Take back
              </button>
            )}
            {view.canDraw && (
              <button type="button" className="go" onClick={() => send({ type: "draw" })}>
                Draw
              </button>
            )}
            {view.canPass && (
              <button type="button" className="go" onClick={() => send({ type: "pass" })}>
                Pass
              </button>
            )}
            {view.result && (
              <button type="button" className="go" onClick={onSeeScores}>
                See scores
              </button>
            )}
          </div>
          {smiley}
        </footer>
      </div>
      {dragging && (
        <div className="ghost" ref={ghost} aria-hidden="true">
          <Domino tile={dragging.tile} size={layout.handTile} upright />
        </div>
      )}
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
 * The tiles you just drew, or were made to draw, until your next turn. A tile you can play is
 * picked for you instead. The view doesn't say which tiles are new, so this compares your last two
 * hands.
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
    if (view.turn === view.seat) setDrawn([]);
    if (!iDrew) return;
    const added = view.hand.filter(({ tile }) => !hand.some((other) => same(tile, other.tile)));
    const playable = added.find(({ lines }) => lines.length > 0);
    if (playable) pick(playable.tile);
    else setDrawn(added.map(({ tile }) => tile));
  }, [view]);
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
  /** Whether a tile is being dragged over it. */
  under: boolean;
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
  const said = [saying ? 112 : 0, canCallOut ? 100 : 0, player.canCover ? 132 : 0];
  const extra =
    (ghost ? Math.max(47, (isDouble(ghost) ? 1 : 2) * lineTile + 14) : 0) +
    (player.penny ? lineTile + 8 : 0) +
    (layout.dense ? Math.max(...said) : said[0] + said[1] + said[2]);
  // Whether a computer's personality fits. On a phone, what they say goes in the same place.
  const above = layout.small && !layout.dense && !layout.low;
  const roomy = above ? Math.max(...said) === 0 : lineTile >= 30;
  const { size, hidden } = fitLine(player.line, layout.room, lineTile, extra, open);
  const shown = player.line.slice(hidden);
  const height = lineTile * TALL;
  const face = layout.dense ? 22 : layout.low ? 34 : layout.small ? 30 : 50;
  const tapHeight = Math.max(44, height);

  return (
    <section
      className={`line ${view.turn === seat ? "turn" : ""} ${picked ? (fits ? "fits" : "dim") : ""} ${props.under ? "under" : ""}`}
      data-line={seat}
      aria-label={seat === view.seat ? "Your line" : `${player.name}’s line`}
      // A tap anywhere on it plays the tile you picked, unless it's on another button.
      onClick={(event) => {
        if (fits && !(event.target as Element).closest("button")) play();
      }}
    >
      <div className="who">
        <Face avatar={player.avatar} size={Math.min(face, height)} seat={seat} />
        <strong>
          <span>{player.name}</span>
        </strong>
        {player.computer && <ComputerMark personality={roomy ? player.personality : null} />}
        {player.offline && <span className="offline">offline</span>}
        <span
          className="tiles-left"
          role="img"
          aria-label={`${player.tiles} ${player.tiles === 1 ? "tile" : "tiles"} left`}
        >
          <b>
            {player.tiles}
            {layout.dense ? <i /> : player.tiles === 1 ? " tile" : " tiles"}
          </b>
        </span>
      </div>
      <div
        className={open ? "tiles open" : "tiles"}
        style={open ? { minHeight: height } : { height }}
      >
        {!starting ? (
          <Domino tile={[startingDouble, startingDouble]} size={size} mark="start" />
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
            className="more"
            aria-label={open ? "Show fewer tiles" : `Show ${hidden} more tiles`}
            onClick={onOpen}
          >
            {open ? "Less" : `+${hidden}`}
          </button>
        )}
        {shown.map((tile, i) => (
          <Domino
            key={tileName(tile)}
            tile={tile}
            size={size}
            mark={props.isLast && i === shown.length - 1 ? "last" : undefined}
          />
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
              className="plain"
              aria-label={`Call out ${player.name} for not saying Walking`}
              onClick={() => send({ type: "callOut", seat })}
            >
              Call out
            </button>
          )}
          {player.canCover && (
            <button
              type="button"
              className="go"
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
    <circle cx="20" cy="22" r="16.5" fill="#8c3d10" stroke="var(--ink)" strokeWidth="3" />
    <circle cx="20" cy="18" r="16.5" fill="#f08a4b" stroke="var(--ink)" strokeWidth="3" />
    <text x="20" y="24.5" textAnchor="middle" fontSize="18" fontWeight="700" fill="var(--ink)">
      1¢
    </text>
  </svg>
);
