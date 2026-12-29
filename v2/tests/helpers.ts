import { type Action, type Game, type Random, type Tile, act, newGame } from "../src/game/game";
import { describeRound, describeUpdate } from "../src/game/log";

declare const process: { env: Record<string, string | undefined> };

/**
 * With LOG=1, tests print every deal and every move. When Vitest is run by a coding agent, it
 * hides what tests print unless you add --reporter=default.
 */
function log(describe: () => string) {
  if (process.env.LOG) console.log(describe());
}

/** The same numbers every time for the same seed (mulberry32). */
export function seeded(seed: number): Random {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export function deal(names: string[], length: "quick" | "full", random: Random): Game {
  const game = newGame(names, length, random);
  log(() => describeRound(game));
  return game;
}

export const names = (count: number) => Array.from({ length: count }, (_, i) => `P${i}`);

/** A game in the middle of a round. The starting double is 9-9, and it's seat 0's turn. */
export function table(setup: {
  hands: Tile[][];
  /** Tiles after the starting double, one list per player. */
  lines?: Tile[][];
  pennies?: number[];
  bones?: Tile[];
  turn?: number;
}): Game {
  const { hands, lines = [], pennies = [], bones = [[1, 0], [2, 0], [2, 1]], turn = 0 } = setup;
  const game = newGame(["Ari", "Reece", "Ana", "Joe"].slice(0, hands.length), "quick", seeded(1));
  game.startingDoubles = [9];
  game.started = true;
  game.players.forEach((player, seat) => {
    player.hand = hands[seat];
    player.line = lines[seat] ?? [];
    player.penny = pennies.includes(seat);
  });
  game.bones = bones;
  game.turn = { seat: turn, plays: [], pennyBefore: pennies.includes(turn) };
  game.events = [];
  log(() => describeRound(game));
  return game;
}

/** Takes an action that has to be allowed. */
export function ok(game: Game, seat: number, action: Action, random = seeded(1)): Game {
  const outcome = act(game, seat, action, random);
  log(() => describeUpdate(game, seat, action, outcome));
  if ("refused" in outcome) {
    throw new Error(`Seat ${seat}, ${JSON.stringify(action)}: ${outcome.refused}`);
  }
  return outcome.game;
}

/** Takes an action that has to be refused, and returns the reason. */
export function refusal(game: Game, seat: number, action: Action): string {
  const outcome = act(game, seat, action, seeded(1));
  log(() => describeUpdate(game, seat, action, outcome));
  if ("game" in outcome) throw new Error(`Seat ${seat} ${action.type} was allowed`);
  return outcome.refused;
}

export const play = (high: number, low: number, line: number): Action => ({
  type: "play",
  tile: [high, low],
  line,
});
