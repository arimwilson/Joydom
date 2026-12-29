# Todo

This file is the ordered list of next steps for Joyce Dominoes 2.0, plus the
record of which major features have shipped.

How to read it:

- **Next** is in priority order. The first item is the next thing to pick up. An
  item stays there until a PR completes it or a decision drops it. Dropping an
  item with a one-line reason is a valid way to close it.
- **Archive** is the record of what has shipped or been deliberately dropped,
  oldest first. For how anything works today, `docs/design/` is authoritative,
  not this file.
- Every PR checks this file in both directions: move the item it completes from
  Next to Archive, with a pointer to the PR or design doc, and add any next step
  the work turned up to Next at the right priority. Do this in the PR that does
  the work, so `main` never claims unshipped work is done.

What each item has to do for players is in [requirements.md](../requirements.md).

## Next

1. Mockups of live games in the Lines layout, with four players, on a phone and
   on a desktop: your turn, the waiting room, and the scores between rounds.
   Building starts once they're approved.
1. Live games that follow all of Joyce's rules, including invite links, the
   waiting room, rejoining, and "Walking". Update the rules page to say that you
   can play a tile you just drew. Design: [live-games.md](../design/live-games.md).
   - 2.0 starts out at joycedominoes.ariwilson.com, until the owner decides what to
     do with it. Today's game stays at joydominoes.web.app.
1. Play a round with immediate family over the Christmas break. The question to
   answer is whether it's fun.
1. Reactions, avatars, and computer personalities. Also dragging tiles, arranging
   your hand, and first-game tips.
1. Both themes in full, with music and sound effects, and the pinwheel layout,
   where doubles sit crosswise to the tiles around them. The goal is for the game
   to be visually impressive.
1. Play a game with extended family at a time chosen in advance.
1. Get the game into the app store. This comes once it follows all the rules, is
   fun in a real family round, and is visually impressive.

## Archive

Nothing has shipped yet.
