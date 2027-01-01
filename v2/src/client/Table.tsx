import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Tile } from "../game/game";
import type { View } from "../game/view";
import { prefersStill, savedLayout, useWindowSize } from "./browser";
import type { Send } from "./connection";
import { BackIcon, CloseIcon, Domino, TALL, tileName } from "./Domino";
import { useDrag } from "./drag";
import { useHand, useSliding } from "./hand";
import { Lines } from "./Lines";
import { layoutFor, pinwheelRoom } from "./layout";
import { Menu, type MenuItem } from "./Menu";
import { BIG_PLATE, PinwheelTable, SMALL_PLATE } from "./PinwheelTable";
import { type Size, tileSize } from "./pinwheel";
import { TopScene } from "./Scenery";
import { lastPlayed, sayingsOf } from "./sayings";
import { playEffect } from "./sound";
import { Tray, useTheme } from "./theme";
import { useStrip } from "./tips";

interface TableProps {
  view: View;
  /** This game's code. */
  code: string;
  send: Send;
  online: boolean;
  /** The tile you've picked by tapping it. */
  tapped: Tile | null;
  onTap: (tile: Tile | null) => void;
  /** The tiles you just drew. */
  drawn: Tile[];
  menu: MenuItem[];
  /** Nothing if they're closed. The smiley opens them. */
  reactions: ReactNode;
  smiley: ReactNode;
  onSeeScores: () => void;
}

const same = (a: Tile, b: Tile) => a[0] === b[0] && a[1] === b[1];

export function Table(props: TableProps) {
  const { view, code, send, online, menu, reactions, smiley, onSeeScores } = props;
  const { tapped, onTap, drawn } = props;
  const { width, height } = useWindowSize();
  const [tip, closeTip] = useStrip(view);
  const lines = useRef<HTMLElement>(null);
  /** How much height there is for the lines. It doesn't depend on how big they are. */
  const [area, setArea] = useState(0);
  useLayoutEffect(() => setArea(lines.current!.clientHeight));
  const count = view.players.length;
  const layout = layoutFor(width, height, area, view.hand.length, count);
  const room = pinwheelRoom(width, height, count);
  // Until you pick a layout, big screens have the pinwheel, unless its tiles would be tiny.
  const [chosen, setChosen] = useState(savedLayout.get);
  // If the tiles would be tiny, smaller names leave room for bigger ones.
  const sizeWith = (plate: Size) => tileSize({ ...room, plate, players: count });
  const plate = layout.phone || sizeWith(BIG_PLATE) < 18 ? SMALL_PLATE : BIG_PLATE;
  const tile = sizeWith(plate);
  const isPinwheel =
    tile > 0 && (chosen ? chosen === "pinwheel" : width >= 600 && height >= 600 && tile >= 18);
  const switchLayout = () => {
    const other = isPinwheel ? "lines" : "pinwheel";
    savedLayout.set(other);
    setChosen(other);
    setOpen(null);
  };
  const { hand, preview, move } = useHand(view, code);
  const handElement = useRef<HTMLDivElement>(null);
  const { dragging, ghost, onPointerDown } = useDrag({
    lines,
    hand: handElement,
    onStart: () => {
      onTap(null);
      playEffect("pickUp");
    },
    onPlay: (tile, line) => send({ type: "play", tile, line }),
    onMove: move,
  });
  // While you drag a tile over your hand, the others make room for it.
  const shown = dragging && dragging.to !== null ? preview(dragging.tile, dragging.to) : hand;
  useSliding(handElement);
  // Dragging a tile shows where it fits, just as tapping it does.
  const held = dragging?.tile ?? tapped;
  const pick = view.hand.find(({ tile, lines }) => held && same(tile, held) && lines.length > 0);
  const picked = pick?.tile ?? null;
  // So that a tile you take back isn't still picked.
  useEffect(() => {
    if (!picked) onTap(null);
  }, [view]);
  const sayings = sayingsOf(view);
  const last = lastPlayed(view.events);
  /** The line whose hidden tiles are showing. */
  const [open, setOpen] = useState<number | null>(null);
  useLanding(view, lines);

  const myTurn = view.turn === view.seat;
  const title = titleFor(view);
  // On the smallest phones, the lines can take more room than there is. Yours is the last.
  useLayoutEffect(() => {
    lines.current!.scrollTop = lines.current!.scrollHeight;
  }, [myTurn, area]);
  const linesProps = {
    ...{ view, layout, sayings, last, picked, open, send },
    fits: pick?.lines ?? [],
    under: dragging?.line ?? null,
    onOpen: setOpen,
  };

  const layouts: MenuItem[] =
    tile > 0 ? [[isPinwheel ? "Lines" : "Pinwheel", switchLayout]] : [];

  const { small, dense, low } = layout;
  const names = isPinwheel ? "" : dense ? "dense" : low ? "low" : small ? "above" : "";
  return (
    <div className={`table ${small ? "small" : ""} ${names}`}>
      <header>
        <TopScene theme={useTheme()} />
        <span className="round">
          Round {view.round} of {view.rounds}
        </span>
        <span>
          {view.bones || "No"} {view.bones === 1 ? "bone" : "bones"} left
        </span>
        <Menu items={[["Scores", onSeeScores], ...layouts, ...menu]} />
      </header>
      <main ref={lines} className={online ? "" : "away"}>
        {isPinwheel ? (
          <PinwheelTable {...linesProps} room={room} height={area} plate={plate} />
        ) : (
          <Lines {...linesProps} />
        )}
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
      <Tray className={online ? "" : "away"}>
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
                  onClick={() => {
                    if (cannotPlay) playEffect("wontFit");
                    if (lines.length === 0) return;
                    onTap(isPicked ? null : tile);
                    playEffect("pickUp");
                  }}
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
      </Tray>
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

/** Whenever anyone plays a tile, it lands where it belongs. */
function useLanding(view: View, lines: RefObject<HTMLElement | null>) {
  const seen = useRef(view.events.length);
  useLayoutEffect(() => {
    const news = view.events.slice(seen.current).map(({ type }) => type);
    seen.current = view.events.length;
    const what = news.includes("played") ? ".last" : news.includes("started") ? ".start" : null;
    if (!what || prefersStill()) return;
    for (const tile of lines.current!.querySelectorAll(what)) {
      tile.animate(
        [
          { transform: "translateY(-26px) scale(1.5) rotate(-9deg)", opacity: 0 },
          { transform: "scale(0.93)", opacity: 1, offset: 0.7 },
          { transform: "none" },
        ],
        { duration: 340, easing: "ease-out" },
      );
    }
  }, [view]);
}

/**
 * The tiles you just drew, or were made to draw, until your next turn. A tile you can play is
 * picked for you instead. The view doesn't say which tiles are new, so this compares your last two
 * hands. Call it somewhere that stays open for the whole round, or it misses what you draw.
 */
export function useDrawn(view: View, pick: (tile: Tile | null) => void): Tile[] {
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
