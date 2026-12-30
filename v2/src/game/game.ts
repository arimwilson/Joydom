// Joyce's rules. R1 to R15 are the rule numbers in docs/design/live-games.md §4.

/** In a hand, the bigger number is first. On a line, the side nearer the start is. */
export type Tile = [number, number];

/** Returns a number from 0 up to but not including 1, like Math.random. */
export type Random = () => number;

export interface Player {
  name: string;
  hand: Tile[];
  /** The tiles after the starting double. */
  line: Tile[];
  penny: boolean;
  total: number;
  saidWalking: boolean;
  /** Seats that have called this player out since their last turn. */
  calledBy: number[];
}

export interface Turn {
  seat: number;
  /** The line each tile went on. If the turn is still going, the last was a double to follow. */
  plays: number[];
  pennyBefore: boolean;
}

/** Everyone sees every event, so a tile belongs in one only once it's been played. */
export type GameEvent =
  | { type: "started"; seat: number; tile: Tile }
  | { type: "played"; seat: number; tile: Tile; line: number }
  | { type: "couldNotFollow"; seat: number }
  | { type: "playedElsewhere"; seat: number; couldPlayOwn: boolean }
  | { type: "drew"; seat: number }
  | { type: "couldNotPlay"; seat: number }
  | { type: "passed"; seat: number }
  | { type: "tookBack"; seat: number }
  | { type: "saidWalking"; seat: number }
  | { type: "calledOut"; seat: number; by: number; right: boolean; drew: number }
  // The rules never make these. The server adds them when someone new plays a seat (§6).
  | { type: "cameBack"; seat: number }
  | { type: "tookOver"; seat: number; from: string }
  | { type: "computerPlaying"; seat: number };

export interface RoundResult {
  winners: number[];
  /** Points each seat picked up. */
  points: number[];
}

export interface Game {
  rounds: number;
  /** One for each round so far. The last is this round's. */
  startingDoubles: number[];
  /** Whether this round's starting double is on the table yet. */
  started: boolean;
  players: Player[];
  bones: Tile[];
  turn: Turn;
  /** The turn before this one, until the current player moves. */
  lastTurn: Turn | null;
  /** This round's events, oldest first. */
  events: GameEvent[];
  /** Set once the round is over. */
  result: RoundResult | null;
}

export type Action =
  | { type: "play"; tile: Tile; line: number }
  | { type: "draw" }
  | { type: "pass" }
  | { type: "takeBack" }
  | { type: "sayWalking" }
  | { type: "callOut"; seat: number }
  | { type: "nextRound" };

export type Outcome = { game: Game } | { refused: string };

export function newGame(names: string[], length: "quick" | "full", random: Random): Game {
  const game: Game = {
    rounds: length === "quick" ? 3 : 10,
    startingDoubles: [],
    started: false,
    players: names.map((name) => newPlayer(name, 0, [])),
    bones: [],
    turn: { seat: 0, plays: [], pennyBefore: false },
    lastTurn: null,
    events: [],
    result: null,
  };
  startRound(game, random);
  return game;
}

const newPlayer = (name: string, total: number, hand: Tile[]): Player => ({
  name,
  total,
  hand,
  line: [],
  penny: false,
  saidWalking: false,
  calledBy: [],
});

/** The game after an action, or the reason it was refused. The game passed in never changes. */
export function act(game: Game, seat: number, action: Action, random: Random): Outcome {
  const next = structuredClone(game);
  const refused = apply(next, seat, action, random);
  if (refused) return { refused };
  endIfBlocked(next);
  return { game: next };
}

/** Changes the game, or returns why it can't. */
function apply(game: Game, seat: number, action: Action, random: Random): string | void {
  if (action.type === "nextRound") {
    if (!game.result) return "This round isn't over";
    if (isGameOver(game)) return "The game is over";
    return startRound(game, random);
  }
  if (game.result) return "The round is over";

  switch (action.type) {
    case "play":
      return play(game, seat, action.tile, action.line);
    case "draw":
      return draw(game, seat);
    case "pass":
      return pass(game, seat);
    case "takeBack":
      return takeBack(game, seat);
    case "sayWalking":
      return sayWalking(game, seat);
    case "callOut":
      return callOut(game, action.seat, seat);
  }
}

// Questions about a game

export const isGameOver = (game: Game) =>
  game.result !== null && game.startingDoubles.length === game.rounds;

/** The doubles that haven't started a round, highest first (R2). */
export const unplayedDoubles = (game: Game) =>
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0].filter((n) => !game.startingDoubles.includes(n));

/** The double this round aimed for, whether or not anyone had it (R2). */
export const aimedDouble = ({ startingDoubles, ...game }: Game) =>
  unplayedDoubles({ ...game, startingDoubles: startingDoubles.slice(0, -1) })[0];

