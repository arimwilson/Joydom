import { test } from "vitest";
import { type Game, type Random, type Tile } from "../src/game/game";
import { type View, viewFor } from "../src/game/view";
import { allowed, deal, id, names, ok, seeded, tilesIn } from "./helpers";

// Plays random allowed moves and checks every position (§12, test 2). A failure names its game.
// To replay just game 123 and see every move: LOG=1 npm test -- -t "game 123:"

const numbers = Array.from({ length: 1000 }, (_, i) => i);

test.each(numbers)("game %i: follows the rules and hides every hand", playGame);

function playGame(number: number) {
  const random = seeded(number);
  let game = deal(names(2 + (number % 7)), number % 2 ? "quick" : "full", random);
  let actions = 0;
  let checkedEvents = 0;

  while (true) {
    const views = game.players.map((_, seat) => viewFor(game, seat));
    checkTiles(game);
    checkTurn(game, views);
    views.forEach((view, seat) => checkTilesSeen(game, view, seat, checkedEvents));
    checkNoHints(game, pick(views, random), random);
    checkOffers(game, views);
    if (views[0].winners) return;

    // Taking back less often than the rest keeps rounds from going around in circles.
    const allowTakeBack = random() < 0.2;
    const choices = views.flatMap((view, seat) =>
      allowed(view)
        .filter((action) => allowTakeBack || action.type !== "takeBack")
        .map((action) => ({ seat, action })),
    );
    if (game.result) choices.push({ seat: 0, action: { type: "nextRound" } });

    const { seat, action } = pick(choices, random);
    const newRound = action.type === "nextRound";
    checkedEvents = newRound ? 0 : game.events.length;
    actions = newRound ? 0 : actions + 1;
    if (actions > 2000) throw new Error("The round never ended");
    game = ok(game, seat, action, random);
  }
}

const pick = <T>(list: T[], random: Random) => list[Math.floor(random() * list.length)];

/** The starting double, once it's on the table. Until then, it's in someone's hand. */
function startingTile(game: Game): Tile[] {
  const double = game.startingDoubles.at(-1)!;
  return game.started ? [[double, double]] : [];
}

/** All 55 tiles exist exactly once. */
function checkTiles(game: Game) {
  const tiles: Tile[] = [
    ...startingTile(game),
    ...game.bones,
    ...game.players.flatMap(({ hand, line }) => [...hand, ...line]),
  ];
  if (tiles.length !== 55 || new Set(tiles.map(id)).size !== 55) {
    throw new Error(`Tiles are missing or repeated: ${tiles.map(id).sort()}`);
  }
}

/** The player whose turn it is can play, draw, or pass, and only one of those. */
function checkTurn(game: Game, views: View[]) {
  if (game.result) return;
  const { hand, canDraw, canPass } = views[game.turn.seat];
  const canPlay = hand.some(({ lines }) => lines.length > 0);
  if ([canPlay, canDraw, canPass].filter(Boolean).length !== 1) {
    throw new Error(`Seat ${game.turn.seat} should have exactly one of play, draw, or pass`);
  }
}

/**
 * Every tile in a view is in that player's hand, on a line, or in an event about a played tile.
 * Once the round is over, everyone sees every hand.
 */
function checkTilesSeen(game: Game, view: View, seat: number, checkedEvents: number) {
  const events = view.events.slice(checkedEvents);
  const known = new Set(
    [
      ...startingTile(game),
      ...game.players[seat].hand,
      ...(game.result ? game.players.flatMap(({ hand }) => hand) : []),
      ...game.players.flatMap(({ line }) => line),
      ...events.flatMap((e) => (e.type === "played" ? [e.tile] : [])),
    ].map(id),
  );
  for (const tile of tilesIn({ ...view, events })) {
    if (!known.has(id(tile))) throw new Error(`Seat ${seat} can see ${tile}`);
  }
}

/** Nothing else in a view hints at hidden tiles. Shuffling them doesn't change a thing in it. */
function checkNoHints(game: Game, view: View, random: Random) {
  const { seat } = view;
  const seen = (i: number) => i === seat || game.result !== null;
  const hidden = [
    ...game.bones,
    ...game.players.flatMap(({ hand }, i) => (seen(i) ? [] : hand)),
  ].sort(() => random() - 0.5);
  const players = game.players.map((player, i) =>
    seen(i) ? player : { ...player, hand: hidden.splice(0, player.hand.length) },
  );
  const redealt = viewFor({ ...game, players, bones: hidden }, seat);
  if (JSON.stringify(redealt) !== JSON.stringify(view)) {
    throw new Error(`Seat ${seat}'s view depends on tiles they can't see`);
  }
}

/** An offer about your own tiles is only for you. Everyone is told about anything else. */
function checkOffers({ events }: Game, views: View[]) {
  const offers = views.map(({ offer }) => offer);
  const owner = offers.findIndex((offer) => offer?.about === "opened" || offer?.about === "blocked");
  if (owner < 0) {
    if (new Set(offers.map((offer) => `${offer?.about} ${offer?.seat}`)).size !== 1) {
      throw new Error("Something everyone can see was offered only to some");
    }
    return;
  }
  const event = events[offers[owner]!.event];
  if (event.type !== "played" || event.line !== owner || event.seat === owner) {
    throw new Error(`Seat ${owner} was offered a reaction to something else`);
  }
  // The others may be offered something about the points on those tiles, and nothing more.
  if (offers.some((offer, seat) => seat !== owner && offer && offer.about !== "shed")) {
    throw new Error(`Someone else was told about seat ${owner}'s line`);
  }
}
