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
  const all = withNew(hand, order ?? []);
  const place = ({ tile }: Hand[number]) => all.indexOf(tileName(tile));
  // `toSorted` would leave the table blank on an older iPhone or iPad.
  return [...hand].sort((a, b) => place(a) - place(b));
}

/** Your order after you move a tile, so that `to` tiles of your hand are on its left. */
export function moveTile(view: View, order: Order, tile: Tile, to: number): string[] {
  const moved = tileName(tile);
  const others = withNew(view.hand, order ?? hadThisRound(view)).filter((name) => name !== moved);
  const inHand = view.hand.map((each) => tileName(each.tile));
  const onItsRight = others.filter((name) => inHand.includes(name))[to];
  others.splice(onItsRight ? others.indexOf(onItsRight) : others.length, 0, moved);
  return others;
}

/** An order that remembers where new tiles are, so that they keep their place too. */
const withNew = (hand: Hand, order: string[]) => [
  ...new Set([...order, ...hand.map(({ tile }) => tileName(tile))]),
];

/** The order `viewFor` sorts your hand in, with a place for the tiles you've played. */
function hadThisRound({ hand, events, seat }: View): string[] {
  const played = events.flatMap((event) =>
    "tile" in event && event.seat === seat ? [tileName(event.tile)] : [],
  );
  return withNew(hand, played).sort().reverse();
}

/** A saved order, if it's from this round. Every tile in it is still in your hand, or you played it. */
export function ifThisRound(order: Order, view: View): Order {
  const had = hadThisRound(view);
  return order?.every((name) => had.includes(name)) ? order : null;
}

/** Your hand in your order, and how to move a tile. It has to start over every round. */
export function useHand(view: View, code: string) {
  const [order, setOrder] = useState<Order>(() => ifThisRound(savedOrder.get(code), view));
  const change = (next: string[]) => {
    savedOrder.set(code, next);
    setOrder(next);
  };
  useEffect(() => {
    if (!order) return;
    const next = withNew(view.hand, order);
    if (next.length > order.length) change(next);
  }, [view]);
  return {
    hand: arrange(view.hand, order),
    /** What your hand would be if you moved a tile there. */
    preview: (tile: Tile, to: number) => arrange(view.hand, moveTile(view, order, tile, to)),
    move: (tile: Tile, to: number) => change(moveTile(view, order, tile, to)),
  };
}

/** Slides tiles that change places to where they are now. */
export function useSliding(hand: RefObject<HTMLElement | null>) {
  const places = useRef(new WeakMap<Element, { x: number; y: number }>()).current;
  useLayoutEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const tile of hand.current!.children as Iterable<HTMLElement>) {
      const place = { x: tile.offsetLeft, y: tile.offsetTop };
      const last = places.get(tile);
      places.set(tile, place);
      if (still || !last || (last.x === place.x && last.y === place.y)) continue;
      const from = `${last.x - place.x}px ${last.y - place.y}px`;
      tile.animate({ translate: [from, "0 0"] }, { duration: 140, easing: "ease-out" });
    }
  });
}