/** The lines this player can put this tile on right now (R3, R4, R5). */
export function linesFor(game: Game, seat: number, tile: Tile): number[] {
  if (game.result || game.turn.seat !== seat) return [];
  if (!game.started) {
    // It heads every line, so it can be placed on any of them.
    return isDoubleOf(tile, game.startingDoubles.at(-1)!) ? game.players.map((_, line) => line) : [];
  }
  const doubleToFollow = game.turn.plays.at(-1);
  return game.players.flatMap((player, line) => {
    const open =
      doubleToFollow === undefined ? line === seat || player.penny : line === doubleToFollow;
    return open && tile.includes(lineEnd(game, line)) ? [line] : [];
  });
}

export const canDraw = (game: Game, seat: number) => isStuck(game, seat) && game.bones.length > 0;

export const canPass = (game: Game, seat: number) => isStuck(game, seat) && game.bones.length === 0;

export const canTakeBack = (game: Game, seat: number) =>
  !game.result && turnToTakeBack(game, seat) !== undefined;

/** Walking, and hasn't said so yet (R10). Only this player may be told. */
export function canSayWalking(game: Game, seat: number): boolean {
  return mightBeWalking(game, seat) && fitsOwnLine(game, seat);
}

/** Whether `by` can call `seat` out, right or wrong (R11). Uses only what everyone can see. */
export function canCallOut(game: Game, seat: number, by: number): boolean {
  return seat !== by && mightBeWalking(game, seat) && !game.players[seat].calledBy.includes(by);
}

/** Between turns with one tile and no penny, and hasn't said "Walking". Everyone can see this. */
export const mightBeWalking = (game: Game, seat: number) =>
  !game.result && game.turn.seat !== seat && hasOneLeft(game.players[seat]);

/** The same, whether or not it's their turn. */
export const hasOneLeft = ({ hand, penny, saidWalking }: Player) =>
  hand.length === 1 && !penny && !saidWalking;

export const isDouble = ([a, b]: Tile) => a === b;

const isDoubleOf = ([a, b]: Tile, number: number) => a === number && b === number;

export const lineEnd = (game: Game, line: number) =>
  game.players[line].line.at(-1)?.[1] ?? game.startingDoubles.at(-1)!;

/** A tile the way it lies on a line that ends in this number. */
export const turnedToFit = ([a, b]: Tile, end: number): Tile => (a === end ? [a, b] : [b, a]);

const fitsOwnLine = (game: Game, seat: number) =>
  game.players[seat].hand.some((tile) => tile.includes(lineEnd(game, seat)));

const canPlay = (game: Game, seat: number) =>
  game.players[seat].hand.some((tile) => linesFor(game, seat, tile).length > 0);

const isStuck = (game: Game, seat: number) =>
  !game.result && game.turn.seat === seat && !canPlay(game, seat);

/** The turn holding this player's last tile, if they can still take it back (R12). */
const turnToTakeBack = (game: Game, seat: number) =>
  [game.turn, game.lastTurn].find((turn) => turn?.seat === seat && turn.plays.length > 0);

// Rounds

function startRound(game: Game, random: Random) {
  const tiles = shuffledTiles(random);
  const count = game.players.length;
  const handSize = count <= 4 ? 9 : count <= 6 ? 8 : 6;
  const players = game.players.map(({ name, total }) =>
    newPlayer(name, total, tiles.splice(0, handSize)),
  );
  game.players = players;
  game.bones = tiles;
  game.events = [];
  game.result = null;
  game.lastTurn = null;

  let start = findStart(game);
  while (!start) {
    // R2. When bones run short, the lowest totals draw. Sorting keeps ties in seat order.
    const byTotal = players.toSorted((a, b) => a.total - b.total);
    for (const player of byTotal.slice(0, game.bones.length)) {
      drawBones(game, player, 1);
      game.events.push({ type: "drew", seat: players.indexOf(player) });
    }
    start = findStart(game);
  }

  game.startingDoubles.push(start.double);
  game.started = false;
  startTurn(game, start.seat);
}

function shuffledTiles(random: Random): Tile[] {
  const tiles: Tile[] = [];
  for (let high = 0; high <= 9; high++) {
    for (let low = 0; low <= high; low++) tiles.push([high, low]);
  }
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  return tiles;
}

/** The highest unplayed double in anyone's hand, and who holds it (R2). */
function findStart(game: Game): { seat: number; double: number } | undefined {
  for (const double of unplayedDoubles(game)) {
    const seat = game.players.findIndex(({ hand }) => hand.some((tile) => isDoubleOf(tile, double)));
    if (seat >= 0) return { seat, double };
  }
}

/** Ends the round if nobody will ever be able to play again (R13). */
function endIfBlocked(game: Game) {
  if (game.result || game.bones.length > 0) return;
  const held = game.players.flatMap(({ hand }) => hand.flat());
  const someoneFits = game.players.some((_, line) => held.includes(lineEnd(game, line)));
  if (!someoneFits) endRound(game);
}

/** Scores the round (R14). Without a winner, it was blocked. */
function endRound(game: Game, winner?: number) {
  const points = game.players.map(({ hand }) => hand.flat().reduce((sum, n) => sum + n, 0));
  game.players.forEach((player, seat) => (player.total += points[seat]));
  game.result = { winners: winner === undefined ? lowest(points) : [winner], points };
}

/** The seats with the lowest score. A tie is shared (R14, R15). */
export const lowest = (scores: number[]) =>
  scores.flatMap((score, seat) => (score === Math.min(...scores) ? [seat] : []));

