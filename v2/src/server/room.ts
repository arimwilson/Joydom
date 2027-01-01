// One game and everyone in it: who sits where, who's here, and who's the host (§6).
// These are plain functions. The Durable Object in live-game.ts connects and saves them.

import {
  type Action,
  type Game,
  type Random,
  act,
  canCallOut,
  canSayWalking,
  hasOneLeft,
  isGameOver,
  mightBeWalking,
  newGame,
} from "../game/game";
import {
  AVATARS,
  type Avatar,
  PERSONALITIES,
  type Personality,
  type Sitter,
  viewFor,
} from "../game/view";
import { CALLS_OUT, FORGETS, chooseMove } from "./computer";
import {
  type Length,
  MAX_NAME,
  MAX_SEATS,
  type Message,
  NO_NAME,
  type Screen,
  type SeatInfo,
  type Theme,
  YOU,
} from "./messages";
import type { Times } from "./times";

/** Add one when a change to Room or Game means older saved games can't be read. */
export const VERSION = 4;

export interface Seat {
  name: string;
  avatar: Avatar;
  /** The key of the browser that plays this seat. Null for a computer player. */
  key: string | null;
  /** How this computer player acts. Null for a person. */
  personality: Personality | null;
  host: boolean;
  /** When this person disconnected, or null while they're here. */
  goneSince: number | null;
  /** They tapped "Leave game". */
  left: boolean;
  /** A computer is playing for them until they return. */
  covered: boolean;
  /** Whether everyone is offered "Let the computer play" for them. */
  canCover: boolean;
  /**
   * Set from when everyone can see that they might be walking and haven't said so, until their next
   * move. What the computers will do about it is decided once, so that they don't change their minds.
   */
  suspected: {
    /** When they got their chance to say it, or null while they can't. */
    since: number | null;
    /** They're a forgetful computer, and won't say it. */
    forgot: boolean;
    /** The computers that want to call them out. The first one does. */
    callers: number[];
  } | null;
}

export interface Room {
  version: number;
  /** In a game, a seat has the same number here as in the rules. */
  seats: Seat[];
  /** People who sit down in the next game, in the order they came, if they're still here. */
  waiting: { name: string; avatar: Avatar; key: string; here: boolean }[];
  /** Keys of people the host removed, so that their browsers can be told. */
  removed: string[];
  length: Length;
  theme: Theme;
  /** Null in the waiting room. */
  game: Game | null;
  /** How many games have started at this link. Rooms saved before we counted don't have it. */
  games?: number;
  /** When the current turn started. */
  turnSince: number;
  /** When anyone last did anything. */
  changed: number;
}

export const newRoom = (theme: Theme, now: number): Room => ({
  version: VERSION,
  seats: [],
  waiting: [],
  removed: [],
  length: "quick",
  theme,
  game: null,
  turnSince: now,
  changed: now,
});

const newSeat = (name: string, avatar: Avatar, key: string | null): Seat => ({
  name,
  avatar,
  key,
  personality: null,
  host: false,
  goneSince: null,
  left: false,
  covered: false,
  canCover: false,
  suspected: null,
});

/** What we know about someone before they have a seat. */
export interface Newcomer {
  name: string;
  avatar?: Avatar;
}

/** A game against three computers that has already started. The name can be empty. */
export function oneTapRoom(
  theme: Theme,
  you: Newcomer,
  key: string,
  now: number,
  random: Random,
): Room {
  const room = newRoom(theme, now);
  const name = badName(room, you.name) ? NO_NAME : you.name;
  const avatar = you.avatar ?? freeAvatar(room, random);
  room.seats.push({ ...newSeat(name, avatar, key), host: true });
  for (let i = 0; i < 3; i++) addComputer(room, random);
  start(room, now, random);
  return room;
}

// What people do

/** Every message that can change the room. */
export type RoomMessage = Exclude<Message, { type: "hello" | "react" }>;

