const second = 1_000;
const minute = 60 * second;

/** Every wait in a live game (§3), in milliseconds. Tests shorten them. */
export const times = {
  /** After a person's play, this is also their time to take it back. */
  computerMoves: 2 * second,
  /** After someone might have forgotten to say "Walking". It's also their time to say it late. */
  computerCallsOut: 4 * second,
  /** At least this long after something happens, and up to three times as long. */
  computerReacts: 1 * second,
  /** How often the browser says "still here". */
  stillHere: 10 * second,
  /** A silent browser counts as disconnected. */
  silent: 25 * second,
  /** "Let the computer play" appears. */
  offerComputer: 1 * minute,
  hostingPasses: 1 * minute,
  /** Reactions that one person sends faster than this are ignored. */
  betweenReactions: 180,
  /** The game is deleted, counting from the last thing anyone did. */
  deleted: 7 * 24 * 60 * minute,
};

export type Times = typeof times;
