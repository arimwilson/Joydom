// A game as readable text, for debugging. It shows every hand, so never send it to a player (§5).

import { type Action, type Game, type Outcome, isDouble, lineEnd, linesFor } from "./game";
import { viewFor } from "./view";

/** The start of a round: what it took to find a starting double, and everyone's hand. */
export function describeRound(game: Game): string {
  const text = [`Round ${game.startingDoubles.length} of ${game.rounds}`];
  for (const event of game.events) {
    if (event.type === "drew") {
      text.push(`${game.players[event.seat].name} draws, because nobody can start`);
    }
  }
  const hands = game.players.map((_, seat) => row(game, seat, "is dealt"));
  return ["", ...text, header(game), ...hands, ""].join("\n");
}

/** One call to `act`: who did what, what came of it, and the table afterward. */
export function describeUpdate(game: Game, seat: number, action: Action, outcome: Outcome): string {
  if ("refused" in outcome) {
    return row(game, seat, `${attempt(game, seat, action)}. Refused: ${outcome.refused}`);
  }
  const next = outcome.game;
  if (action.type === "nextRound") return describeRound(next);
  const update = row(next, seat, attempt(game, seat, action) + result(game, seat, action, next));
  return next.result ? `${update}\n${describeScores(next)}` : update;
}

/** What a player tried to do. */
function attempt(game: Game, seat: number, action: Action): string {
  const name = (other: number) => game.players[other]?.name;
  switch (action.type) {
    case "play":
      if (!game.started && linesFor(game, seat, action.tile).length > 0) {
        return `starts the round with ${action.tile.join("-")}`;
      }
      return `plays ${action.tile.join("-")} on ${action.line === seat ? "own" : `${name(action.line)}'s`} line`;
    case "draw":
      return "draws";
    case "pass":
      return "passes";
    case "takeBack":
      return "takes back";
    case "sayWalking":
      return 'says "Walking"';
    case "callOut":
      return `calls out ${name(action.seat)}`;
    case "nextRound":
      return "starts the next round";
  }
}

/** What came of it, found by comparing the game before and after. */
function result(game: Game, seat: number, action: Action, next: Game): string {
  const gained = (player: number) => {
    const before = game.players[player].hand.map(String);
    const tiles = next.players[player].hand.filter((tile) => !before.includes(String(tile)));
    return tiles.map((tile) => tile.join("-")).join(" ") || "nothing";
  };
  const stillTheirTurn = next.turn.seat === seat;
  const notes: string[] = [];
  let tiles = "";

  const wentOut = next.players[seat].hand.length === 0;
  if (action.type === "play" && isDouble(action.tile) && !wentOut) {
    notes.push(stillTheirTurn && !next.result ? "has to follow it" : "can't follow it");
  }
  if (action.type === "draw") {
    tiles = ` ${gained(seat)}`;
    if (!stillTheirTurn) notes.push("can't play");
  }
  if (action.type === "takeBack") tiles = ` ${gained(seat)}`;
  if (action.type === "callOut") {
    const event = next.events.at(-1);
    const right = event?.type === "calledOut" && event.right;
    tiles = right ? `: right, they draw ${gained(action.seat)}` : ": wrong";
  }

  const penny = next.players[seat].penny;
  if (penny !== game.players[seat].penny) notes.push(penny ? "gets a penny" : "loses their penny");
  for (const event of next.events.slice(game.events.length)) {
    if (event.type === "playedElsewhere") {
      notes.push(event.couldPlayOwn ? "could play on own" : "can't play on own");
    }
  }
  return [tiles, ...notes].join(", ");
}

function describeScores(game: Game): string {
  const { players, result } = game;
  const names = (seats: number[]) => seats.map((seat) => players[seat].name).join(" and ");
  const wentOut = players.findIndex(({ hand }) => hand.length === 0);
  const { winners } = viewFor(game, 0);
  return [
    "",
    wentOut < 0
      ? `Round over: nobody can play, and ${names(result!.winners)} had the fewest pips`
      : `Round over: ${players[wentOut].name} went out`,
    ...players.map(({ name, total }, seat) => `  ${name}  +${result!.points[seat]}, total ${total}`),
    ...(winners ? [`Game over: ${names(winners)} won`] : []),
  ].join("\n");
}

// Columns

const header = (game: Game) => columns(game, "", "", "Line ends", "Bones", "Hand");

function row(game: Game, seat: number, what: string): string {
  const { name } = game.players[seat];
  const ends = game.players.map(({ penny }, line) => `${game.started ? lineEnd(game, line) : "-"}${penny ? "¢" : " "}`);
  const hand = viewFor(game, seat).hand.map(({ tile }) => tile.join("-"));
  return columns(game, name, what, ends.join(" "), String(game.bones.length), hand.join(" "));
}

function columns(game: Game, name: string, what: string, ends: string, bones: string, hand: string) {
  const nameWidth = Math.max(...game.players.map((player) => player.name.length));
  const endsWidth = Math.max("Line ends".length, game.players.length * 3);
  return [name.padEnd(nameWidth), what.padEnd(58), ends.padEnd(endsWidth), bones.padStart(5), hand]
    .join("  ")
    .trimEnd();
}