/** Changes the room, or returns why it can't. `settle` always runs next. */
export function receive(
  room: Room,
  key: string,
  message: RoomMessage,
  now: number,
  random: Random,
): string | void {
  const number = room.seats.findIndex((seat) => seat.key === key);
  const seat = room.seats[number];

  // Which seat you act for comes only from your key, never from the message.
  if (!seat) {
    switch (message.type) {
      case "join":
        return join(room, key, message, random);
      case "comeBack":
        return comeBack(room, key, message.seat);
      case "takeOver":
        return takeOver(room, key, message.seat, message);
      default:
        return "You don't have a seat";
    }
  }

  switch (message.type) {
    case "join":
    case "comeBack":
    case "takeOver":
      return "You already have a seat";
    case "leave":
      seat.left = true;
      return;
    case "setName":
      if (seat.name !== NO_NAME) return "You already have a name";
      return (
        badName(room, message.name) ??
        badAvatar(room, message.avatar, seat) ??
        rename(room, seat, message)
      );
    case "letComputerPlay":
      return letComputerPlay(room, message.seat);
    case "play":
    case "draw":
    case "pass":
    case "takeBack":
    case "sayWalking":
    case "callOut":
      return move(room, number, message, now, random);
  }

  if (!seat.host) return "Only the host can do that";
  if (message.type === "nextRound") return move(room, number, message, now, random);
  if (message.type === "playAgain") return playAgain(room);
  if (room.game) return "The game has already started";
  return arrange(room, message, now, random);
}

/** The host's controls in the waiting room. */
function arrange(
  room: Room,
  message: Extract<
    Message,
    {
      type:
        | "addComputer"
        | "setPersonality"
        | "remove"
        | "moveSeat"
        | "setLength"
        | "setTheme"
        | "start";
    }
  >,
  now: number,
  random: Random,
): string | void {
  if (message.type === "setLength") {
    room.length = message.length;
  } else if (message.type === "setTheme") {
    room.theme = message.theme;
  } else if (message.type === "addComputer") {
    if (room.seats.length >= MAX_SEATS) return "Every seat is taken";
    addComputer(room, random);
  } else if (message.type === "start") {
    if (room.seats.length < 2) return "You need at least two players";
    start(room, now, random);
  } else {
    const from = room.seats.findIndex(({ name }) => name === message.seat);
    const seat = room.seats[from];
    if (!seat) return `${message.seat} already left`;
    if (message.type === "setPersonality") {
      if (seat.key) return `${message.seat} isn't a computer`;
      seat.personality = message.personality;
    } else if (message.type === "remove") {
      if (seat.host) return "You can't remove yourself";
      if (seat.key) room.removed.push(seat.key);
      room.seats.splice(from, 1);
    } else {
      const to = from + message.by;
      if (!room.seats[to]) return `${message.seat} can't move there`;
      [room.seats[from], room.seats[to]] = [room.seats[to], seat];
    }
  }
}

function join(room: Room, key: string, you: Newcomer, random: Random): string | void {
  if (room.waiting.some((person) => person.key === key)) return "You're in the next game";
  const problem = badName(room, you.name) ?? badAvatar(room, you.avatar);
  if (problem) return problem;
  stopWaiting(room, key, you.name);
  const { name, avatar = freeAvatar(room, random) } = you;
  // seatWaiting gives them a seat at once if there's room.
  room.waiting.push({ name, avatar, key, here: true });
}

function comeBack(room: Room, key: string, name: string): string | void {
  const number = room.seats.findIndex((seat) => seat.key && seat.name === name);
  const seat = room.seats[number];
  if (!room.game || !seat) return `${name} doesn't have a seat`;
  if (seat.goneSince === null) return `${name} is already here`;
  // Whoever had this seat is signed out, because their key no longer matches it.
  seat.key = key;
  stopWaiting(room, key, name);
  room.game.events.push({ type: "cameBack", seat: number });
}

