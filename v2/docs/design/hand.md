# Your hand: dragging, arranging, and tips

**Date:** 2026-12-29
**Status:** Approved in advance by the owner.
**From:** todo.md's "Reactions, avatars, and computer personalities" item, which includes
"dragging tiles, arranging your hand, and first-game tips".

## 1. What it is

- Drag a tile from your hand to a line to play it, by touch or with a mouse.
- Drag tiles around your hand to put them in any order.
- Tips that explain the game as you play your first one.

You can also tap a tile, and then tap a line to play it there. All of this is in the browser. The
server doesn't know about dragging, the order of your hand, or tips.

## 2. Decisions

| Decision | Choice | Who | Why |
| --- | --- | --- | --- |
| Drawn tiles | They go in order until you've rearranged your hand, and at the right end after that | owner | You left the others where you want them |
| Taken-back tiles | They return to where they were | owner | |
| How long your order lasts | Through a refresh, until the round ends | owner | |
| Where your order is kept | In the browser | owner | Nobody else should know how you arrange your tiles |
| Dragging | Our own code on pointer events, with no library | design | One set of events covers touch, mouse, and pen, and it's one short file, `drag.ts` |
| Dropping where it doesn't fit | The server refuses it, and the usual message says why | design | There's still one copy of the rules |
| First game | A tip shows once per browser, whenever it first matters | design | If you never walk in your first game, you still need that tip in your second |

## 3. Dragging

**Tap, drag, or scroll?** All three start with the same touch.

| What you do | What happens |
| --- | --- |
| Touch a tile and let go | A tap. It picks the tile, as before |
| Touch a tile and move more than 8 pixels (4 with a mouse) | A drag. The tap is canceled |
| Touch anywhere else and move | The page or the lines scroll, as before |

A touch that starts on a tile never scrolls (`touch-action: none`). That's what makes dragging
work on phones, where the browser would otherwise take over the touch. On a screen too
short to show everything, such as a phone held sideways, dragging a tile near the top or
bottom edge scrolls to what's hidden.

**While you drag**

- The tile lifts off your hand, at the same size, and follows your finger. With a finger, it floats a little
  above it, so you can see it. Over the lines, what counts is where the tile is. In your
  hand, it's where your finger is, so you can slide a tile straight across.
- If you can play it, it's picked, so the lines it fits light up just as they do for a tap.
  Each one gets a dashed outline around the whole line, and shows how the tile would lie.
- Over your hand, the other tiles make room for it. Over a line, that line's outline turns
  solid. The line is the only target: nothing inside it has an outline of its own.
- Only one finger drags at a time. Escape, a call, or anything else that interrupts the
  touch puts the tile back.
- If the table changes meanwhile, the drag goes on. If it's now your turn, the lines the
  tile fits light up.

**Letting go**

| Where | What happens |
| --- | --- |
| Anywhere on a line | It asks the server to play the tile there. If it doesn't fit, or it isn't your turn, the tile goes back and the message at the top says why |
| Over your hand | It stays where you put it |
| Anywhere else | It goes back |

You can arrange your hand at any time, including when it isn't your turn. Tiles that
don't fit are gray, but you can still drag them.

A line says which one it is with `data-line`. Dragging uses that and the
nearest one to the tile, and nothing else about the layout, so it works in any layout.

## 4. The order of your hand

The server always sends your hand sorted. The browser puts it in your order.

- Until you move a tile, it's sorted, as before.
- When you first move one, the browser saves the order of every tile you've had this
  round, including ones you've played. That's how a tile you take back finds its place.
- A tile that isn't in the saved order goes at the right end, and is added to it.
- It's saved with the game's code, so it survives a refresh. It counts only while you still
  have, or have played, every tile in it. So a new round starts sorted, and so does a new
  game at the same link.

## 5. The strip: news and tips

There's a strip between the lines and your hand. The lines get a little smaller to make
room, so it never covers them or your hand. On the smallest phones, they scroll a little
instead, and your own line stays in view. It stays until you close it or it no longer
matters. It says one thing at a time, and news comes before tips.

**News** is why a round starts the way it does (R2). It shows in every round it's true of, until
you've made a move.

| What happened | It says |
| --- | --- |
| A lower double starts | Nobody had the double 9, so the double 7 starts. We'll try the 9 again next round. |
| Everyone drew first | Nobody had an unused double to start with, so everyone drew 2. |
| Both | Nobody had an unused double to start with, so everyone drew 2. There's still no double 6, so the double 4 starts. |

If bones ran short, it says "people drew until someone did". Only whoever has the starting double
knows which one it is before it's played, so everyone else gets that part once it is.

**Tips** show once per browser, and the first in this list wins.

| It shows when | It says |
| --- | --- |
| You're walking | **Joyce's rule:** one tile left, and it fits your line? Say "Walking" before you're caught! |
| You can call someone out | Reece hasn't said "Walking". If you think that last tile fits their line, call them out! |
| Nothing fits, and there are bones | Nothing you have fits. Draw a tile, and if it fits, you can play it. |
| Nothing fits, and there are no bones | Nothing you have fits, and there are no bones left. All you can do is pass. |
| You start the round | You have the starting double, so you go first. Tap it, then tap where it lights up. |
| You played a double and can follow it | **Joyce's rule:** after a double, you play another tile on it if you can. |
| It's your turn | Tap a tile to see where it fits, or drag it there. |
| You have a penny | **Joyce's rule:** you can't play on your own line, so it gets a penny. Now anyone can play there. |
| A tile fits a line with a penny | A penny means that anyone can play on that line, including you. |
| Any other time | Be the first to play all your tiles. The pips you're left holding count against you. |
| It isn't your turn | While you wait, you can drag your tiles into any order you like. |

The browser remembers which ones you've closed, and which have stopped mattering.

## 6. Testing

- **The order of your hand** is plain functions, with a test for each rule in §4.
- **News and tips** are plain functions of what you can see, with a test for when each one shows,
  and that each tip shows once. The news is also checked against 200 real deals.
- **In a browser**, with real touches on a phone and a mouse on a desktop: play a tile by
  dragging it, drop one where it doesn't fit, rearrange your hand, refresh, draw, and take
  back. Also that tapping still works, that a touch that starts on a line still scrolls, and
  that a second finger changes nothing.
- **By hand**, on a real phone:

| Step | Expected |
| --- | --- |
| 1. Drag a tile that fits to a lit line | It's played |
| 2. Drag one to a line where it doesn't fit | It goes back, and the message says why |
| 3. Drag a tile to the other end of your hand, then refresh | It's still there |
| 4. Hold the phone sideways, and drag a tile to the top edge | The page scrolls until you can reach every line |
| 5. Swipe up on the lines with 8 players | They scroll, and no tile moves |

Safari on iPhone hasn't been tried. If something goes wrong there, it's most likely the
page moving under a drag, or a long press selecting something.
