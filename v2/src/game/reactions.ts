// Reactions, and when the game offers you some (docs/design/reactions.md §5).

import { type Game, type GameEvent, type Tile, lineEnd } from "./game";

export const REACTIONS = [
  "joy",
  "laughter",
  "applause",
  "sneaky",
  "shock",
  "sadness",
  "sympathy",
  "hurry",
] as const;
export type Reaction = (typeof REACTIONS)[number];

/** Reactions that fit the last thing that happened. */
export interface Offer {
  about: "opened" | "blocked" | "twoAtOnce" | "gotAway" | "out" | "shed" | "caught";
  /** Whoever did it, or whoever was caught. */
  seat: number;
  /** Which of this round's events it's about, so that each one is offered once. */
  event: number;
  reactions: Reaction[];
}

type Public = Exclude<Offer["about"], "opened" | "blocked">;

/** What fits for whoever did it, and for everyone else. */
const fitting: Record<Public, [them: Reaction[], others: Reaction[]]> = {
  twoAtOnce: [["joy", "sneaky", "laughter"], ["shock", "applause", "laughter"]],
  gotAway: [["sneaky", "laughter", "joy"], ["shock", "laughter", "applause"]],
  out: [["joy", "sneaky", "sympathy"], ["applause", "sadness", "shock"]],
  shed: [["joy", "sneaky", "laughter"], ["shock", "applause", "sympathy"]],
  caught: [["shock", "sadness", "laughter"], ["laughter", "sympathy", "sneaky"]],
};

/** The last is a bluff. */
const privately = {
  opened: ["joy", "sneaky", "sadness"],
  blocked: ["sadness", "shock", "joy"],
} satisfies Record<string, Reaction[]>;

/** Enough points in one turn to be worth a reaction, like double 9 and 9-8. */
export const BIG = 25;

/** Which event was the last move, or the last time someone was called out. -1 if there's none. */
export const lastMove = (events: GameEvent[]) =>
  events.findLastIndex(({ type }) =>
    ["started", "played", "drew", "passed", "tookBack", "calledOut"].includes(type),
  );

/**
 * What the last thing that happened offers this seat, if anything. "Opened" and "blocked" give away
 * that seat's tiles, so nobody else may be told.
 */
export function offerFor(game: Game, seat: number): Offer | null {
  const event = lastMove(game.events);
  const last = game.events[event];
  const offer = (about: Public, who: number): Offer => ({
    about,
    seat: who,
    event,
    reactions: fitting[about][who === seat ? 0 : 1],
  });

  if (last?.type === "calledOut") return last.right ? offer("caught", last.seat) : null;
  if (last?.type !== "played") return null;

  const by = last.seat;
  if (game.players[by].hand.length === 0) return offer(howTheyWentOut(game, by, last.tile, last.line), by);

  if (last.line === seat && by !== seat && !game.result) {
    const [before, after] = last.tile.map((end) =>
      game.players[seat].hand.some((tile) => tile.includes(end)),
    );
    const about = after ? "opened" : "blocked";
    if (before !== after) return { about, seat: by, event, reactions: privately[about] };
  }
  return shedInOneTurn(game) >= BIG ? offer("shed", by) : null;
}

/** With one tile, no penny, and a place for it on your own line, you have to say "Walking" (R10). */
function howTheyWentOut(game: Game, seat: number, tile: Tile, line: number): Public {
  const { turn, players } = game;
  if (turn.plays.length > 1) return "twoAtOnce";
  const fitOwnLine = line === seat || tile.includes(lineEnd(game, seat));
  // If there were no bones left, being caught didn't cost them anything.
  const { saidWalking, calledBy } = players[seat];
  const gotAway = fitOwnLine && !turn.pennyBefore && !saidWalking && calledBy.length === 0;
  return gotAway ? "gotAway" : "out";
}

/** The points on the tiles they just played, if there were two. The starting double isn't one. */
function shedInOneTurn({ lastTurn, players }: Game): number {
  // Two tiles in one turn are a double and its follow, so they're on the same line, and the turn
  // is over.
  if (!lastTurn || lastTurn.plays.length < 2) return 0;
  const tiles = players[lastTurn.plays[0]].line.slice(-2);
  return tiles.flat().reduce((sum, pips) => sum + pips, 0);
}
