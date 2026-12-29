import { CloseIcon } from "./Domino";

export type Reading = "rules" | "story";

/** The rules page or Joyce's story, over whatever else is on the screen. */
export function ReadingPage({ page, onClose }: { page: Reading; onClose: () => void }) {
  return (
    <div className={`reading ${page}`}>
      <header>
        <div>
          <h1>{page === "rules" ? "Rules" : "Joyce’s story"}</h1>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <CloseIcon size={26} />
          </button>
        </div>
      </header>
      <main>{page === "rules" ? <Rules /> : <Story />}</main>
    </div>
  );
}

const Rules = () => (
  <>
    <h2>Setup</h2>
    <ul>
      <li>Play with a 9x9 domino set.</li>
      <li>
        Number of players determines number of initial bones (dominoes):
        <ul>
          <li>2 to 4 players: 9 bones each</li>
          <li>5 or 6 players: 8 bones each</li>
          <li>7 or 8 players: 6 bones each</li>
        </ul>
      </li>
      <li>
        Players can pick their pieces but they don’t know what’s under them (mostly random but if
        you happen to observe pieces from previous rounds you can get an advantage).
      </li>
      <li>Bone pile is remaining pieces.</li>
      <li>
        Players can organize their pieces however they like to remember what order they want to
        play in or to trick other players into thinking they have an order.
      </li>
    </ul>
    <h2>Start of play</h2>
    <ul>
      <li>Play each of the double pieces descending from 9x9 to 0x0, one per round.</li>
      <li>
        If no one has the targeted double:
        <ol>
          <li>
            See if anyone has the next lowest double that hasn’t been used yet (e.g. looking for
            double 6, no one has it, look for double 5 if it hasn’t already started a game).
          </li>
          <li>
            If no one has any of the remaining unused doubles, everyone draws a bone and the
            target matching process begins again.
          </li>
          <li>
            If there are not enough bones for every player to have one, have the players with the
            lowest scores draw a bone and repeat the above process.
          </li>
        </ol>
      </li>
      <li>
        Player who played the targeted double must follow the rules on playing a double below (see
        “Each turn”), EXCEPT that they do not have to place a penny if they don’t have a following
        domino.
      </li>
      <li>Turns go clockwise from starting player.</li>
    </ul>
    <h2>Each turn</h2>
    <ul>
      <li>Players must always play if they have an eligible domino.</li>
      <li>
        Each player should play a domino from their hand on either their line or another player’s
        line that has a penny.
      </li>
      <li>
        To play a domino, one side of it must match the number of pips on the end of the line they
        want to play on.
      </li>
      <li>
        If you play a domino on another player’s line and do have another domino that could be
        used on your line, then you state “could play on my own, but am instead playing on X’s”
        where X is the other player.
      </li>
      <li>
        If you play a domino on another player’s line and do not have a domino that could be used
        on your line, then you must put a penny on your line.
      </li>
      <li>If a player plays on their line, they can remove a penny if present.</li>
      <li>
        If a player has no domino to play, they must draw a bone. If it fits, they play it right
        away, and playing it on their own line saves them from a penny. If it doesn’t fit, they
        add it to their hand and put a penny on their line.
      </li>
      <li>
        Special rules for playing doubles:
        <ul>
          <li>
            If played with another domino with the same number of pips on one side, rules are the
            same as normal.
          </li>
          <li>
            If played without another domino, you do not have to draw a bone, but you must put a
            penny on your line. The exception is a double on another player’s line when you could
            have played on your own: then there’s no penny.
          </li>
        </ul>
      </li>
    </ul>
    <h2>Win condition per round</h2>
    <ul>
      <li>
        Either one player has no remaining pieces or there are no bones left and no one can play a
        tile.
      </li>
      <li>
        Player must state that they are “walking” when they have one piece remaining and it can be
        played unconditionally (e.g. on their domino line with no pennies present). If they do
        not, another player can call them out and they must draw two dominoes.
      </li>
      <li>Round score is derived from the number of pips remaining in their hand.</li>
    </ul>
    <p>Overall winner is the player with the lowest sum of all round scores.</p>
  </>
);

const Story = () => (
  <>
    <p>
      Joyce Dominoes is a variant of Mexican Train Dominoes inspired by the memory of Joyce Wilson
      (1933-2019). Grandma Joyce is one of my heroes. She taught me how to be decent with people
      when I was young and how to be gracious despite adversity as an adult. She absolutely adored
      us grandchildren and always had a supply of ginger ale and Klondike bars to treat us with.
      On the other hand, her background as a teacher meant she would never let us get too far out
      of line.
    </p>
    <p>
      Every year for over 20 years, we would travel to Oceanside to spend time as a family. In the
      evening after dinner, we would play dominoes in a style I’ve never seen exactly replicated.
    </p>
    <p>
      Come play dominoes the way Joyce intended it. It’s perfectly normal to be on a call with
      your friends and family while you play.
    </p>
  </>
);
