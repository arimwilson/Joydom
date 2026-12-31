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

1. When a round ends, show the tiles everyone was left holding, on the scores. That's
   where the points come from, and there's more room there than at the table.
1. Play a round with immediate family over the Christmas break. The question to
   answer is whether it's fun.
   - Watch whether anyone is confused about what to do. If so, bring back a line of
     help under "Your turn", such as "Nothing fits".
1. Play a game with extended family at a time chosen in advance.
1. Get the game into the app store. This comes once it follows all the rules, is
   fun in a real family round, and is visually impressive.

## Archive

- Mockups of live games in the Lines layout, on a phone and on a desktop. Approved
  2026-12-28. What they settled is in [live-games.md](../design/live-games.md),
  which links to them. Nothing playable has shipped yet.
- Live games that follow all of Joyce's rules, including invite links, the waiting
  room, rejoining, "Walking", and the updated rules page. 2.0 starts out at
  joycedominoes.ariwilson.com, until the owner decides what to do with it. Today's game
  stays at joydominoes.web.app. Design: [live-games.md](../design/live-games.md).
- Dragging tiles, arranging your hand, and first-game tips. Design:
  [hand.md](../design/hand.md). Also the new look for every screen, in one theme for now.
  Design: [style.md](../design/style.md).
- Avatars and reactions. Design: [reactions.md](../design/reactions.md).
- Computer personalities: kind, sneaky, forgetful, and difficult. Design:
  [computers.md](../design/computers.md).
- Both themes in full, with scenery for each, and the pinwheel layout. Design:
  [themes.md](../design/themes.md).
- Music and sound effects, all made in code. Design: [sound.md](../design/sound.md).
