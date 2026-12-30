import type { Random } from "../game/game";
import { lastMove } from "../game/reactions";
import { viewFor } from "../game/view";
import { chooseReaction } from "./computer";
import type { Reacted } from "./messages";
import { type Room, isHere } from "./room";
import type { Times } from "./times";

/**
 * Lets computers react to what happens (docs/design/computers.md §4). None of this is saved, so it
 * uses its own short timers, not the game's alarm. If the game restarts, it's forgotten.
 */
export class Feelings {
  /** How many of the round's events they've already seen. */
  private seen: number;
  /** What they feel about a play on their own line, until it can't be taken back. */
  private kept: Reacted[] = [];
  private timers = new Set<ReturnType<typeof setTimeout>>();

  constructor(
    private room: Room | null,
    private times: Times,
    private random: Random,
    private show: (reacted: Reacted) => void,
  ) {
    this.seen = room?.game?.events.length ?? 0;
  }

  /** Call this after anything changes. */
  notice(room: Room) {
    this.room = room;
    const events = room.game?.events ?? [];
    const news = events.slice(this.seen);
    const moved = lastMove(events) >= this.seen;
    // It's a new round, or there's nothing to react to anymore.
    if (events.length < this.seen || news.some(({ type }) => type === "tookBack")) this.forget();
    this.seen = events.length;
    if (!moved || !room.seats.some(isHere)) return;

    // Otherwise you could try a play on a computer's line, see how it feels, and take it back.
    this.kept.forEach((reacted) => this.showSoon(reacted));
    this.kept = [];
    for (const { aboutItsLine, ...reacted } of computerReactions(room, this.random)) {
      if (aboutItsLine) this.kept.push(reacted);
      else this.showSoon(reacted);
    }
  }

  private forget() {
    this.kept = [];
    this.timers.forEach(clearTimeout);
    this.timers.clear();
  }

  private showSoon(reacted: Reacted) {
    const timer = setTimeout(
      () => {
        this.timers.delete(timer);
        // Someone may have taken over its seat.
        if (this.room?.seats[reacted.seat]?.personality) this.show(reacted);
      },
      this.times.computerReacts * (1 + 2 * this.random()),
    );
    this.timers.add(timer);
  }
}

/** How up to three computers react to the last thing that happened. Ones filling in don't. */
export function computerReactions({ game, seats }: Room, random: Random) {
  if (!game) return [];
  const reactions = seats.flatMap(({ personality }, seat) => {
    if (!personality) return [];
    const view = viewFor(game, seat);
    const reaction = chooseReaction(view, personality, random);
    const aboutItsLine = view.offer?.about === "opened" || view.offer?.about === "blocked";
    return reaction ? [{ seat, reaction, aboutItsLine }] : [];
  });
  return reactions.slice(0, 3);
}
