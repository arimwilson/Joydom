// Tips for people who are new to the game (docs/design/hand.md §5).

import { useEffect, useRef, useState } from "react";
import { type GameEvent, isDouble } from "../game/game";
import type { View } from "../game/view";
import { seenTips } from "./browser";

export interface Tip {
  name: string;
  /** Whether it's one of Joyce's rules, and not just how the game works. */
  rule?: boolean;
  /** Whether it matters right now. */
  when: (view: View) => boolean;
  text: (view: View) => string;
}

const myTurn = ({ turn, seat }: View) => turn === seat;
const suspect = ({ players }: View) => players.find((player) => player.canCallOut);

/** If more than one matters, the first one shows. */
export const tips: Tip[] = [
  {
    name: "walking",
    rule: true,
    when: (view) => view.canSayWalking,
    text: () => "one tile left, and it fits your line? Say “Walking” before you’re caught!",
  },
  {
    name: "callOut",
    when: (view) => suspect(view) !== undefined,
    text: (view) =>
      `${suspect(view)?.name} hasn’t said “Walking”. If you think that last tile fits their line, call them out!`,
  },
  {
    name: "draw",
    when: (view) => view.canDraw,
    text: () => "Nothing you have fits. Draw a tile, and if it fits, you can play it.",
  },
  {
    name: "pass",
    when: (view) => view.canPass,
    text: () => "Nothing you have fits, and there are no bones left. All you can do is pass.",
  },
  {
    name: "start",
    when: (view) => myTurn(view) && view.startingDouble === null,
    text: () => "You have the starting double, so you go first. Tap it, then tap any line.",
  },
  {
    name: "follow",
    rule: true,
    when: (view) => myTurn(view) && justPlayedDouble(view),
    text: () => "after a double, you play another tile on it if you can.",
  },
  {
    name: "turn",
    when: (view) => myTurn(view) && view.hand.some(({ lines }) => lines.length > 0),
    text: () => "Tap a tile to see where it fits, or drag it there.",
  },
  {
    name: "myPenny",
    rule: true,
    when: (view) => view.turn !== null && view.players[view.seat].penny,
    text: () =>
      "you can’t play on your own line, so it gets a penny. Now anyone can play there.",
  },
  {
    name: "openLine",
    when: (view) =>
      myTurn(view) &&
      view.hand.some(({ lines }) =>
        lines.some((line) => line !== view.seat && view.players[line].penny),
      ),
    text: () => "A penny means that anyone can play on that line, including you.",
  },
  {
    name: "arrange",
    when: (view) => view.turn !== null && !myTurn(view),
    text: () => "While you wait, you can drag your tiles into any order you like.",
  },
];

function justPlayedDouble({ events, seat }: View): boolean {
  const moves: GameEvent["type"][] = ["started", "played", "drew", "passed", "tookBack"];
  const last = events.findLast(({ type }) => moves.includes(type));
  return (
    (last?.type === "played" || last?.type === "started") && last.seat === seat && isDouble(last.tile)
  );
}

/** The tip to show: the first that matters now and that you haven't seen. */
export const tipFor = (view: View, seen: string[]): Tip | null =>
  tips.find((tip) => tip.when(view) && !seen.includes(tip.name)) ?? null;

/** The tip to show, if any, and how to close it. You've seen it once it's closed or over. */
export function useTip(view: View): [tip: Tip | null, close: () => void] {
  /** So that closing one doesn't bring up the next right away. */
  const [closedAt, setClosedAt] = useState<View | null>(null);
  const tip = closedAt === view ? null : tipFor(view, seenTips.get());
  const last = useRef(tip);
  useEffect(() => {
    if (last.current && !last.current.when(view)) seenTips.add(last.current.name);
    last.current = tip;
  }, [view]);

  function close() {
    if (tip) seenTips.add(tip.name);
    setClosedAt(view);
  }
  return [tip, close];
}
