// How computer players think (docs/design/computers.md §3). They know only what their seat may see.

import { type Action, type Random, type Tile, isDouble, turnedToFit } from "../game/game";
import { type Reaction, lastMove } from "../game/reactions";
import type { Personality, View } from "../game/view";

interface Play {
  tile: Tile;
  line: number;
}

/**
 * Chooses a move for the seat whose turn it is. Without a personality, it's the plain computer that
 * fills in for people.
 */
export function chooseMove(view: View, personality: Personality | null = null): Action {
  if (view.canDraw) return { type: "draw" };
  if (view.canPass) return { type: "pass" };

  const plays = view.hand.flatMap(({ tile, lines }) => lines.map((line): Play => ({ tile, line })));
  const appeal = (play: Play) => {
    if (personality === "difficult") return -costAfter(view, play) - opens(view, play) / 4;
    // Kind and Sneaky leave their own line if they can open or close someone else's by enough.
    const care = personality === "kind" ? 45 : personality === "sneaky" ? -45 : 0;
    return plainAppeal(view, play) + care * opens(view, play);
  };
  const [{ tile, line }] = plays
    .map((play) => ({ ...play, appeal: appeal(play) }))
    .sort((a, b) => b.appeal - a.appeal);
  return { type: "play", tile, line };
}

/**
 * Each reason outweighs all those after it: going out, its own line, a double it can follow, and its
 * highest tile. Pips never add up to more than 18.
 */
function plainAppeal(view: View, { tile, line }: Play): number {
  const canFollow = isDouble(tile) && without(view, tile).some((other) => other.includes(tile[0]));
  // Playing two tiles in one turn takes a double and its follow.
  const goesOut = view.hand.length === (canFollow ? 2 : 1);
  return (
    (goesOut ? 2_000 : 0) +
    (line === view.seat ? 200 : 0) +
    (canFollow ? 100 : 0) +
    tile[0] +
    tile[1]
  );
}

const without = (view: View, tile: Tile) =>
  view.hand.map((each) => each.tile).filter((other) => other !== tile);

const endOf = (view: View, line: number) =>
  view.players[line].line.at(-1)?.[1] ?? view.startingDouble!;

// Other people's lines

/** How much a play opens someone else's line for them, from -10 to 10. Its own doesn't count. */
export function opens(view: View, { tile, line }: Play): number {
  if (line === view.seat || view.startingDouble === null) return 0;
  const end = endOf(view, line);
  return likelyToHave(view, line, turnedToFit(tile, end)[1]) - likelyToHave(view, line, end);
}

/** The tiles nobody has shown that have this number, or 0 if the player has shown they have none. */
function likelyToHave(view: View, seat: number, number: number): number {
  if (hasShownNone(view, seat, number)) return 0;
  const double = view.startingDouble!;
  const seen: Tile[] = [
    [double, double],
    ...view.hand.map(({ tile }) => tile),
    ...view.players.flatMap((player) => player.line),
  ];
  return 10 - seen.filter((tile) => tile.includes(number)).length;
}

/** Whether they drew and couldn't play, or passed, while their own line ended in this number. */
function hasShownNone({ events, startingDouble }: View, seat: number, number: number): boolean {
  const ends = [startingDouble];
  for (const event of events) {
    if (event.type === "played" && event.line === seat) ends.push(event.tile[1]);
    // This may be from someone else's line, which costs only a little accuracy.
    if (event.type === "tookBack" && event.seat === seat && ends.length > 1) ends.pop();
    const stuck = ["couldNotPlay", "passed", "couldNotFollow"].includes(event.type);
    if (stuck && event.seat === seat && ends.at(-1) === number) return true;
  }
  return false;
}

// Playing to win

