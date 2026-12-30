import { useEffect, useRef, useState } from "react";
import type { GameEvent } from "../game/game";
import type { View } from "../game/view";
import { YOU } from "../server/messages";

/** Long enough to notice what someone said, or a tile you just drew (§8). */
export const NOTICE = 5_000;

const moves: GameEvent["type"][] = ["started", "played", "drew", "passed"];
export const isMove = (event: GameEvent) => moves.includes(event.type);

/** Who said something, and what, or nothing. */
function saying(event: GameEvent, players: View["players"]): [seat: number, text: string] | null {
  switch (event.type) {
    case "couldNotFollow":
      return [event.seat, "Can’t follow"];
    case "playedElsewhere":
      return [event.seat, event.couldPlayOwn ? "Could play on my own" : "Can’t play on my own"];
    case "couldNotPlay":
      return [event.seat, "Drew, can’t play"];
    case "passed":
      return [event.seat, "Passed"];
    case "tookBack":
      return [event.seat, "Took it back"];
    case "saidWalking":
      return [event.seat, "Walking!"];
    case "calledOut": {
      const drew = ["No bones left", "Drew one", "Drew two"][event.drew];
      const { name } = players[event.seat];
      return event.right
        ? [event.seat, `Caught! ${drew}`]
        : [event.by, `${name} ${name === YOU ? "aren’t" : "isn’t"} walking`];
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
export function sayingsAt({ events, players }: View, seenAt: number[], now: number): (string | null)[] {
  const said = players.map((): string | null => null);
  events.forEach((event, at) => {
    if (isMove(event)) said[event.seat] = null;
    const news = saying(event, players);
    if (!news) return;
    const [seat, text] = news;
    const overtaken = events.slice(at + 1).some((next) => isMove(next) && next.seat !== seat);
    said[seat] = overtaken && now - seenAt[at] >= NOTICE ? null : text;
  });
  return said;
}

/** The same, updated as time passes. It has to start over every round. */
export function useSayings(view: View) {
  // Whatever happened before this page opened is old news.
  const seenAt = useRef(view.events.map(() => -Infinity)).current;
  const now = Date.now();
  while (seenAt.length < view.events.length) seenAt.push(now);

  // Look again as soon as the next one has been up for long enough.
  const [, refresh] = useState(0);
  const next = Math.min(...seenAt.map((at) => at + NOTICE).filter((at) => at > now));
  useEffect(() => {
    if (next === Infinity) return;
    const timer = setTimeout(() => refresh(next), next - Date.now() + 20);
    return () => clearTimeout(timer);
  }, [next]);
  return sayingsAt(view, seenAt, now);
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