function takeOver(room: Room, key: string, computer: string, you: Newcomer): string | void {
  const number = room.seats.findIndex((seat) => !seat.key && seat.name === computer);
  const seat = room.seats[number];
  if (!room.game || !seat) return "Someone already took that seat";
  const problem = badName(room, you.name, key) ?? badAvatar(room, you.avatar, seat);
  if (problem) return problem;
  seat.key = key;
  seat.personality = null;
  // They get their own chance to say "Walking".
  seat.suspected = null;
  stopWaiting(room, key, you.name);
  rename(room, seat, you);
  room.game.events.push({ type: "tookOver", seat: number, from: computer });
}

/** For someone who has a seat now, and for anyone gone whose name they took. */
function stopWaiting(room: Room, key: string, name: string) {
  room.waiting = room.waiting.filter(
    (person) => person.key !== key && !sameName(person.name, name),
  );
}

function rename(room: Room, seat: Seat, { name, avatar }: Newcomer) {
  seat.name = name;
  if (avatar) seat.avatar = avatar;
  if (room.game) room.game.players[room.seats.indexOf(seat)].name = name;
}

/** Why someone can't have this name, or null if they can. */
function badName(room: Room, name: string, key?: string): string | null {
  if (!name) return "Type your name first";
  if (name.length > MAX_NAME) return `Names can be up to ${MAX_NAME} letters`;
  // If you waited, closed the page, and came back some other way, your name is still yours.
  const others = room.waiting.filter((person) => person.here && person.key !== key);
  const taken = [NO_NAME, YOU, ...[...room.seats, ...others].map((person) => person.name)];
  return taken.some((other) => sameName(other, name))
    ? `There's already a ${name}. Try another name.`
    : null;
}

/** Why someone can't have this avatar, or null if they can. They keep it for the seat they get. */
const badAvatar = (room: Room, avatar?: Avatar, seat?: Seat): string | null =>
  room.seats.some((each) => each !== seat && each.avatar === avatar)
    ? "Someone just took that one. Pick another."
    : null;

