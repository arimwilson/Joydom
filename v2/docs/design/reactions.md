# Avatars and reactions

**Date:** 2026-12-29
**Status:** Approved in advance by the owner. [style.md](style.md) decides how it looks.
**From:** todo.md's "Reactions, avatars, and computer personalities" item.

## 1. What it is

- Everyone has an avatar with a happy, a sad, and a shocked face. Only one of each per
  game.
- One tap sends one of eight reactions to the whole table.
- The game offers you fitting reactions at the right moments, some of them only to you.
- When people pile on, it becomes an emoji storm.

## 2. Decisions

| Decision | Choice | Who | Why |
| --- | --- | --- | --- |
| What reaches a browser | An offer because of your own tiles is only in your own view | owner | It gives away your tiles |
| Saving | Reactions aren't saved, and never hold up the next turn | owner | |
| Where reactions are | A bar of all eight between the lines and your hand. A smiley opens and closes it, and the browser remembers | owner | It takes 50 pixels from the lines, so each person decides |
| How it starts | Closed on phones and tablets, and open on computers | owner | Computers have the room |
| Which avatars | Twelve, so that the eighth person still has a choice | design | |
| Everyday face | Happy | design | |
| One-tap games | You get your last avatar, or a random one the first time | design | One tap has no time to choose |
| The starting double | Doesn't count toward shedding 25 points | design | Otherwise most rounds would start with a big moment that nobody chose |
| How long an offer stays | Until you react or close it | owner | You're in control of what's on your screen, not a clock |
| An offer while the bar is closed | The smiley turns the yellow of an offer and wiggles until you tap it | owner | It should be clear that it wants a tap |

## 3. Avatars

A ginger ale can, an ice cream bar, and an apple, from Joyce's world. A pelican, a crab, a hot
dog, a firecracker, and a flamingo float, from the beach on the 4th. A nutcracker, a
gingerbread cookie, a snowman, and a toy train, from Christmas.

- You pick one where you type your name. Taken ones are marked and can't be picked. The
  browser remembers yours, and picks it for you next time if it's free.
- If someone takes it first, the server says so, as it does for names.
- A computer gets a random free one. If you take over a computer's seat, you bring your
  own, and the computer's is free again.
- People who are waiting for the next game don't have a seat yet, so two of them can pick the
  same one. Whoever came first gets it, and the other gets one that's free.
- Your avatar is wherever your name is: on your line, in the waiting room, on the way in,
  and in the scores.

An avatar is one more field on a seat, so older saved games can't be read, and `VERSION`
goes up by one.

## 4. Sending a reaction

Joy, sadness, laughter, shock, a sneaky grin, sympathy, applause, and hurry up.

1. You tap one. The browser sends `react` with its name.
2. The game checks that you have a seat at a table, and passes your seat and the reaction to
   everyone at the table, including you.

That's all. The room doesn't change, so nothing is saved, no timer moves, and nobody's
turn waits. Someone sending more than about five a second has the extra ones ignored.

**What everyone sees**

- Your avatar jumps and changes its face for 4 seconds. Joy, laughter, applause, and a
  sneaky grin are happy. Sadness and sympathy are sad. Shock and hurry up are shocked.
- The reaction flies up from your avatar.
- **A storm** starts when two or more people send three or more within 4 seconds. Every
  reaction then also sends more of itself across the whole screen, and the more people
  are in on it, the more it sends. There are never more than 60 at once. It never catches a
  tap.
- With the reduced motion setting on, the face changes and the reaction shows beside it, and
  nothing flies.

It works at the table and on the scores, during a turn and between rounds.

**The smiley** is at the right end of the row with the title, and in the same corner on a
computer. It never moves when you open or close the bar. The scores have room, so the bar is
always open there, without a smiley.

When you have one tile left, "Walking" and "Take back" go beside it instead of beside the title.
Otherwise there wouldn't be room for the smiley on a small phone. When you have none, your hand
keeps its height, so nothing moves or overlaps when you go out.

## 5. Offers

An offer takes the place of the bar: what happened, the three reactions that fit best, and a
way to close it. If the bar is closed, the smiley wiggles instead, and a tap shows the offer.
Reacting or closing it closes the bar again.

An offer stays until you react or close it, even if you look at the scores. A newer one takes its
place. It also goes away if the play is taken back, or when the next round starts. The view has the latest one, if any, made
by `offerFor` in `src/game/reactions.ts` from the last thing that happened. A page that just
opened doesn't show an old one.

**Only to you**, with "Only you see this":

| When | It offers |
| --- | --- |
| Someone's play on your line means you can now play there, and you couldn't before | Joy, a sneaky grin, and sadness, which is a bluff |
| Someone's play on your line means you can't play there anymore, and you could before | Sadness, shock, and joy, which is a bluff |

**To everyone.** It all comes from what everyone can already see.

| When | It offers them | It offers everyone else |
| --- | --- | --- |
| Someone goes from two tiles to out in one turn | Joy, a sneaky grin, laughter | Shock, applause, laughter |
| Someone got away with not saying "Walking" | A sneaky grin, laughter, joy | Shock, laughter, applause |
| Someone goes out | Joy, a sneaky grin, sympathy | Applause, sadness, shock |
| Someone sheds 25 points or more in one turn | Joy, a sneaky grin, laughter | Shock, applause, sympathy |
| Someone is caught not saying "Walking" | Shock, sadness, laughter | Laughter, sympathy, a sneaky grin |

The first that applies wins. Nobody is told that someone got away with it until that person
goes out, because it would give away that their last tile fits.

The bar's buttons ignore taps for the first third of a second after they change, so a tap
meant for one thing never sends another. That doesn't count opening the bar, since there was
nothing there before. A double tap on the wiggling smiley counts as one, so it can't throw the
offer away.

## 6. Testing

- **Offers:** a test for each row of §5's tables, for each side of it, and for what doesn't
  count.
- **Hidden tiles:** the random games already check that shuffling the tiles you can't see
  never changes your view. That now covers offers. They also check that a private offer is
  in nobody else's view.
- **The room:** avatars are unique through joining, taking over, waiting, and playing again.
- **Live:** everyone at the table gets a reaction, people without a seat don't, and
  reacting over and over never delays a computer's turn or saves anything.
- **In a browser:** pick an avatar, react with one tap, see the other person's face change,
  take an offer, and start a storm. Open and close the bar, and see the smiley ask for a tap.
  Nothing runs off the side of a phone, or touches the smiley.