// Turns

const seatAfter = (game: Game, seat: number) => (seat + 1) % game.players.length;

function startTurn(game: Game, seat: number) {
  game.turn = { seat, plays: [], pennyBefore: game.players[seat].penny };
}

function endTurn(game: Game) {
  const { seat, plays } = game.turn;
  const player = game.players[seat];
  const line = plays.at(-1);
  // A turn that ends on a double left it without a follow.
  const unfollowed = line !== undefined && isDouble(game.players[line].line.at(-1)!);
  const couldPlayOwn = fitsOwnLine(game, seat);

  // R8
  if (line === seat && !unfollowed) player.penny = false;
  else if (!couldPlayOwn) player.penny = true;

  // R9
  if (line === seat && unfollowed) {
    game.events.push({ type: "couldNotFollow", seat });
  } else if (line !== undefined && line !== seat) {
    game.events.push({ type: "playedElsewhere", seat, couldPlayOwn });
  }

  player.saidWalking = false;
  player.calledBy = [];
  game.lastTurn = game.turn;
  startTurn(game, seatAfter(game, seat));
}

// Actions. Each changes the game, or returns why it can't.

function play(game: Game, seat: number, tile: Tile, line: number): string | void {
  if (game.turn.seat !== seat) return "It's not your turn";
  const { hand } = game.players[seat];
  const index = hand.findIndex(([high, low]) => high === tile[0] && low === tile[1]);
  if (index < 0) return "You don't have that tile";
  if (!linesFor(game, seat, tile).includes(line)) {
    if (!game.started) return "You have to start with your double";
    return game.turn.plays.length > 0
      ? "You have to follow your double"
      : "That tile doesn't fit there";
  }

  hand.splice(index, 1);
  if (!game.started) return playStartingDouble(game, seat, tile);

  const placed = turnedToFit(tile, lineEnd(game, line));
  game.players[line].line.push(placed);
  game.turn.plays.push(line);
  game.lastTurn = null;
  game.events.push({ type: "played", seat, tile: placed, line });

  if (hand.length === 0) return endRound(game, seat);
  const mustFollow = isDouble(tile) && canPlay(game, seat);
  if (!mustFollow) endTurn(game);
}

/** R3. Without a follow, the turn ends with no draw and no penny. It can't be taken back. */
function playStartingDouble(game: Game, seat: number, tile: Tile) {
  game.started = true;
  game.events.push({ type: "started", seat, tile });
  if (fitsOwnLine(game, seat)) return;
  game.events.push({ type: "couldNotFollow", seat });
  game.lastTurn = game.turn;
  startTurn(game, seatAfter(game, seat));
}

function draw(game: Game, seat: number): string | void {
  if (game.turn.seat !== seat) return "It's not your turn";
  if (canPlay(game, seat)) return "You can play, so you can't draw";
  if (game.bones.length === 0) return "There are no bones left";

  drawBones(game, game.players[seat], 1);
  game.lastTurn = null;
  game.events.push({ type: "drew", seat });
  if (canPlay(game, seat)) return;
  game.events.push({ type: "couldNotPlay", seat });
  endTurn(game);
}

function pass(game: Game, seat: number): string | void {
  if (game.turn.seat !== seat) return "It's not your turn";
  if (!canPass(game, seat)) return "You can't pass";
  game.events.push({ type: "passed", seat });
  endTurn(game);
}

function takeBack(game: Game, seat: number): string | void {
  const turn = turnToTakeBack(game, seat);
  if (!turn) {
    return game.turn.seat === seat || game.lastTurn?.seat === seat
      ? "You can't take that back"
      : `Too late, ${game.players[seatAfter(game, seat)].name} already moved`;
  }

  const player = game.players[seat];
  const [a, b] = game.players[turn.plays.pop()!].line.pop()!;
  player.hand.push(a > b ? [a, b] : [b, a]);
  player.penny = turn.pennyBefore;
  player.saidWalking = false;
  game.turn = turn;
  game.lastTurn = null;
  game.events.push({ type: "tookBack", seat });
}

function sayWalking(game: Game, seat: number): string | void {
  if (!canSayWalking(game, seat)) return "You can't say \"Walking\" now";
  game.players[seat].saidWalking = true;
  game.events.push({ type: "saidWalking", seat });
}

function callOut(game: Game, seat: number, by: number): string | void {
  const suspect = game.players[seat];
  if (!canCallOut(game, seat, by)) return `You can't call out ${suspect.name} now`;

  const right = canSayWalking(game, seat);
  const drew = right ? drawBones(game, suspect, 2) : 0;
  suspect.calledBy.push(by);
  // R12. Once you've been called out, your play stays.
  if (game.lastTurn?.seat === seat) game.lastTurn.plays = [];
  game.events.push({ type: "calledOut", seat, by, right, drew });
}

/** Moves up to `count` bones to a hand, and returns how many there were. */
function drawBones(game: Game, player: Player, count: number): number {
  const drawn = game.bones.splice(0, count);
  player.hand.push(...drawn);
  return drawn.length;
}