/** One that nobody with a seat has. There are always some, because there are more than seats. */
function freeAvatar(room: Room, random: Random): Avatar {
  return pick(
    AVATARS.filter((avatar) => !badAvatar(room, avatar)),
    random,
  );
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function letComputerPlay(room: Room, number: number): string | void {
  const seat = room.seats[number];
  if (!room.game || !seat?.canCover) return "They're back, or it's not their turn";
  seat.covered = true;
  room.game.events.push({ type: "computerPlaying", seat: number });
}

/**
 * Its name is the lowest "Computer 1", "Computer 2", and so on that nobody is using. Its personality is
 * one that the fewest others have.
 */
function addComputer(room: Room, random: Random) {
  const others = (personality: Personality) =>
    room.seats.filter((seat) => seat.personality === personality).length;
  const fewest = Math.min(...PERSONALITIES.map(others));
  const personality = pick(PERSONALITIES.filter((each) => others(each) === fewest), random);
  let number = 1;
  while (badName(room, `Computer ${number}`)) number++;
  const seat = newSeat(`Computer ${number}`, freeAvatar(room, random), null);
  room.seats.push({ ...seat, personality });
}

const pick = <T>(choices: readonly T[], random: Random) =>
  choices[Math.floor(random() * choices.length)];

function start(room: Room, now: number, random: Random) {
  room.game = newGame(
    room.seats.map(({ name }) => name),
    room.length,
    random,
  );
  room.games = (room.games ?? 0) + 1;
  room.removed = [];
  room.turnSince = now;
}

function playAgain(room: Room): string | void {
  if (!room.game || !isGameOver(room.game)) return "The game isn't over";
  room.game = null;
  for (const seat of room.seats) seat.covered = false;
}

/** Everything that changes the game itself goes through here, for people and computers. */
function move(
  room: Room,
  number: number,
  action: Action,
  now: number,
  random: Random,
): string | void {
  const { game } = room;
  if (!game) return "The game hasn't started";
  if (action.type === "callOut" && !game.players[action.seat]) return "Nobody sits there";

  const outcome = act(game, number, action, random);
  if ("refused" in outcome) return outcome.refused;
  room.game = outcome.game;
  if (outcome.game.turn.seat !== game.turn.seat || action.type === "nextRound") {
    room.turnSince = now;
  }
}

// What happens by itself

/** Brings the room up to date after anything happens, or once something is due. */
export function settle(
  room: Room,
  connected: Set<string>,
  now: number,
  times: Times,
  random: Random,
) {
  for (const seat of room.seats) {
    if (!seat.key) continue;
    if (connected.has(seat.key)) Object.assign(seat, { goneSince: null, left: false, covered: false });
    else seat.goneSince ??= now;
  }
  for (const person of room.waiting) person.here = connected.has(person.key);

  passHosting(room, now, times);
  // Leaving gives up your seat, except during a game.
  if (!room.game) room.seats = room.seats.filter((seat) => !seat.left);
  seatWaiting(room, random);
  // Someone who just sat down may be the only one here.
  passHosting(room, now, times);

  room.seats.forEach((seat, number) => {
    seat.canCover = offerComputerAt(room, number, times) <= now;
    suspect(room, number, now, random);
    // Computers say it right away, so nobody can catch them, unless they forget.
    if (isComputer(seat) && !seat.suspected?.forgot && room.game && canSayWalking(room.game, number)) {
      move(room, number, { type: "sayWalking" }, now, random);
      seat.suspected = null;
    }
  });
}

/** Notices when someone might have forgotten to say "Walking", and decides which computers mind. */
function suspect({ game, seats }: Room, number: number, now: number, random: Random) {
  const seat = seats[number];
  if (!game || game.result || !hasOneLeft(game.players[number])) seat.suspected = null;
  else if (mightBeWalking(game, number)) {
    seat.suspected ??= {
      since: null,
      forgot: seat.personality === "forgetful" && random() < FORGETS,
      callers: seats.flatMap(({ personality }, other) =>
        other !== number && personality && random() < CALLS_OUT[personality] ? [other] : [],
      ),
    };
  }
  if (!seat.suspected) return;
  // They can't say it while they're gone, or during their own turn. Their turn starts and then ends
  // again if the player before them takes back a play.
  const canSayIt = game?.turn.seat !== number && seat.goneSince === null && seats.some(isHere);
  seat.suspected.since = canSayIt ? (seat.suspected.since ?? now) : null;
}

/** If the host is gone, the next connected person in seat order takes over, if there is one. */
function passHosting(room: Room, now: number, times: Times) {
  const from = room.seats.findIndex((seat) => seat.host);
  if (from >= 0 && hostingPassesAt(room.seats[from], times) > now) return;
  const inOrder = [...room.seats.slice(from + 1), ...room.seats.slice(0, from + 1)];
  const next = inOrder.find(isHere);
  if (!next) return;
  for (const seat of room.seats) seat.host = seat === next;
}

/** In the waiting room, people who were waiting sit down as soon as there's a seat. */
function seatWaiting(room: Room, random: Random) {
  if (room.game) return;
  const next = room.waiting
    .filter((person) => person.here)
    .slice(0, MAX_SEATS - room.seats.length);
  room.waiting = room.waiting.filter((person) => !next.includes(person));
  for (const { name, avatar, key } of next) {
    // Two people who are waiting can want the same one. Whoever came first gets it.
    room.seats.push(newSeat(name, badAvatar(room, avatar) ? freeAvatar(room, random) : avatar, key));
  }
}

/** Calls people out for the computers, and plays for the one whose turn it is, if it's time. */
export function playComputers(room: Room, now: number, times: Times, random: Random) {
  room.seats.forEach((_, number) => {
    const caller = callerOf(room, number);
    if (caller === undefined || callOutAt(room, number, times) > now) return;
    move(room, caller, { type: "callOut", seat: number }, now, random);
    room.changed = now;
  });
  if (!room.game || computerMovesAt(room, times) > now) return;
  const number = room.game.turn.seat;
  const { personality } = room.seats[number];
  move(room, number, chooseMove(viewFor(room.game, number), personality), now, random);
  room.changed = now;
}

// When things are due. Infinity means never.

/** Computers wait while no person is here. */
function computerMovesAt(room: Room, times: Times): number {
  const { game, seats } = room;
  if (!game || game.result || !isComputer(seats[game.turn.seat]) || !seats.some(isHere)) {
    return Infinity;
  }
  // If the next player is about to be called out, their turn can't start first.
  if (callOutAt(room, (game.turn.seat + 1) % seats.length, times) < Infinity) return Infinity;
  return room.changed + times.computerMoves;
}

/** When a computer will call this seat out. */
function callOutAt(room: Room, number: number, times: Times): number {
  const since = room.seats[number].suspected?.since ?? null;
  const called = callerOf(room, number) !== undefined && since !== null;
  return called ? since + times.computerCallsOut : Infinity;
}

/** The computer that will call this seat out, if one will. None does if someone already has. */
function callerOf({ game, seats }: Room, number: number): number | undefined {
  if (!game || !seats.some(isHere) || game.players[number].calledBy.length > 0) return;
  // Someone may have taken over a computer that wanted to.
  return seats[number].suspected?.callers.find(
    (caller) => seats[caller].personality && canCallOut(game, number, caller),
  );
}

function offerComputerAt(room: Room, number: number, times: Times): number {
  const { game, seats, turnSince } = room;
  const { goneSince, covered, left } = seats[number];
  if (!game || game.result || game.turn.seat !== number || goneSince === null || covered) {
    return Infinity;
  }
  return left ? goneSince : Math.max(turnSince, goneSince) + times.offerComputer;
}

function hostingPassesAt({ goneSince, left }: Seat, times: Times): number {
  if (goneSince === null) return Infinity;
  return left ? goneSince : goneSince + times.hostingPasses;
}

export const deletedAt = (room: Room, times: Times) => room.changed + times.deleted;

/** When `settle` or `playComputers` next has something to do. */
export function nextDue(room: Room, now: number, times: Times): number {
  const waits = [
    ...room.seats.map((_, number) => offerComputerAt(room, number, times)),
    ...room.seats.filter((seat) => seat.host).map((host) => hostingPassesAt(host, times)),
    // Anything already due has been handled, or is waiting for someone to connect.
  ].filter((at) => at > now);
  return Math.min(
    computerMovesAt(room, times),
    ...room.seats.map((_, number) => callOutAt(room, number, times)),
    deletedAt(room, times),
    ...waits,
  );
}

export const isHere = (seat: Seat) => seat.key !== null && seat.goneSince === null;

const isComputer = (seat: Seat) => seat.key === null || seat.covered;

// What people see

/** The whole screen for whoever has this key. It's all they're ever sent about the game (§5). */
export function screenFor(room: Room, key: string): Screen {
  if (room.removed.includes(key)) return { type: "removed" };
  const number = room.seats.findIndex((seat) => seat.key === key);
  const seats = room.seats.map(
    ({ name, avatar, key, personality, host, goneSince }): SeatInfo => ({
      name,
      avatar,
      personality,
      host,
      computer: key === null,
      offline: goneSince !== null,
    }),
  );
  if (number < 0) {
    return {
      type: "join",
      theme: room.theme,
      started: room.game !== null,
      seats,
      waitingAs: room.waiting.find((person) => person.key === key)?.name ?? null,
    };
  }
  const unnamed = seats[number].name === NO_NAME;
  if (unnamed) seats[number].name = YOU;
  const { theme, length } = room;
  if (!room.game) return { type: "waitingRoom", theme, seat: number, seats, length };
  const sitters = room.seats.map((seat): Sitter => {
    const computer = isComputer(seat);
    const offline = seat.goneSince !== null && !computer;
    const { avatar, personality, host, canCover } = seat;
    return { avatar, computer, personality, offline, host, canCover };
  });
  const view = viewFor(room.game, number, sitters);
  if (unnamed) view.players[number].name = YOU;
  return { type: "table", game: room.games ?? 0, theme, view };
}