/** What's left in its hand after a play, counting a double's follow. Lower is better. */
function costAfter(view: View, { tile, line }: Play): number {
  const rest = without(view, tile);
  const own = line === view.seat;
  const end = turnedToFit(tile, endOf(view, line))[1];
  const ownEnd = own ? end : endOf(view, view.seat);
  if (!isDouble(tile) || rest.length === 0) return handCost(rest, ownEnd);

  const follows = rest.filter((other) => other.includes(end));
  if (follows.length === 0) return handCost(rest, ownEnd) + (own ? 6 : 0);
  return Math.min(
    ...follows.map((follow) => {
      const left = rest.filter((other) => other !== follow);
      return handCost(left, own ? turnedToFit(follow, end)[1] : ownEnd);
    }),
  );
}

/**
 * Tiles it can play on its own line, one after another, are nearly as good as gone, since nobody can
 * stop it. The others need luck.
 */
function handCost(hand: Tile[], end: number): number {
  if (hand.length === 0) return -1_000;
  const all = hand.reduce((sum, tile) => sum + weight(tile), 0);
  const run = bestRun(hand, end);
  return all - 0.7 * run + (run === 0 ? 6 : 0);
}

const weight = ([a, b]: Tile) => a + b + 6;

/** The most weight it could play in a row on a line that ends in this number. */
function bestRun(hand: Tile[], end: number, longest = 7): number {
  if (longest === 0) return 0;
  return Math.max(
    0,
    ...hand
      .filter((tile) => tile.includes(end))
      .map((tile) => {
        const rest = hand.filter((other) => other !== tile);
        return weight(tile) + bestRun(rest, turnedToFit(tile, end)[1], longest - 1);
      }),
  );
}

// Reacting

interface Manner {
  /** How often it reacts when its own line opens or closes, and how often that's a bluff. */
  ownLine: number;
  bluffs: number;
  /** How often it reacts to something everyone can see. */
  moments: number;
  /** How often it's proud of playing on someone else's line. */
  gloats: number;
}

const manners: Record<Personality, Manner> = {
  kind: { ownLine: 0.7, bluffs: 0, moments: 0.8, gloats: 0 },
  sneaky: { ownLine: 0.7, bluffs: 0.5, moments: 0.7, gloats: 0.35 },
  forgetful: { ownLine: 0.4, bluffs: 0, moments: 0.5, gloats: 0 },
  difficult: { ownLine: 0.3, bluffs: 1 / 3, moments: 0.3, gloats: 0 },
};

/** How it reacts to the last thing that happened, if it does. */
export function chooseReaction(
  view: View,
  personality: Personality,
  random: Random,
): Reaction | null {
  const { offer, seat, events } = view;
  const manner = manners[personality];
  if (!offer) {
    const last = events[lastMove(events)];
    const elsewhere = last?.type === "played" && last.seat === seat && last.line !== seat;
    return elsewhere && random() < manner.gloats ? "sneaky" : null;
  }

  if (offer.about === "opened" || offer.about === "blocked") {
    if (random() >= manner.ownLine) return null;
    const [honest, alsoHonest, bluff] = offer.reactions;
    if (random() < manner.bluffs) return bluff;
    return personality === "sneaky" ? alsoHonest : honest;
  }

  if (random() >= manner.moments) return null;
  const mine = offer.seat === seat;
  switch (personality) {
    case "kind":
      if (offer.about === "caught") return mine ? "sadness" : "sympathy";
      return mine ? "joy" : "applause";
    case "sneaky":
      return mine && offer.about !== "caught" ? "sneaky" : random() < 0.6 ? "laughter" : "sneaky";
    case "forgetful":
      return random() < 0.5 ? "shock" : "laughter";
    case "difficult":
      return mine ? offer.reactions[0] : "applause";
  }
}

// Walking and calling out

/** How often a forgetful computer forgets to say "Walking". */
export const FORGETS = 0.6;

/** How often each one calls out someone who might be walking. */
export const CALLS_OUT: Record<Personality, number> = {
  kind: 0,
  sneaky: 0.5,
  forgetful: 0.2,
  difficult: 1,
};
