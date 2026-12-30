import type { GameEvent } from "../game/game";
import type { View } from "../game/view";
import { YOU } from "../server/messages";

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

/** What each player's line says now. It stays until that player moves again. */
export function sayingsOf({ events, players }: View): (string | null)[] {
  const said = players.map((): string | null => null);
  for (const event of events) {
    if (isMove(event)) said[event.seat] = null;
    const news = saying(event, players);
    if (news) said[news[0]] = news[1];
  }
  return said;
}

/** Every move so far, without any that were taken back. */
export function movesIn(events: GameEvent[]): GameEvent[] {
  const kept: GameEvent[] = [];
  for (const event of events) {
    if (isMove(event)) kept.push(event);
    if (event.type === "tookBack") kept.pop();
  }
  return kept;
}

/** The line that has the last tile played, or null if it's been taken back. */
export const lastPlayed = (events: GameEvent[]): number | null =>
  movesIn(events).findLast((event) => event.type === "played")?.line ?? null;
