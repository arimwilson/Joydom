# Themes and the pinwheel

**Date:** 2026-12-29
**Status:** Approved in advance by the owner. [style.md](style.md) decides how it looks.
**From:** todo.md's "Both themes in full, with music and sound effects, and the pinwheel
layout" item. Music and sound are in [sound.md](sound.md).

## 1. What it is

- Two themes, Christmas and the 4th of July, on every screen. Each game has one, and
  everyone in it sees the same.
- The pinwheel: lines that spiral out from the starting double, like a real table.

## 2. Decisions

| Decision | Choice | Who | Why |
| --- | --- | --- | --- |
| Who picks the theme | The host, in the waiting room | owner | Everyone should have a common experience |
| The first time | Whichever holiday is closer. After that, the one you played last | owner | |
| Who picks the layout | Each person | owner | |
| Pinwheel by default | On screens at least 600 pixels both ways, if its tiles would be at least 18 pixels wide | design | Every phone is narrower, or shorter when it's sideways. With 8 players on a short laptop screen, the tiles would be tiny |
| The starting double in the pinwheel | Drawn once, in the middle | design | That's where the lines come from |

## 3. Themes

A theme is a set of colors, drawings, and music. `data-theme` on the page picks the colors in
`style.css`, and `Scenery.tsx` has the drawings. `theme.tsx` sets the theme for the whole page,
and has the two pieces that show it: a part of a page with the scene behind it, and a panel with
lights or bunting along its top edge. Nothing else in the game asks which theme it is.

| Where | What the theme shows |
| --- | --- |
| Home, joining, waiting room, scores | A full scene: a cozy living room with a California street outside and a chihuahua in the armchair, or the beach and the pier at sunset |
| The table | The scene as a thin strip behind the top bar, bulbs or bunting along the top of your hand, and the theme's colors. There's no scenery behind the lines, so that the tiles stand out |
| The final scores | Confetti and ornaments, or fireworks, once |
| The phone's own bar, above the page | The same color as the top of the rules |

Text is never straight on the busy part of a scene. It's on a panel, or in the outlined toy
letters.

- The theme is saved with the game, so `VERSION` goes up by one. The host can change it until
  the game starts, and again after "Play again".
- Whoever creates a game starts it with their own last theme. The browser remembers the theme
  of the last table you sat at.
- Until a game's page knows its theme, or if there's no game there, it has your last one.
- With the reduced motion setting on, every scene is a still picture, and the final scores have
  no confetti or fireworks.

## 4. The pinwheel

`pinwheel.ts` works out where everything goes, and says nothing about how it looks.
`PinwheelTable.tsx` draws it. Everything you can do in Lines, you can do here the same way: tap or
drag to a line, call out, see hidden tiles, and let the computer play.

- You're at the bottom, and the others go around the table clockwise in turn order.
- With up to 4 players, one line leaves each side of the starting double. With 5 to 8, two
  lines leave some or all sides.
- A line that reaches the edge turns, and all of them turn the same way. Doubles sit
  crosswise.
- Tiles are as big as they can be while a long line still fits: about 16 tiles with two
  players, 8 with four, and 6 with eight. When a line runs out of room, its oldest tiles are
  hidden behind "+4", and a tap shows them all in a panel over the table.
- It's planned once a round, for the room there is with the hand you start with and no tip. On
  phones and tablets, that's with the reactions closed. So nothing that happens in a round moves
  a tile or changes the layout. If a tip, the reactions, or a second row in your hand takes some
  of that room, the whole table shrinks a little to fit.
- Trying every size of tile takes a moment, so the browser keeps the last few plans.
- Each player's name, tiles left, and avatar are on a plate beside their line. A path in their
  color leads from the middle to the plate, and gets wider under their tiles. The plate, the path,
  and the part under the tiles are drawn as one shape with one outline, because they always touch.
- If the tiles would be smaller than 18 pixels, the plates get smaller to make room. Small plates
  don't say what a computer is like. The scores do.
- On someone's turn, their whole shape has the bold outline.
- Tiles never lie perfectly straight, and their sides always show below them and on the right.

**Playing a tile.** A player's whole shape is one target, just as a whole row is in Lines. Drag a
tile to any part of it, or tap the tile and then any part of it. If a dragged tile doesn't fit, the
server says why.

**Switching** is in the menu: "Pinwheel" or "Lines". The browser remembers it. If there isn't room
for the pinwheel, the menu doesn't offer it.

## 5. Testing

- **`pinwheel.ts`:** nothing overlaps or leaves the table for 2 to 8 players, on seven
  sizes, with thousands of random lines. Tiles don't move as a line grows. What people say covers
  as little as it can. The slow tests are in files of their own, so that they run side by side.
- **The room:** only the host can change the theme, and only before the game starts.
- **In a browser:** a whole round in the pinwheel, by tapping and by dragging. Switching layouts
  in the middle of a turn, and after a refresh. Every screen in both themes on a phone and a
  desktop, with text that's easy to read. The first theme, for dates near each holiday. Nothing
  runs off the side of a phone in either layout, and nothing covers a button. Nothing moves with
  the reduced motion setting on.
