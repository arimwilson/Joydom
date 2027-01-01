// What the browser and the server say to each other (§3).

import type { Action, Tile } from "../game/game";
import { REACTIONS, type Reaction } from "../game/reactions";
import { AVATARS, type Avatar, PERSONALITIES, type Personality, type View } from "../game/view";

export type Length = "quick" | "full";

export const THEMES = ["christmas", "july"] as const;
export type Theme = (typeof THEMES)[number];

export const MAX_SEATS = 8;
export const MAX_NAME = 20;
/** What you're called in a one-tap game until you type a name (§6): to others, and to yourself. */
export const NO_NAME = "Player 1";
export const YOU = "You";

export type Message =
  /** The first message on every connection. The key is this browser's, if it has one. */
  | { type: "hello"; key: string | null }
  // Without a seat. If there's no room, joining saves you a seat in the next game. If you don't
  // pick an avatar, you get one that's free.
  | { type: "join"; name: string; avatar?: Avatar }
  | { type: "comeBack"; seat: string }
  | { type: "takeOver"; seat: string; name: string; avatar?: Avatar }
  // In the waiting room. Only `setName` can come from someone who isn't the host.
  | { type: "setName"; name: string; avatar?: Avatar }
  | { type: "addComputer" }
  | { type: "setPersonality"; seat: string; personality: Personality }
  | { type: "remove"; seat: string }
  | { type: "moveSeat"; seat: string; by: 1 | -1 }
  | { type: "setLength"; length: Length }
  | { type: "setTheme"; theme: Theme }
  | { type: "start" }
  // At the table
  | Action
  | { type: "letComputerPlay"; seat: number }
  | { type: "playAgain" }
  | { type: "leave" }
  /** It goes to everyone at the table, and changes nothing. */
  | { type: "react"; reaction: Reaction };

/** What the server sends after every change: the screen to show, all of it, every time. */
export interface Update {
  screen: Screen;
  /** Only in reply to your message: why it wasn't allowed, or null if it was. */
  refused?: string | null;
  /** This browser's key, in reply to hello. It's what proves which seat is yours. */
  key?: string;
}

/** Someone at your table reacted. It isn't saved, so it comes only once. */
export interface Reacted {
  seat: number;
  reaction: Reaction;
}

export type Screen =
  | JoinScreen
  | WaitingRoomScreen
  /** `game` tells a rematch at the same link from the game before it. */
  | { type: "table"; game: number; view: View; theme: Theme }
  /** The host removed you. */
  | { type: "removed" }
  | { type: "noGame"; oldVersion: boolean };

export interface SeatInfo {
  name: string;
  avatar: Avatar;
  host: boolean;
  computer: boolean;
  personality: Personality | null;
  offline: boolean;
}

/** All that people without a seat are told: the names, and which seats are free (§5). */
export interface JoinScreen {
  type: "join";
  theme: Theme;
  started: boolean;
  seats: SeatInfo[];
  /** Your name, once you're waiting for the next game. */
  waitingAs: string | null;
}

export interface WaitingRoomScreen {
  type: "waitingRoom";
  theme: Theme;
  seat: number;
  seats: SeatInfo[];
  length: Length;
}

/** Checks the shape of a message, field by field. Null means it isn't one of ours. */
export function parseMessage(data: unknown): Message | null {
  if (typeof data !== "string" || data.length > 500) return null;
  let message: Record<string, unknown>;
  try {
    message = Object(JSON.parse(data));
  } catch {
    return null;
  }
  const { type, key, name, avatar, personality, seat, by, length, theme, tile, line, reaction } =
    message;
  if (avatar !== undefined && !isAvatar(avatar)) return null;
  switch (type) {
    case "hello":
      return key === null || isText(key) ? { type, key } : null;
    case "join":
    case "setName":
      return isText(name) ? { type, name: tidy(name), avatar } : null;
    case "comeBack":
    case "remove":
      return isText(seat) ? { type, seat } : null;
    case "takeOver":
      return isText(seat) && isText(name) ? { type, seat, name: tidy(name), avatar } : null;
    case "setPersonality":
      return isText(seat) && isPersonality(personality) ? { type, seat, personality } : null;
    case "moveSeat":
      return isText(seat) && (by === 1 || by === -1) ? { type, seat, by } : null;
    case "setLength":
      return length === "quick" || length === "full" ? { type, length } : null;
    case "setTheme":
      return isTheme(theme) ? { type, theme } : null;
    case "play":
      return isTile(tile) && isSeat(line) ? { type, tile, line } : null;
    case "callOut":
    case "letComputerPlay":
      return isSeat(seat) ? { type, seat } : null;
    case "react":
      return isReaction(reaction) ? { type, reaction } : null;
    case "addComputer":
    case "start":
    case "draw":
    case "pass":
    case "takeBack":
    case "sayWalking":
    case "nextRound":
    case "playAgain":
    case "leave":
      return { type };
    default:
      return null;
  }
}

const isText = (value: unknown): value is string => typeof value === "string";

export const isAvatar = (value: unknown): value is Avatar => AVATARS.includes(value as Avatar);

export const isTheme = (value: unknown): value is Theme => THEMES.includes(value as Theme);

const isPersonality = (value: unknown): value is Personality =>
  PERSONALITIES.includes(value as Personality);

export const isReaction = (value: unknown): value is Reaction => REACTIONS.includes(value as Reaction);

const isWhole = (value: unknown, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;

const isSeat = (value: unknown): value is number => isWhole(value, MAX_SEATS - 1);

const isTile = (value: unknown): value is Tile =>
  Array.isArray(value) && value.length === 2 && value.every((n) => isWhole(n, 9));

/** A name as people see it, so that two names that look the same are the same. */
export const tidy = (name: string) =>
  name.normalize("NFKC").replace(/[\p{C}\p{DI}\u2800]/gu, "").replace(/\s+/g, " ").trim();
