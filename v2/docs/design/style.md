# Style

**Date:** 2026-12-29
**Status:** Approved by the owner, along with the
[style sheet](https://claude.ai/artifact/RSKjZquY1jxYtmcGPnNt9v) (only the owner can open
it). It decides how everything looks. The
[live games mockups](https://claude.ai/artifact/3NqdP57uyZEHVrdykp4axo) still decide where
things go.

## 1. The idea

A Saturday morning cartoon from the 1990s: clashing bright colors, squiggles and confetti,
a funky title font, and toys you want to press. The 3D comes from a visible side on
tiles and letters, not from gradients or a 3D library.

**One rule:** only dominoes and characters get the thick dark outline and the deep side.
Everything else is quieter, so the tiles stand out and there's more room to play.

| Piece | Outline | Shadow or side |
| --- | --- | --- |
| Dominoes | Dark, about 9% of the tile's short side | A deep side, down and to the right |
| Avatars and reactions | Dark, 3 on a 100-unit drawing | None |
| Title letters | Dark, thinner than a tile's | A 4px side |
| Buttons, bubbles, and panels | 1.5px, dark | 2.5px straight down, in a darker shade |
| Player rows, and paths and plates in the pinwheel | 1.5px, in a darker shade of the row | None |

## 2. Colors

Every color is a CSS variable in `style.css`. A theme sets the first group and shares the
second. Each also has its own confetti, which is the pattern on the table.

| Variable | What it's for | Christmas | 4th of July |
| --- | --- | --- | --- |
| `--table` | The background | `#5a2bc4` | `#ff8b2b` |
| `--on-table` | Text on it | white | ink |
| `--row-1` to `--row-3` | Everyone else's lines, in turn | pink, teal, lime | coral, white, sky blue |
| `--row-1-edge` to `--row-3-edge` | Their outlines | darker shades | darker shades |
| `--hand` | Your hand, and side panels | `#c9163f` | `#2340c9` |
| `--bar` | The top of the rules, and the phone's own bar | `#d92b20` | `#1a2f9e` |
| `--go`, `--go-side` | The one button that moves the game along | lime | hot pink |

| Variable | What it's for | Both |
| --- | --- | --- |
| `--ink` | Outlines, and text on anything light | `#1b1033` |
| `--mine`, `--mine-edge` | Your line, and whoever's turn it is | yellow, hot pink |
| `--last` | The outline of the last tile played | `#d4006a` |
| `--tile`, `--tile-side` | Dominoes | `#fffdf5`, `#b9a8e6` |
| `--pips-1` to `--pips-9` | A color for each number, all dark enough to read | |

Text always has a contrast of at least 4.5 to 1. Nothing depends on color alone.

## 3. Type

- **Chango** for titles, "Your turn", and the main button. It's wide, so it's never used for
  names, numbers, or anything long.
- **Fredoka** for everything else, at 500 to 700 weight, and never below 13px.

Both come from `@fontsource`, so the game loads nothing from another site.

## 4. Characters

Avatars and reaction faces are drawn in code, on a 100 by 100 square, with the dark outline
and flat colors. A darker strip down the right side makes them solid. A mood changes the
whole pose, not just the mouth: a happy can throws its arms up, and a sad one is crushed.
They have to be recognizable at 26px.

## 5. Motion

- Only `transform` and `opacity` move, so it stays smooth on an ordinary phone. No filters
  or blurs on anything that moves.
- With the reduced motion setting on, nothing moves by itself.
