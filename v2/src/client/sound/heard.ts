// Which sounds to play when the screen changes (docs/design/sound.md §4).

import { type GameEvent, isDouble } from "../../game/game";
import { BIG } from "../../game/reactions";
import type { View } from "../../game/view";
import type { Screen, SeatInfo } from "../../server/messages";
import { movesIn } from "../sayings";
import type { Effect } from "./effects";

/** Everything that happened between two screens, in order. Nothing, if a page just opened. */
export function heard(before: Screen | null, after: Screen): Effect[] {
  if (before?.type === "waitingRoom") {
    if (after.type === "waitingRoom") return comingAndGoing(before.seats, after.seats);
    if (after.type === "table") return roundStart(after.view);
  }
  if (before?.type === "table" && after.type === "table") return atTable(before.view, after.view);
  return [];
}

const roundStart = ({ turn, seat }: View): Effect[] =>
  turn === seat ? ["roundStart", "yourTurn"] : ["roundStart"];

function atTable(before: View, after: View): Effect[] {
  if (after.round !== before.round) return roundStart(after);
  const { events, players, result, seat, turn } = after;
  const sounds: Effect[] = [];
  for (let at = before.events.length; at < events.length; at++) {
    const sound = soundOf(events[at]);
    if (sound) sounds.push(sound);
    if (shedsALot(events, at)) sounds.push("sheddingBig");
  }

  const pennies = (view: View) => view.players.filter(({ penny }) => penny).length;
  if (pennies(after) > pennies(before)) sounds.push("pennyOn");
  if (pennies(after) < pennies(before)) sounds.push("pennyOff");
  sounds.push(...awayChanges(before.players, players));

  if (result && !before.result) sounds.push(ending(after));
  else if (turn === seat && before.turn !== seat) sounds.push("yourTurn");
  return sounds;
}

/** Whether this event is the second tile of a big turn: a double, and then one that follows it. */
function shedsALot(events: GameEvent[], at: number): boolean {
  const [last, double] = [events[at], movesIn(events.slice(0, at)).at(-1)];
  return (
    last.type === "played" &&
    double?.type === "played" &&
    double.seat === last.seat &&
    isDouble(double.tile) &&
    [...double.tile, ...last.tile].reduce((sum, pips) => sum + pips, 0) >= BIG
  );
}

function soundOf(event: GameEvent): Effect | null {
  switch (event.type) {
    case "started":
      return "placeDouble";
    case "played":
      return isDouble(event.tile) ? "placeDouble" : "placeTile";
    case "playedElsewhere":
      return event.couldPlayOwn ? "couldPlayOwn" : null;
    case "drew":
      return "draw";
    case "passed":
      return "pass";
    case "tookBack":
      return "takeBack";
    case "saidWalking":
      return "walking";
    case "calledOut":
      return event.right ? "caught" : "wrongCall";
    case "tookOver":
      return "sitDown";
    case "computerPlaying":
      return "computerPlays";
    default:
      return null;
  }
}

function ending({ players, result, seat, winners }: View): Effect {
  if (winners) return winners.includes(seat) ? "gameWon" : "gameOver";
  if (players.every(({ tiles }) => tiles > 0)) return "roundBlocked";
  return result!.winners.includes(seat) ? "roundWon" : "roundOver";
}

const comingAndGoing = (before: SeatInfo[], after: SeatInfo[]): Effect[] => {
  if (after.length > before.length) return ["sitDown"];
  if (after.length < before.length) return ["dropOut"];
  return awayChanges(before, after);
};

type Seated = Pick<SeatInfo, "offline" | "computer" | "personality">;

/** Someone who dropped out is still away while a computer fills in for them. */
const isAway = ({ offline, computer, personality }: Seated) => offline || (computer && !personality);

/** Only a count, because seats can change places in the waiting room. */
function awayChanges(before: Seated[], after: Seated[]): Effect[] {
  const [was, is] = [before, after].map((seats) => seats.filter(isAway).length);
  if (is > was) return ["dropOut"];
  return is < was ? ["comeBack"] : [];
}
