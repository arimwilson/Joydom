// The order you keep your hand in (docs/design/hand.md §4). Only this browser knows it.

import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Tile } from "../game/game";
import type { View } from "../game/view";
import { savedOrder } from "./browser";
import { tileName } from "./Domino";

type Hand = View["hand"];

/** Every tile you've put in order this round, even ones you've played. Null if you haven't. */
export type Order = string[] | null;

/** Your hand in your order. Tiles that aren't in it yet go at the right end. */
export function arrange(hand: Hand, order: Order): Hand {
  const place = ({ tile }: Hand[number]) => {
    const at = order?.indexOf(tileName(tile)) ?? -1;
    return at < 0 ? Infinity : at;
  };
  return hand.toSorted((a, b) => (place(a) === place(b) ? 0 : place(a) - place(b)));
}

/** Your order after you move a tile, so that `to` tiles of your hand are on its left. */
export function moveTile(view: View, order: Order, tile: Tile, to: number): string[] {
  const moved = tileName(tile);
  const others = arrange(view.hand, order)
    .map((each) => tileName(each.tile))
    .filter((name) => name !== moved);
  const all = withNew(view.hand, order ?? hadThisRound(view)).filter((name) => name !== moved);
  const onItsRight = others[to];
  all.splice(onItsRight ? all.indexOf(onItsRight) : all.length, 0, moved);
  return all;
}

/** Remembers where new tiles are, so that they keep their place too. */
const withNew = (hand: Hand, order: string[]) => [
  ...new Set([...order, ...hand.map(({ tile }) => tileName(tile))]),
];

/** The sorted order you see before you change it, with a place for the tiles you've played. */
function hadThisRound({ hand, events, seat }: View): string[] {
  const played = events.flatMap((event) =>
    (event.type === "played" || event.type === "started") && event.seat === seat ? [event.tile] : [],
  );
  const names = [...hand.map(({ tile }) => tile), ...played].map(tileName);
  return [...new Set(names)].sort().reverse();
}

/** Your hand in your order, and how to move a tile. It has to start over every round. */
export function useHand(view: View, code: string) {
  const [order, setOrder] = useState<Order>(() => savedOrder.get(code, view.round));
  const change = (next: string[]) => {
    savedOrder.set(code, view.round, next);
    setOrder(next);
  };
  useEffect(() => {
    if (!order) return;
    const next = withNew(view.hand, order);
    if (next.length > order.length) change(next);
  }, [view]);
  return {
    hand: arrange(view.hand, order),
    move: (tile: Tile, to: number) => change(moveTile(view, order, tile, to)),
  };
}

/** Slides tiles that change places to where they are now. */
export function useSliding(hand: RefObject<HTMLElement | null>) {
  const before = useRef(new Map<Element, { x: number; y: number }>());
  useLayoutEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const now = new Map<Element, { x: number; y: number }>();
    for (const tile of hand.current!.children as Iterable<HTMLElement>) {
      const place = { x: tile.offsetLeft, y: tile.offsetTop };
      const last = before.current.get(tile);
      now.set(tile, place);
      if (still || !last || (last.x === place.x && last.y === place.y)) continue;
      const from = `${last.x - place.x}px ${last.y - place.y}px`;
      tile.animate({ translate: [from, "0 0"] }, { duration: 140, easing: "ease-out" });
    }
    before.current = now;
  });
}
