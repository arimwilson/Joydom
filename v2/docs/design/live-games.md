# Live games

**Date:** 2026-12-28
**Status:** Approved, along with the
[mockups](https://claude.ai/artifact/3NqdP57uyZEHVrdykp4axo) (only the owner can
open them). All of it is built.
**From:** todo.md's "Live games that follow all of Joyce's rules" item.

## 1. What it is

The first playable version of 2.0. You open a link, type a name, sit down, and
play a whole game by Joyce's rules with people and computers on any mix of
phones, tablets, and desktops.

**Included**

- Home page: start a quick game in one tap, or create a game and share its link.
- Waiting room, with all of the host's controls.
- Quick and Full games, all of Joyce's rules, "Walking", and take-backs.
- Dropping out, coming back, and a computer filling in.
- Late arrivals taking over a computer's seat.
- Scores between rounds, final scores, and "Play again".
- One plain computer player. Now it only fills in for people, and the others have
  personalities ([computers.md](computers.md)).
- The rules and Joyce's story.
- Two themes, and two layouts for the table ([themes.md](themes.md)).

What was left out at first is built now, and listed in §9.

## 2. Decisions

"owner" rows were settled with the owner on 2026-12-28 and 2026-12-29. "design"
rows are proposals in this doc.

| Decision | Choice | Who | Why |
| --- | --- | --- | --- |
| Hosting | Cloudflare, with one Durable Object per game | owner | One service covers the site, live connections, saved games, and timers. Vercel would also need Turso and Ably |
| Address | `joycedominoes.ariwilson.com` | owner | Today's game stays at joydominoes.web.app |
| Today's code | Keep only the rules text and Joyce's story | owner | Its rules have gaps, and its drag and drop doesn't work on touchscreens (§11) |
| Language and tools | TypeScript, React, Vite, plain CSS. No component, routing, or state library | owner for the first three, design for the rest | There are two addresses, `/` and `/g/<code>`, and the server holds the state |
| Hidden tiles | Your tiles are never sent to anyone else, even when a round ends | owner | Simple to state and to test (§5) |
| Coming back | Anyone with the link can tap a disconnected player's name, and so see their tiles. The table is told | owner | It's family, and it needs no accounts |
| Computer fills in | Anyone at the table can choose it, not only the host | owner | The host may be the one who dropped |
| Waiting for a seat | You type your name while you wait, and sit down by yourself when there's a seat | owner | Nobody has to notice that the next game is starting |
| Late arrivals | They take over a computer's seat right away, not at the next round | owner | Waiting could take a whole round, and it works the same way as coming back |
| Seats | The order people joined, unless the host moves them | owner | Shuffling seats that the host can also arrange was confusing |
| Walking button | It appears only when you're walking | owner | It's a fun quirk, not a trap |
| Starting a round | Whoever holds the double plays it themselves | owner | You should feel in control of your play, even when you have no choice |
| Passing | You tap Pass, even though it's the only thing you can do | owner | It works like Draw, and nobody wonders why they were skipped |
| Calling out | "Call out" shows beside whatever the line says | owner | Otherwise "Could play on my own" would hide it until it's too late |
| Calling out someone with a penny | You can't | owner | Everyone can see that they aren't walking |
| Layout | Pinwheel on big screens and Lines on phones, and each person can switch | owner | Phones don't have room for big tiles in the pinwheel |
| Theme | The host picks it, in the waiting room | owner | Everyone should have a common experience |
| Where rules run | Only on the server. The browser is told what fits | design | One copy of the rules, and nothing to trust in the browser |
| Updates | The server sends the whole table after every change, not just the change | design | Reconnecting is then the same as any other update. A table is a few kilobytes |

## 3. How it fits together

```
 phone ─┐                        ┌─ static files: the page, code, and art
 tablet ─┼── Cloudflare Worker ──┤
 desktop ┘                       └─ Durable Object "k7m2xq9f4t" (one per game)
                                      rules, hands, timers, its own database
```

