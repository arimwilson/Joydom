# Music and sound effects

**Date:** 2026-12-29
**Status:** Approved in advance by the owner.
**From:** todo.md's "Both themes in full, with music and sound effects, and the pinwheel
layout" item.

## 1. What it is

A sound effect for everything that can happen, and a loop of soft music for each theme. All of
it is made in code with the browser's Web Audio. There are no recordings.

## 2. Decisions

| Decision | Choice | Who | Why |
| --- | --- | --- | --- |
| How it's made | In code, with no recordings | owner | |
| Muting | One button for everything, and music and effects separately in the menu. Both start on, and the browser remembers | owner | Several phones in one room, or a call, need silence quickly |
| Your turn | Android phones buzz, too, unless the effects are off | owner | You may be looking at the call. iPhones can't do it |
| Christmas music | Traditional carols, arranged for a music box | design | Everyone knows them, and they're free to use |
| 4th of July music | Our own tune, with a little surf guitar and steel drum | design | |
| When music plays | From the waiting room to the final scores. Not on the home page | design | A page you haven't joined shouldn't sing at you |
| A hidden page | Music stops. "Your turn" still sounds, if the browser allows it | design | You may be on a call in another tab |
| A page that just opened | What happened before is silent | design | Otherwise a refresh would play the whole round at once |

## 3. How it works

- Phones block sound until the first tap, so the first tap anywhere turns it on. Until then,
  effects are skipped, not saved up.
- The browser compares each new view with the one before it, and plays a sound for each new
  event, in order, a moment apart. It doesn't need anything new from the server. If a lot
  happened while you were disconnected, only the last four sounds play.
- What you do yourself, such as picking up a tile or tapping a button, sounds at once.
- The speaker button beside the menu turns everything off, or everything on. The menu has "Turn
  music off" and "Turn sounds off", or on.

## 4. What sounds like what

In `src/client/sound/`, `effects.ts` and `songs.ts` have the sounds, `heard.ts` decides which ones to
play, and `useSound.ts` connects them to the game.

| What happens | Sound |
| --- | --- |
| You pick up a tile, or it doesn't fit | A light tick, or a soft bonk |
| You tap any other button | A click |
| Someone plays a tile, or a double | A clack, or two |
| Someone draws, passes, or takes back a play | Each its own |
| A penny goes on a line, or comes off | A coin, or a coin picked up |
| It's your turn | A friendly chime, only for you |
| Someone could have played on their own line | A sly slide |
| Someone says "Walking", is caught, or is called out wrongly | Footsteps, an alarm, a wrong answer |
| Someone sheds 25 points or more | A crash of tiles |
| A round starts | Tiles being shuffled |
| A round ends | You won it, someone else did, or nobody could play |
| The game ends | A fanfare if you won, and a softer one if you didn't |
| Someone sits down, drops out, comes back, or a computer steps in | Each its own |
| A reaction | Each of the eight has its own |

## 5. Testing

- **The music and effects** are data, with tests that bars add up, loops are long enough, and
  every effect is different.
- **`heard.ts`** has a test for each row of §4.
- **Measured in Chrome:** nothing is silent, nothing clips, effects are about as loud as each other,
  and music is quieter.
- **In a browser:** nothing plays before the first tap, muting works and survives a refresh, and a
  whole game plays with no errors.
- **By ear, by the owner:** nobody has listened to it yet. Play a round in each theme with the
  sound on, on a real phone.
