# Computer personalities

**Date:** 2026-12-29
**Status:** Approved in advance by the owner. [style.md](style.md) decides how it looks.
**From:** todo.md's "Reactions, avatars, and computer personalities" item.

## 1. What it is

Each computer player is kind, sneaky, forgetful, or difficult. It decides how it plays, whether
it says "Walking", whether it catches you, and how it reacts. A sharp player can learn to
read each one.

## 2. Decisions

| Decision | Choice | Who | Why |
| --- | --- | --- | --- |
| What a computer knows | Only its own seat's view | owner | It never peeks |
| Reactions | Sometimes honest, sometimes a bluff | owner | So a sharp player can learn from it |
| Filling in for someone | Plays sensibly, always says "Walking", never reacts, never calls anyone out | owner for the first three, design for the last | It shouldn't start trouble in someone's name |
| Before calling someone out | 4 seconds | owner for a few seconds, design for how many | You have time to say it late |
| If a computer would move first | It waits until the call has been made | design | Otherwise a two-player game would never leave time for the call |
| Difficult's calls | It calls every time someone might be walking, even though it's usually wrong | design | It can't see your tile, so it can't always be right and always catch you |
| Names | "Computer 1" and so on, with the personality beside it | design | It stays clear who's a computer |
| Chance | A computer's choices to forget, call, or keep quiet are made once, not every time the room is looked at | design | Otherwise a forgetful one would always remember in the end |

## 3. The four

| | Kind | Sneaky | Forgetful | Difficult |
| --- | --- | --- | --- | --- |
| **Plays** | Leaves lines open for others, with numbers they're likely to have | Leaves other people's lines on numbers they've shown they don't have | Like the plain computer | To win: sheds points, keeps its own line going, and blocks when it costs nothing |
| **Says "Walking"** | Always | Always | About 4 times in 10 | Always |
| **Calls you out** | Never | About half the time | About 1 time in 5 | Every time |
| **When its own line opens or closes** | Often reacts, always honestly | Often reacts, and half of it is a bluff | Sometimes reacts, honestly | Rarely reacts, and a third of it is a bluff |
| **When something big happens** | Applause, joy, sympathy | Laughter, a sneaky grin | Shock, laughter, or nothing | Now and then, applause |
| **After its own play** | | Now and then, a sneaky grin after playing on someone else's line | | |

### How they play

Every computer goes out if it can. After that, each possible play gets a score, and the
highest wins. The plain computer's scores are the starting point: its own line first, then
a double it can follow, then its highest tile.

- **How open a line is:** how many tiles nobody has seen have that number. It's zero if
  that player drew or passed when their own line needed that number, because they didn't have
  one.
- **Kind** adds points for a play that leaves someone else's line more open, and takes them off
  for one that closes it.
- **Sneaky** does the opposite, and will leave its own line for a good block.
- **Difficult** looks for the play that keeps the longest run of its own tiles for its own
  line, sheds the most points, and avoids a penny. It blocks when that costs it nothing. It has
  to beat the plain computer clearly over many games.

All of it comes from the view: the lines, its own tiles, and what's happened this round.

## 4. When they act

| What | Time |
| --- | --- |
| A computer says "Walking" | Right away, or never |
| A computer calls someone out | 4 seconds after that person's turn ends |
| A computer reacts | 1 to 3 seconds after it happens |

- **Calls** are on the game's one alarm. A seat remembers when it was first left with one tile and
  no penny without having said "Walking", which everyone can see. That's new in a seat, along
  with its personality, so `VERSION` goes up by one.
- **The 4 seconds** run only while you could say it. They start over if you were disconnected, if
  someone takes over the seat, or if your turn started and the play before it was taken back.
- **If a round ends first,** because another player goes out, the call never happens.
- **If two want to call,** the first in seat order does. If it was wrong, the others don't repeat
  it.
- **Reactions** aren't saved, so they're not on the alarm. `feelings.ts` sends them after a short
  timer of its own. If the server restarts in between, nobody misses them. No more than three
  computers react to the same thing, and never while only computers are playing.
- **A reaction about its own line** waits until the play can't be taken back. Otherwise you could
  try a play, see how the computer feels about it, and take it back.

## 5. Choosing them

- In the waiting room, each computer's row has a menu with the four. Only the host can
  change it. Everyone else sees which it is.
- A computer you add gets a personality that isn't there yet, if there is one.
- A one-tap game has three different ones.
- At the table, the personality is beside the computer mark, where there's room. There isn't
  with 5 or more players on a phone, while the computer is saying something on a phone, or where
  names in the pinwheel have to be small. So the menu's Scores page shows it too.
- A computer filling in for someone has the mark and no personality.

## 6. Testing

- **Choices:** a test for each personality's plays, on small tables where the right answer
  is clear, and that each needs only its own view.
- **Many games:** every personality finishes 200 random games without a refused move.
  Difficult has a clearly lower average score than the plain computer. Kind leaves lines more open
  than Sneaky does.
- **Walking and calls:** with a pretend clock. Forgetful forgets about as often as it should, and
  doesn't change its mind. Nobody is called out before 4 seconds. A computer that would end
  the suspect's chance waits. Computers filling in always say it, and never call or react.
- **Reactions:** each comes from the computer's own offer, honest or not as often as it should be.
  They never change the room.
- **Live:** forget to say "Walking" against a difficult computer, and get caught.