- **The Worker** serves the page, creates games, and passes each live connection
  (a WebSocket) to the right game.
- **The Durable Object** is one running copy of our code for one game. Cloudflare
  guarantees that a code has only one copy, so everyone with a link reaches the
  same one. It handles one message at a time, so two moves can't clash.
- **Saving:** the whole game is one saved record in the object's own SQLite
  storage, written after every change. It survives restarts, deploys, and
  everyone leaving.
- **Sleeping:** the object uses Cloudflare's
  [hibernating WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/),
  so it can sleep between moves without dropping anyone. It reloads the saved
  game when it wakes.

A move, start to finish:

1. You tap a tile, then a line. The browser sends `play 5-3 on Reece's line`.
2. The game checks that it's you, that it's your turn, and that the tile fits.
3. It saves the new state and sends each person their own view (§5).
4. If the move isn't allowed, nothing changes, and only you are told why, in the
   error message (§8). The screen offers only moves that are allowed, so this
   happens only when two things cross, such as taking back a play just as the next
   player moves.

### Code layout

```
v2/
  src/game/     the rules: plain functions with no network, clock, or storage
  src/server/   the Worker and the Durable Object
  src/client/   the React app
  tests/        rules, live, and browser tests
```

`src/game` has two main functions. Everything else is built around them.

```ts
act(game, seat, action, random)  // the next game, or the reason it's refused
viewFor(game, seat, sitters)     // what that seat may see
```

The rules don't know who's playing a seat, so the server tells `viewFor`: who's a
computer, who's offline, who's the host, and when to offer "Let the computer play".

In `src/server`, `live-game.ts` is the Durable Object. It connects, saves, and sets
the alarm. `room.ts` has plain functions for everything in §6: who sits where, who's
here, and what's due. `messages.ts` lists every message and checks its shape.

`newGame(names, length, random)` deals the first round.

`log.ts` turns a deal, or a call to `act` and its result, into a line of readable
text, for tests and debugging. It shows every hand, so it's never sent to a player.

### Messages

- **From the browser:** hello, join, come back (as a disconnected player), take over
  (a computer), set name, add computer, set personality, remove, move seat, set length, start, play,
  draw, pass, take back, walking, call out, let the computer play, next round,
  play again, leave, react. A message that isn't one of these, or has the wrong shape,
  closes the connection.
- **From the server:** the whole screen to show, which at the table is your view. The
  answer to your own message also says why it was refused, or that it wasn't. Reactions
  come by themselves, because they aren't saved ([reactions.md](reactions.md)).

### Timers

