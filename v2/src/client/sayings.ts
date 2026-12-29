import { useEffect, useRef, useState } from "react";
import type { GameEvent } from "../game/game";
import type { View } from "../game/view";

/** Long enough to notice what someone said, or a tile you just drew (§8). */
export const NOTICE = 5_000;

const moves: GameEvent["type"][] = ["started", "played", "drew", "passed"];
const isMove = (event: GameEvent) => moves.includes(event.type);

/** Who said something, and what, or nothing. */
function saying({ events, players, turn }: View, at: number): [seat: number, text: string] | null {
  const event = events[at];
  switch (event.type) {
    case "couldNotFollow":
      return [event.seat, "Can’t follow"];
    case "playedElsewhere":
      return [event.seat, event.couldPlayOwn ? "Could play on my own" : "Can’t play on my own"];
    case "drew": {
      // Before the round starts, everyone draws because nobody holds a double (R2).
      if (!events.slice(0, at).some(({ type }) => type === "started")) return null;
      const next = events.slice(at + 1).find(isMove);
      const stillTheirs = (next ? next.seat : turn) === event.seat;
      return stillTheirs ? null : [event.seat, "Drew, can’t play"];
    }
    case "passed":
      return [event.seat, "Passed"];
    case "tookBack":
      return [event.seat, "Took it back"];
    case "saidWalking":
      return [event.seat, "Walking!"];
    case "calledOut": {
      const drew = ["No bones left", "Drew one", "Drew two"][event.drew];
      return event.right
        ? [event.seat, `Caught! ${drew}`]
        : [event.by, `${players[event.seat].name} isn’t walking`];
    }
    case "cameBack":
      return [event.seat, "Back on a new device"];
    case "tookOver":
      return [event.seat, `Took over for ${event.from}`];
    case "computerPlaying":
      return [event.seat, "Computer playing"];
    default:
      return null;
  }
}

/**
 * What each player's line says now. It stays until that player moves again. It also goes once
 * someone else has moved, but not before it's been up for 5 seconds.
 */
export function sayingsAt(view: View, seenAt: number[], now: number): (string | null)[] {
  const said = view.players.map((): string | null => null);
  view.events.forEach((event, at) => {
    if (isMove(event)) said[event.seat] = null;
    const [seat, text] = saying(view, at) ?? [];
    if (seat === undefined || text === undefined) return;
    const overtaken = view.events.slice(at + 1).some((next) => isMove(next) && next.seat !== seat);
    said[seat] = overtaken && now - seenAt[at] >= NOTICE ? null : text;
  });
  return said;
}

/** The same, updated as time passes. */
export function useSayings(view: View) {
  const seen = useRef<{ round: number; at: number[] } | null>(null);
  const now = Date.now();
  if (seen.current?.round !== view.round) {
    // Whatever happened before this page opened is old news.
    const old = seen.current ? now : -Infinity;
    seen.current = { round: view.round, at: view.events.map(() => old) };
  }
  const { at } = seen.current;
  while (at.length < view.events.length) at.push(now);

  const [, refresh] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => refresh(Date.now()), NOTICE + 50);
    return () => clearTimeout(timer);
  }, [view.events.length, view.round]);
  return sayingsAt(view, at, now);
}

/** The line that has the last tile played, or null if it's been taken back. */
export function lastPlayed(events: GameEvent[]): number | null {
  const lines: number[] = [];
  for (const event of events) {
    if (event.type === "played") lines.push(event.line);
    if (event.type === "tookBack") lines.pop();
  }
  return lines.at(-1) ?? null;
}
