// Dragging a tile from your hand, by touch, mouse, or pen (docs/design/hand.md §3).

import {
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import type { Tile } from "../game/game";
import type { View } from "../game/view";

/** How far a touch can wander, in pixels, and still be a tap. A mouse is steadier. */
const SLOP = { touch: 8, mouse: 4 };
/** How near a line a tile has to be, in pixels, to land on it. */
const NEAR = 40;
/** How near an edge a tile has to be, in pixels, to scroll what's past it, and how fast. */
const EDGE = 44;
const SPEED = 9;

export interface Dragging {
  tile: Tile;
  /** The line it's over. */
  line: number | null;
  /** If it's over your hand, how many of your other tiles are on its left. */
  to: number | null;
  /** It's been dropped on a line, and the server hasn't answered yet. */
  dropped: boolean;
}

interface Options {
  view: View;
  /** The element with your tiles in it, each of them a button. */
  hand: RefObject<HTMLElement | null>;
  /** The tile that follows your finger. */
  ghost: RefObject<HTMLElement | null>;
  /** A drag is starting, so whatever was tapped before doesn't count anymore. */
  onStart: () => void;
  onPlay: (tile: Tile, line: number) => void;
  onMove: (tile: Tile, to: number) => void;
}

/** What's being dragged, if anything, and what each tile's button does when it's touched. */
export function useDrag(options: Options) {
  const { view, hand, ghost } = options;
  // The table can change in the middle of a drag.
  const latest = useRef(options);
  latest.current = options;
  const [dragging, setDragging] = useState<Dragging | null>(null);
  /** Forgets a touch that's still going on. */
  const letGo = useRef(() => {});
  useEffect(() => () => letGo.current(), []);

  // The answer to a dropped tile is a new view. If the tile was refused, it's still in your hand.
  useEffect(() => {
    if (dragging?.dropped) end();
  }, [view]);
  // If we're offline, there won't be an answer.
  useEffect(() => {
    if (!dragging?.dropped) return;
    const timer = setTimeout(end, 1_000);
    return () => clearTimeout(timer);
  }, [dragging?.dropped]);

  const end = () => setDragging(null);

  function onPointerDown(event: ReactPointerEvent<HTMLElement>, tile: Tile) {
    // Only one finger drags at a time. On a Mac, a click with Control opens a menu.
    if (!event.isPrimary || event.button !== 0 || event.ctrlKey || dragging) return;
    letGo.current();
    const button = event.currentTarget;
    const { pointerId, clientX, clientY } = event;
    const touch = event.pointerType !== "mouse";
    const home = button.getBoundingClientRect();
    let [x, y] = [clientX, clientY];
    let now: Dragging | null = null;
    let frame = 0;

    /** Where the middle of the tile would be if it stayed under your finger. */
    const middle = () => ({
      x: home.left + home.width / 2 + x - clientX,
      y: home.top + home.height / 2 + y - clientY,
    });
    /** Where it is. With a finger, it floats higher so that you can see it. */
    const floating = () => {
      const { x, y } = middle();
      return { x, y: touch ? y - home.height / 2 : y };
    };

    function update() {
      const to = placeInHand(hand.current!, button, middle());
      const line = to === null ? lineNear(floating()) : null;
      if (now && now.to === to && now.line === line) return;
      now = { tile, to, line, dropped: false };
      setDragging(now);
    }

    /** Runs on every frame of a drag, because the lines can move even when your finger is still. */
    function step() {
      const at = floating();
      scrollNear(at);
      update();
      ghost.current?.style.setProperty("translate", `${at.x}px ${at.y}px`);
      frame = requestAnimationFrame(step);
    }

    function move(event: PointerEvent) {
      if (event.pointerId !== pointerId) return;
      // The button came up somewhere this page couldn't see.
      if (!touch && event.buttons === 0) return cancel(event);
      [x, y] = [event.clientX, event.clientY];
      if (now) return;
      if (Math.hypot(x - clientX, y - clientY) <= SLOP[touch ? "touch" : "mouse"]) return;
      latest.current.onStart();
      step();
    }

    function up(event: PointerEvent) {
      if (event.pointerId !== pointerId) return;
      stop();
      if (!now) return;
      [x, y] = [event.clientX, event.clientY];
      update();
      // Letting go of a tile over where it started would otherwise count as a tap, too.
      const ignore = (click: Event) => click.stopPropagation();
      addEventListener("click", ignore, { capture: true, once: true });
      setTimeout(() => removeEventListener("click", ignore, { capture: true }));

      if (now.line !== null) {
        setDragging({ ...now, dropped: true });
        return latest.current.onPlay(tile, now.line);
      }
      if (now.to !== null) latest.current.onMove(tile, now.to);
      end();
    }

    function cancel(event: Event) {
      if (event instanceof PointerEvent && event.pointerId !== pointerId) return;
      if (event instanceof KeyboardEvent && event.key !== "Escape") return;
      stop();
      if (now) end();
    }

    function stop() {
      cancelAnimationFrame(frame);
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      for (const type of cancels) removeEventListener(type, cancel);
      letGo.current = () => {};
    }

    const cancels = ["pointercancel", "keydown", "blur"];
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    for (const type of cancels) addEventListener(type, cancel);
    letGo.current = stop;
  }

  return { dragging, onPointerDown };
}

interface Point {
  x: number;
  y: number;
}

type Box = Pick<DOMRect, "left" | "right" | "top" | "bottom">;

/** How far a point is from the nearest part of a box. 0 if it's inside. */
function distance({ x, y }: Point, { left, right, top, bottom }: Box): number {
  return Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
}

/** How many of your other tiles would be on a tile's left here, or null if it isn't over your hand. */
function placeInHand(hand: HTMLElement, dragged: Element, at: Point): number | null {
  if (distance(at, hand.getBoundingClientRect()) > 0) return null;
  return [...hand.children].filter((tile) => {
    const { left, right, top, bottom } = tile.getBoundingClientRect();
    return tile !== dragged && (bottom < at.y || (top < at.y && (left + right) / 2 < at.x));
  }).length;
}

/**
 * The line a tile would land on. Anything can be one if it has a `data-line`. Only the part you can
 * see counts, because the lines can scroll.
 */
function lineNear(at: Point): number | null {
  const seen = document.querySelector("main")!.getBoundingClientRect();
  const near = [...document.querySelectorAll<HTMLElement>("[data-line]")]
    .map((element) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      const box = { left, right, top: Math.max(top, seen.top), bottom: Math.min(bottom, seen.bottom) };
      const away = box.top < box.bottom ? distance(at, box) : Infinity;
      return { line: Number(element.dataset.line), away };
    })
    .filter(({ away }) => away <= NEAR)
    .sort((a, b) => a.away - b.away);
  return near[0]?.line ?? null;
}

/** Scrolls the lines and the page, if there's more past an edge. */
function scrollNear({ y }: Point) {
  const scroll = (area: Element, top: number, bottom: number) => {
    if (y < top + EDGE) area.scrollTop -= SPEED;
    else if (y > bottom - EDGE) area.scrollTop += SPEED;
  };
  const lines = document.querySelector("main")!;
  const { top, bottom } = lines.getBoundingClientRect();
  if (y > top && y < bottom) scroll(lines, top, bottom);
  scroll(document.scrollingElement!, 0, innerHeight);
}