A Durable Object has
[one alarm](https://developers.cloudflare.com/durable-objects/api/alarms/). The
game sets it for whichever of these is due first, and each time it rings, handles
everything that's due. The times are in one file and are shortened in tests.

| What | Time |
| --- | --- |
| A computer moves. After a person's play, this is also their time to take it back | 2 seconds |
| A computer calls someone out | 4 seconds after that person's turn ends |
| The browser says "still here" | every 10 seconds |
| A silent browser counts as disconnected | 25 seconds |
| "Let the computer play" appears | 1 minute after a disconnected player's turn starts, or after they disconnect during it |
| Hosting passes on | 1 minute after the host disconnects |
| The game is deleted | 1 week after anyone last did anything |

## 4. The rules, exactly

The rules tests use these numbers. Where this section and the rules page differ,
this section is right.

**R1. Deal.** All 55 tiles are shuffled every round. Everyone gets 9 tiles with 2
to 4 players, 8 with 5 or 6, and 6 with 7 or 8. The rest are the bone pile.

**R2. Starting double.** The round aims for the highest double not yet played. If
nobody holds it, it uses the next lower unplayed one that somebody holds. A
skipped double is aimed for again next round, even in a Quick game. If nobody
holds any unplayed double, everyone draws one bone and we look again. If there
aren't enough bones for everyone, the players with the lowest totals draw, with
ties in seat order. This rule matters often: in random four-player games, about a
third of rounds start on a lower double.

**R3. First turn.** Whoever holds the starting double goes first, and it's the only
tile they can play. It becomes the start of every line. They must then follow it on
their own line if they can. If they can't, their turn ends with no draw and no
penny. Play then goes clockwise.

**R4. What fits.** A tile fits a line if one side matches the line's end. You can
play on your own line, or on any line with a penny.

**R5. Playing.** If you can play, you must. You play one tile. If it's a double
and you hold a tile that matches it, you must also play one of those on that
double. A double nobody has followed doesn't limit the next player.

**R6. Drawing.** You can draw only if nothing fits. You draw one tile. If it fits
somewhere, you must play it, and R5 applies. If not, your turn ends.

**R7. No bones left.** If nothing fits and there are no bones, all you can do is pass,
and the table is told.

**R8. Pennies.** Decided once, when your turn ends:

- If your last tile went on your own line, and it isn't a double left without a
  follow, any penny on your line comes off.
- Otherwise, if nothing left in your hand fits your own line, your line gets a
  penny.
- Otherwise nothing changes. A penny you already had stays.

R3's first turn is the only exception.

**R9. What the table hears.** When you play on someone else's line, the game says
"Could play on my own" if something left in your hand fits your own line, and
"Can't play on my own" if not. It says so once, when your turn ends. If you can't
follow the starting double, or a double on your own line, it says "Can't follow".

Examples, starting with no penny on your line. Reece's line has one.

| Your line ends in | Reece's ends in | What happens | Penny? | The table hears |
| --- | --- | --- | --- | --- |
| 5 | 3 | You play 3-1 on Reece's. Nothing left fits a 5 | Yes | Can't play on my own |
| 5 | 3 | You play 3-1 on Reece's and still hold 5-2 | No | Could play on my own |
| 5 | 3 | You play 5-3 on Reece's. It was your only 5 | Yes | Can't play on my own |
| 5 | 3 | Nothing fits, so you draw 5-3 and play it on Reece's | Yes | Can't play on my own |
| 4 | 5 | You play 5-5 on Reece's, can't follow it, and still hold 4-2 | No | Could play on my own |
| 5 | 3 | You play 5-5 on your own line and can't follow it | Yes | Can't follow |

**R10. Walking.** You're walking when your turn has ended, you have one tile left,
it fits your own line, and your line has no penny. You can say "Walking" from
then until your next turn starts, and at no other time.

**R11. Calling out.** Between a player's turns, any other person can call them out
if they have one tile, no penny, and haven't said "Walking". With a penny, everyone can
see that they aren't walking.

- **Right:** the player draws two tiles, or whatever is left if there are fewer.
- **Wrong:** nobody draws, but the whole table sees the call.
- **Either way:** they can no longer take back their play (R12).
- Each person gets one call per suspect until the suspect's next turn.
- If nobody calls before the suspect's next turn starts, they got away with it.

**R12. Taking back.** You can take back your last tile, and then the one before it
if you played two. Your chance ends when the next player plays, draws, or passes,
even if they then take back their own play. It undoes only what your play did: the
tile, your penny, and saying "Walking". Anything others did meanwhile stays. You
can't take back the starting double, a draw, a play that ended the round, or a play
after someone has called you out, right or wrong. If your play had started the next
player's turn, it's as if that turn never started. They can still say "Walking", and
they can still be called out.

**R13. End of a round.** The round ends as soon as someone plays their last tile,
including a double, or when the bones are gone and no tile in anyone's hand fits
the end of any line. That second check can ignore pennies: a player who has to
pass gets one, so every line would open anyway. Going out ends the round before the
turn does, so R8 and R9 don't apply to that play.

**R14. Scoring.** Everyone adds the pips left in their hand to their total. The
double blank is 0. The round's winner is whoever went out or, in a blocked round,
whoever had the fewest pips. A tie is a shared win.

**R15. End of the game.** A Quick game is three rounds and a Full game is ten. The
lowest total wins, and a tie is a shared win.

The in-game rules page is
[today's text](../../../src/about.html.js) with two changes:

- You can play a tile you just drew, and it saves you from a penny only if it goes
  on your own line.
- A double you can't follow doesn't get you a penny if you played it on someone
  else's line and could have played on your own (R8).

Joyce's story is today's text with a new ending: "Come play dominoes the way Joyce
intended it. It's perfectly normal to be on a call with your friends and family
while you play."

## 5. Keeping tiles hidden

Today's game sends every browser the whole game, including every hand and the
order of the bone pile. In 2.0, a browser never receives anything it shouldn't
show.

- **One way out.** Everything about the game that leaves the server is made by
  `viewFor`. It builds a new object from a list of allowed fields, rather than
  copying the game and removing secrets, so a new field stays private until
  someone adds it to the list. The one exception is the reason a move was refused,
  which says nothing that the player can't already see.
- **What everyone gets:** names, lines, pennies, tile counts, the number of bones
  left, whose turn it is, scores, who is connected, and recent events. An event
  names a tile only if it was played. A draw is just "Reece drew". Everyone knows which
  double the round aimed for, but which one starts it is hidden until it's played.
- **What everyone gets once a round is over:** the tiles each player was left holding. By
  then nobody can take anything back, so they can't change what happens. The next round's
  tiles are as hidden as ever.
- **What only you get:** your tiles, which lines each of them fits, whether you're
  walking, and an offer to react when someone opens or blocks your line.
- **What nobody gets:** other hands during a round, the order of the bone pile, and whether
  someone else forgot to say "Walking".
- **People without a seat** get the names and which seats are free. They don't
  get the table, because watching isn't in 2.0.
- **Computer players** choose moves from their own seat's view, so they can't
  peek.
- **Who you are:** the server gives your browser a long random key, and when you sit
  down, the seat gets that key. The browser keeps it and sends it when it connects,
  and it alone decides which seat you play and see. It's never in the link.
- **Finding a game:** a link ends in 10 random characters, about a quadrillion
  possibilities. A code that was never created gets "No game here" and saves
  nothing.

One limit remains: the owner of the Cloudflare account can look inside a saved
game, tiles included.

## 6. Sitting down, dropping out, and coming back

**Joining.** Before the game starts, you type a name, pick an avatar
([reactions.md](reactions.md)), and take a seat, up to 8.
Names are up to 20 characters, and no two in a game can match. The host can add
computers, remove anyone, reorder seats, and pick the length. Starting takes at
least two players. People sit in the order they joined unless the host moves them.
Leaving the waiting room gives up your seat. If the host removes you, you go to the
home page, and the link still works if you open it again. If all 8 seats are taken,
you type a name and wait, and sit down as soon as there's a seat. If you close the
page while you wait, your name is free for you to use somewhere else.

**One-tap game.** "Quick game" on the home page creates a game of the Quick length with
you and three computers, and starts right away. You're "You" until you've typed a name, so the scores say "You win". If
you play again and tap "Share link", you type your name first, so that the people
you invite know who's inviting. Until then, anyone else who opens the address sees you
as "Player 1". Nobody can pick "You" or "Player 1" as their name.

**Dropping out.** You're disconnected when your browser closes the connection or
goes silent (§3). "Leave game" does the same thing on purpose. Your seat, tiles,
and score stay.

- The table waits, unless someone taps "Let the computer play". That appears
  after a minute on your turn, or right away if you left on purpose.
- The computer then plays every turn until you return.
- Computers pause while no person is connected.

**Coming back.**

- **Same browser:** it reconnects by itself and gets the current table. It tries
  right away, then waits longer each time, up to 10 seconds.
- **Another device:** open the link and tap your name. This works only while your
  seat is disconnected. The seat gets a new key, the old device is signed out, and
  the table is told.
- Your seat is yours again at once, even in the middle of the computer's turn.

**Arriving late.** You type a name and pick a computer's seat. Its tiles and score
are yours at once, even in the middle of its turn, and the table is told. If
there's no computer, you type a name and wait for "Play again", which seats you by
itself if your page is still open. A seat held for someone who dropped out isn't
offered.

**Hosting.** It passes to the next connected person in seat order, right away if
the host leaves on purpose, or after a minute disconnected. It doesn't pass back.

**Play again.** The host taps it, and everyone returns to the waiting room at the
same link, in the same seats. Anyone who was waiting joins at the end, and people
who left on purpose are dropped. The host can change the players, the seats, or
the length, and then starts. The server counts the games at each link, so that a page that
was disconnected for all of this can tell the new game's round 1 from the old one's, and
starts the table over.

## 7. The plain computer player

It fills in for people who dropped out. The computers you add have personalities, which are
in [computers.md](computers.md).

- Goes out if it can.
- Otherwise prefers its own line, then a double it can follow, and then its highest
  tile.
- Always says "Walking", as soon as its turn ends, so nobody can catch it. Never
  calls anyone out.
- Keeps the player's name, and adds the mark that every computer has.

## 8. Screens

The [mockups](https://claude.ai/artifact/3NqdP57uyZEHVrdykp4axo) decide where things go,
and [style.md](style.md) decides how they look. The mockups cover the table, the waiting room,
the scores between rounds, and the final scores, on a phone and on a desktop.
The rest is drawn too: Home, Join, Rules, Joyce's story, errors, and what happens
when someone drops out. The bar is easy to use, high design quality, a tight
interface, and no extra text.

| Screen | What it has to do |
| --- | --- |
| Home | Create a game, "Quick game" (§6), the rules, Joyce's story |
| Join | Before the game starts: "Ari saved you a seat", who's here, and a box for your name. The first person there sees "Pull up a chair". After: tap your name to come back, or type a name and take over a computer's seat. With no free seat: "Join the next game", and once you've typed a name, "You're in the next game". With no such game: "No game here" |
| Waiting room | Who's here and who's offline, share the link, the host's controls. Everyone else sees the length, the theme, and "Waiting for Ari to start" |
| Table | Every line with its penny, how many tiles each player has left, your hand, whose turn it is, and "14 bones left" or "No bones left" |
| Between rounds | Opens when you tap "See scores". Who won, the tiles everyone was left holding, points added, totals, and then the next double. The host gets "Start round 3", and everyone else sees "Waiting for Ari to start round 3" |
| Final scores | Opens from "See scores" after the last round, in place of Between rounds. The winner or winners, the tiles and points from the last round, totals. The host gets "Play again", and everyone else sees "Waiting for Ari" |
| Rules | The rules page and Joyce's story |

**The menu**, at the upper right of the table and the waiting room, holds Scores, the
layout you aren't looking at, Rules, Joyce's story, and Leave game. The waiting room leaves
out Scores and the layout. During a round, Scores shows the totals without that round, and
"Back to the table".

**Tiles on the scores** lie on their side, biggest first, with a short side of 28 pixels.
They're in a column beside the points if the list is at least 560 pixels wide, and under each
player's name if it isn't. Whoever went out has none. In simulated games, the median was 2
tiles with eight players and 5 with two, and the most was 18, so they take as many rows as
they need.

**Two layouts.** The table can be drawn as Lines or as the pinwheel, and everything below
works the same in both. Screens at least 600 pixels both ways start with the pinwheel, unless
its tiles would be tiny, and the rest start with Lines. The browser remembers it if you
switch. If the pinwheel doesn't fit at all, you see Lines. `pieces.tsx` has what they share,
and `Lines.tsx` and `PinwheelTable.tsx` draw them.

**The pinwheel**

- The starting double is in the middle. Your line leaves it downward, and the others go
  around clockwise in turn order. [themes.md](themes.md) §4 has the rest of the shape.
- Each line lies on a path in its player's color, which leads from the middle to a plate with
  their avatar, name, and tiles left. So you can tell whose line it is before it has a tile.
- What someone says is a bubble beside their plate, and so are "Call out" and "Let the
  computer play". They go where they cover the least. Nothing covers a button, or a place
  to play.
- A tap on "+4" shows that whole line in a panel over the table, until you tap anywhere.
- Before the round starts, there's an empty place in the middle for the starting double.

**Lines**

- Your line is at the bottom, and the others are above it in turn order. Every
  line shows its player's name, including yours.
- The name of whoever's turn it is has a dark tag, and their line has a bold outline.
- The last tile played has a bold outline and a star. They hide while a picked tile is
  showing where it fits.
- A line that's too long shows the starting double, then "+4" for the hidden tiles,
  then the latest ones. Tapping "+4" shows them all, smaller, and on more than one row
  if they need it.
- What the table is told appears on that player's line, in the words below. It stays
  until that player moves again. Nothing about it depends on time.
- "Call out" appears on the line of anyone else who has one tile left and no penny, and
  hasn't said "Walking", between their turns, until you've used your call. It shows beside
  whatever that line says. If that's too much for a phone, that line's tiles shrink,
  and then the two stack.
- A disconnected player is marked "offline" beside their name. On their turn, "Let
  the computer play" appears on their line when it's due (§6), and everyone sees
  it. Once someone taps it, the computer mark replaces "offline".
- With more than four players on a phone, names move beside the lines and tiles get
  smaller, so all eight lines fit on most phones. The smallest phones scroll a
  little. Names also move beside the lines on a tablet without much height for its
  players, such as an open folding phone.

| What happened | Their line says |
| --- | --- |
| They played on someone else's line (R9) | "Could play on my own" or "Can't play on my own" |
| They couldn't follow a double on their own line (R9) | "Can't follow" |
| They drew, and it didn't fit | "Drew, can't play" |
| They passed | "Passed" |
| They took back a play | "Took it back" |
| They said "Walking" | "Walking!" |
| They were caught | "Caught! Drew two", "Caught! Drew one", or "Caught! No bones left" |
| They called out Callie, and were wrong | "Callie isn't walking" |
| They came back on another device | "Back on a new device" |
| They took over a computer's seat | "Took over for Computer 1" |
| Someone let the computer play for them | "Computer playing" |

Coming back on the same browser says nothing. Neither does everyone drawing because
nobody holds a double to start with (R2). The strip above your hand explains that instead
([hand.md](hand.md) §5).

**Starting and ending a round**

- Every line starts empty, and the starting double is the only tile its player can
  pick. Once picked, it lights up at the head of every line, and a tap on any of them
  plays it. Everyone else sees "Waiting for Reece".
- When anyone plays a tile, it lands with a little pop. Nothing moves when the page opens, or
  with the reduced motion setting on.
- When a round ends, the table stays up, with the last tile outlined. The title says
  why: "Reece went out", "You went out", or "Nobody can play".
- "See scores" is each person's own button, so they can look for as long as they
  like. If the host starts the next round first, everyone goes to it.

**Reactions** have a bar of their own above your hand, and everyone's avatar is beside their
name. [reactions.md](reactions.md) covers both.

**Your hand**

- When it's your turn, the title turns yellow, the tiles you can play stand up, and the
  browser tab's title starts with "Your turn".
- Your tiles are only a little bigger than the ones on the lines: at most 35 pixels wide on a
  phone, 44 on a tablet, and 52 on a computer (64 on a very wide screen). They go on two rows
  if one row would make them smaller than 34.
- During a round, the title above your hand says "Your turn" or "Waiting for Reece",
  and nothing else.
- Tiles are sorted by their bigger number, then their smaller one.
- On your turn, tiles you can't play are gray and can't be picked. After a double
  you have to follow, only the tiles that match it can be.
- Tap a tile to light up the lines it fits, and tap anywhere on one of them to play it.
  Lines where it doesn't fit dim. You can also drag tiles, to a line or to change their order. That,
  and the tips for your first game, are in [hand.md](hand.md).
- When nothing fits, Draw becomes the main button, or Pass if there are no bones
  left. Otherwise neither is offered.
- The tile you draw is raised, with a yellow side. If it fits, it's already
  picked, so the lines it fits light up too. If it doesn't, your turn is over,
  and it stays raised and outlined until your next turn. So do the two tiles you draw when
  you're caught. Only you see which tiles they are. Looking at the scores doesn't change
  that. After a refresh, they aren't raised, because the view doesn't say which tiles are new.
- The Walking button appears only when you're walking (R10), and goes away once
  you've said it.
- Take back appears only when you can.

**Everywhere**

- The one button that moves the game along (Draw, Pass, See scores, Start game, Let
  the computer play, Start round 3, Play again) is in the theme's brightest color. Optional
  ones, such as Walking and Take back, are plainer.
- Nothing depends on color alone.
- **Errors** all go in one place: a message across the top of the screen, with a red
  "!", for 5 seconds or until you tap it. It covers the top bar and never the lines
  or your hand. Examples: "Too late, Reece already moved" and "There's already a
  Reece. Try another name."
- When the connection drops, "Reconnecting" shows in the same place until it's back.
  The table stays visible but dimmed, and can't be tapped.

Tiles are drawn in code, not with today's image files, so they stay sharp at any
size and themes can restyle them.

## 9. Added since

| What | Design |
| --- | --- |
| The look of everything | [style.md](style.md) |
| Dragging, the order of your hand, and tips | [hand.md](hand.md) |
| Avatars, reactions, and emoji storms | [reactions.md](reactions.md) |
| Computer personalities, and computers calling out | [computers.md](computers.md) |
| Themes, and the pinwheel layout | [themes.md](themes.md) |
| Music and sound effects | [sound.md](sound.md) |

## 10. Hosting

- **Tool:** `cf`, which Cloudflare
  [recommends for new projects](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/).
  Settings are one short file:

  ```ts
  export default defineConfig({
    worker: {
      name: "joyce-dominoes",
      entrypoint,
      compatibilityDate: "2026-12-17",
      domains: ["joycedominoes.ariwilson.com"],
      previewUrls: true,
      assets: {
        notFoundHandling: "single-page-application",
        runWorkerFirst: ["/", "/g/*", "/api/*"],
      },
      env: { ASSETS: bindings.assets(), TIMES: bindings.json(times) },
      exports: { Game: exports.durableObject({ storage: "sqlite" }) },
    },
  });
  ```

- **Address:** `ariwilson.com`'s DNS is already on Cloudflare, so the first deploy
  creates the DNS record and certificate. `www.ariwilson.com` stays on Vercel. The Worker
  sends `http://` to `https://`.
- **Signing in:** run `npx cf auth login` once on each computer that deploys, with the
  Cloudflare account that has `ariwilson.com`.
- **Working on it:** `npm run dev` runs everything on a laptop.
- **Deploying:** `npm run deploy` from a laptop. It runs every test first. Deploying
  on merge can come later.
- **Trying a branch:** `npx cf previews deploy` makes a separate copy with its own
  link and its own games.
- **Deploying during a game:** at worst, everyone reconnects. A page opened in the
  first few seconds can come up blank, and reloading fixes it. If an update changes
  how games are saved, unfinished ones end with "This game is from an older
  version", so don't ship one of those on family night.
- **Cost:** free.
  [The free plan](https://developers.cloudflare.com/durable-objects/platform/pricing/)
  covers about 28 hours of awake game time a day, and games sleep between moves.
  Past the limit, games fail until midnight UTC, but nothing is charged.

## 11. What not to repeat from today's game

| Today | In 2.0 |
| --- | --- |
| Anyone can read every game, all hands included | §5 |
| Game IDs are numbers under 1500, and starting a game can overwrite another | Long random codes, which can't be reused |
| The server never checks who is making a move | Every action is tied to a seat's key |
| Two people joining at once can erase each other | One message at a time per game |
| Refreshing the page loses your seat | The browser keeps your key, or you tap your name |
| You can draw when you could play, and play as many tiles as you like | R5 and R6 |
| Playing your last tile on your own line may not end the round unless you said "Walking" | R13 |
| Blocked rounds never end | R13 |
| Nobody can be caught for not saying "Walking" | R11 |
| The next round starts right away, before the scores are shown | The host starts it |
| A tie has one winner | R15 |
| Playing a tile without dragging means typing a line number | Tap the tile, then tap the line |

## 12. Testing

`npm test` runs the first three, on a laptop, with no Cloudflare account. It also
tests the computer's choices, who sits where and what's due (with a pretend clock),
and what each player's line says.
`npm run test:browser` runs the fourth. Both pass before every deploy.

**1. Rules.** At least one test for each rule in §4, named by its number, and one
for each row of the examples table.

**2. Random games.** About 1,000 full games with 2 to 8 players making random
allowed moves, take-backs, and calls. After every action:

- All 55 tiles exist exactly once.
- The player whose turn it is can play, draw, or pass, and only one of those.
- Every round ends.
- For every seat, every tile in its view is in its own hand, on a line, or in an
  event about a played tile. Once the round is over, it can be in anyone's hand.
- Nothing else in a view hints at a hidden tile. Shuffling the tiles a player can't
  see leaves their view exactly the same.

A failure prints the number that replays the same game. This replays game 123 and
prints every move:

```
LOG=1 npm test -- -t "game 123:"
```

**3. Live play.** Starts the real server locally and connects several players at
once, with short timers. It keeps every message each player receives, and runs the
hidden-tile check on them too.

| Case | Expected |
| --- | --- |
| Four players finish a Quick game | Everyone ends with the same lines and scores |
| Two players act at the same moment | One is accepted, the other gets a reason |
| A player closes the browser and returns | Same seat, same tiles |
| A player goes silent without closing | Shown as disconnected, and the seat can be claimed |
| Someone claims a disconnected seat | The new device plays, the old key is refused, and the table is told |
| Someone claims a connected seat, or uses a wrong key | Refused, and no tiles are sent |
| A player drops on their turn | "Let the computer play" appears after the wait. The player returns mid-turn and carries on |
| The host drops | Hosting passes on, and the next round can start |
| Everyone drops | Computers pause. The game continues when someone returns |
| Someone arrives late | They get a computer's seat, tiles, and score right away, and no tiles before they sit down |
| The server restarts mid-round | Everyone reconnects to the same game |

It also covers the waiting room, names, waiting for the next game, "Play again", the
one-tap game, messages that make no sense, and deleting old games.

**4. Browsers.** Playwright opens four browsers, two phone-sized, one tablet, and
one desktop. They create a game, join by link, and play a full round by tapping.
One takes back a play, one goes offline and back, and one closes and reopens. A
second test plays the whole one-tap game. The rest show the page situations that are
hard to reach by playing, such as being caught, and check that nothing runs off the
side of any phone. The desktop and the tablet play in the pinwheel and the phones in Lines, and
the one-tap game has a round in each. It uses the Chrome that's already on the laptop.

**5. By hand, before the family round.** The owner plays one Quick game on a real
phone and a tablet or desktop.

| Step | Expected |
| --- | --- |
| 1. Create a game on the desktop and text yourself the link | The phone opens it to a name box |
| 2. Join on the phone, add two computers, and start | Both screens show the same table. Each shows only its own tiles |
| 3. Play a tile, then take it back | It returns to your hand, and it's your turn again |
| 4. Lock the phone for a minute and unlock it | The desktop shows it as disconnected. The phone returns to the same tiles |
| 5. Close the phone's browser on its turn and wait a minute | The desktop offers "Let the computer play". Tap it, and the game goes on |
| 6. Open the link in a private tab on the phone and tap your name | You're back in your seat, and the table is told |
| 7. Finish the round and tap "See scores" on each | Both screens show the same scores and the next double |
| 8. Finish the game and tap "Play again" | Both are back in the waiting room at the same link |

## 13. Building it

It was built in two PRs, so that the rules could be reviewed on their own: first the
rules (`src/game`) with tests 1 and 2, then the server and screens with tests 3
and 4. What's left is to deploy it and do test 5.
