// The strip above your hand (docs/design/hand.md §5): why a round starts the way it does, and tips
// for people who are new to the game.

import { useEffect, useMemo, useRef, useState } from "react";
import { isDouble } from "../game/game";
import type { View } from "../game/view";
import { seenTips } from "./browser";
import { isMove } from "./sayings";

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
    text: () => "You have the starting double, so you go first. Tap it, then tap where it lights up.",
  },
  {
    name: "follow",
    rule: true,
    when: (view) => myTurn(view) && justPlayedDouble(view),
    text: () => "after a double, you play another tile on it if you can.",
  },
  {
    name: "turn",
    when: (view) => view.hand.some(({ lines }) => lines.length > 0),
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
      view.hand.some(({ lines }) =>
        lines.some((line) => line !== view.seat && view.players[line].penny),
      ),
    text: () => "A penny means that anyone can play on that line, including you.",
  },
  {
    name: "goal",
    when: (view) => view.turn !== null,
    text: () =>
      "Be the first to play all your tiles. The pips you’re left holding count against you.",
  },
  {
    name: "arrange",
    when: (view) => view.turn !== null && !myTurn(view),
    text: () => "While you wait, you can drag your tiles into any order you like.",
  },
];

function justPlayedDouble({ events, seat }: View): boolean {
  const last = events.findLast((event) => isMove(event) || event.type === "tookBack");
  return last !== undefined && "tile" in last && last.seat === seat && isDouble(last.tile);
}

/** The tip to show: the first that matters now and that you haven't seen. */
export const tipFor = (view: View, seen: string[]): Tip | null =>
  tips.find((tip) => tip.when(view) && !seen.includes(tip.name)) ?? null;

/**
 * Why this round doesn't start on the double you'd expect, or why you have extra tiles (R2). It
 * matters until you've made a move. Nobody is told which double starts until it's played, except
 * whoever has it.
 */
export function startNews(view: View): string | null {
  const { events, players, hand, seat, turn, round, rounds, aimedDouble } = view;
  if (turn === null) return null;
  const at = events.findIndex(({ type }) => type === "started");
  const [before, after] = at < 0 ? [events, []] : [events.slice(0, at), events.slice(at)];
  if (after.some((event) => isMove(event) && event.seat === seat)) return null;

  const drew = players.map(
    (_, i) => before.filter((event) => event.type === "drew" && event.seat === i).length,
  );
  const most = Math.max(...drew);
  const everyone = drew.every((count) => count === most);
  const mine = hand.find(({ lines }) => lines.length > 0)?.tile[0];
  const starts = view.startingDouble ?? (turn === seat ? mine : undefined) ?? aimedDouble;
  const again = round < rounds ? ` We’ll try the ${aimedDouble} again next round.` : "";
  const news = [
    most > 0 &&
      `Nobody had an unused double to start with, so ${everyone ? `everyone drew ${most}` : "people drew until someone did"}.`,
    starts < aimedDouble &&
      (most > 0
        ? `There’s still no double ${aimedDouble}, so the double ${starts} starts.`
        : `Nobody had the double ${aimedDouble}, so the double ${starts} starts.${again}`),
  ];
  return news.filter(Boolean).join(" ") || null;
}

interface Strip {
  rule?: boolean;
  text: string;
}

/**
 * What the strip says, if anything, and how to close it. News comes before tips. You've seen a tip
 * once it's closed or over.
 */
export function useStrip(view: View): [strip: Strip | null, close: () => void] {
  const [newsClosed, setNewsClosed] = useState(false);
  const news = newsClosed ? null : startNews(view);
  /** So that closing one doesn't bring up the next right away. */
  const [closedAt, setClosedAt] = useState<View | null>(null);
  const first = useMemo(() => tipFor(view, seenTips.get()), [view]);
  const tip = news || closedAt === view ? null : first;
  const last = useRef(tip);
  useEffect(() => {
    if (last.current && !last.current.when(view)) seenTips.add(last.current.name);
    last.current = tip;
  }, [view]);

  function close() {
    if (news) setNewsClosed(true);
    else if (tip) seenTips.add(tip.name);
    setClosedAt(view);
  }
  if (news) return [{ text: news }, close];
  return [tip && { rule: tip.rule, text: tip.text(view) }, close];
}
