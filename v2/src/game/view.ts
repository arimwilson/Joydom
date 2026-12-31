import {
  type Game,
  type GameEvent,
  type RoundResult,
  type Tile,
  aimedDouble,
  canCallOut,
  canDraw,
  canPass,
  canSayWalking,
  canTakeBack,
  isGameOver,
  linesFor,
  lowest,
  unplayedDoubles,
} from "./game";
import { type Offer, offerFor } from "./reactions";

/** Only one of each per game. */
export const AVATARS = [
  "can",
  "icecream",
  "apple",
  "pelican",
  "crab",
  "hotdog",
  "firecracker",
  "flamingo",
  "nutcracker",
  "gingerbread",
  "snowman",
  "train",
] as const;
export type Avatar = (typeof AVATARS)[number];

export const PERSONALITIES = ["kind", "sneaky", "forgetful", "difficult"] as const;
export type Personality = (typeof PERSONALITIES)[number];

/** Who's playing a seat. The rules don't know, so the server says. */
export interface Sitter {
  avatar: Avatar;
  /** A computer player, or a computer filling in for someone. */
  computer: boolean;
  /** A computer filling in doesn't have one. */
  personality: Personality | null;
  offline: boolean;
  host: boolean;
  /** Whether it's time to offer "Let the computer play" for them. */
  canCover: boolean;
}

const someone: Sitter = {
  avatar: "can",
  computer: false,
  personality: null,
  offline: false,
  host: false,
  canCover: false,
};

export interface PlayerView extends Sitter {
  name: string;
  tiles: number;
  /** What they were left holding, biggest first. Empty until the round is over. */
  held: Tile[];
  line: Tile[];
  penny: boolean;
  total: number;
  saidWalking: boolean;
  /** Whether you can call them out. It never says whether you'd be right. */
  canCallOut: boolean;
}

export interface View {
  seat: number;
  round: number;
  rounds: number;
  /** Null until it's played, since it's still in someone's hand. */
  startingDouble: number | null;
  /** The double this round aimed for. If nobody had it, a lower one starts (R2). */
  aimedDouble: number;
  /** The seat whose turn it is, or null between rounds. */
  turn: number | null;
  bones: number;
  players: PlayerView[];
  /** Your tiles, biggest first, and the lines each fits right now. */
  hand: { tile: Tile; lines: number[] }[];
  canDraw: boolean;
  canPass: boolean;
  canTakeBack: boolean;
  /** You're walking and haven't said so. Nobody else is told. */
  canSayWalking: boolean;
  events: GameEvent[];
  /** It can give away your tiles, so nobody else is told what yours is. */
  offer: Offer | null;
  result: RoundResult | null;
  /** The double the next round aims for, once this round is over. */
  nextDouble: number | null;
  /** The seats that won, once the game is over. */
  winners: number[] | null;
}

const biggestFirst = (tiles: Tile[]) => tiles.toSorted((a, b) => b[0] - a[0] || b[1] - a[1]);

/**
 * What one seat may see (§5). Apart from the reason a move was refused, this is the only way
 * anything leaves the server, so add a field here only if that seat may know it.
 */
export function viewFor(game: Game, seat: number, sitters: Sitter[] = []): View {
  const gameOver = isGameOver(game);
  return {
    seat,
    round: game.startingDoubles.length,
    rounds: game.rounds,
    startingDouble: game.started ? game.startingDoubles.at(-1)! : null,
    aimedDouble: aimedDouble(game),
    turn: game.result ? null : game.turn.seat,
    bones: game.bones.length,
    players: game.players.map((player, other) => {
      const { avatar, computer, personality, offline, host, canCover } = sitters[other] ?? someone;
      return {
        name: player.name,
        avatar,
        tiles: player.hand.length,
        held: game.result ? biggestFirst(player.hand) : [],
        line: player.line,
        penny: player.penny,
        total: player.total,
        saidWalking: player.saidWalking,
        canCallOut: canCallOut(game, other, seat),
        computer,
        personality,
        offline,
        host,
        canCover,
      };
    }),
    hand: biggestFirst(game.players[seat].hand).map((tile) => ({
      tile,
      lines: linesFor(game, seat, tile),
    })),
    canDraw: canDraw(game, seat),
    canPass: canPass(game, seat),
    canTakeBack: canTakeBack(game, seat),
    canSayWalking: canSayWalking(game, seat),
    events: game.events,
    offer: offerFor(game, seat),
    result: game.result,
    nextDouble: game.result && !gameOver ? unplayedDoubles(game)[0] : null,
    winners: gameOver ? lowest(game.players.map((player) => player.total)) : null,
  };
}
