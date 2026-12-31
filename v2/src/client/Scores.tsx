import type { ReactNode } from "react";
import type { Tile } from "../game/game";
import type { View } from "../game/view";
import { YOU } from "../server/messages";
import type { Send } from "./connection";
import { ComputerMark, Domino, DominoShape, tileName } from "./Domino";
import { Title } from "./Logo";
import { Face } from "./Reactions";
import { Celebration } from "./Scenery";
import { Scene, Tray, useTheme } from "./theme";

/** "Reece wins", "Reece and Ari win", or "You win". */
function winLine(view: View, seats: number[]): string {
  const names = seats.map((seat) => view.players[seat].name);
  const verb = names.length > 1 || names[0] === YOU ? "win" : "wins";
  return `${new Intl.ListFormat("en").format(names)} ${verb}`;
}

const hostOf = (view: View) => view.players.find(({ host }) => host)?.name;
const isHost = (view: View) => view.players[view.seat].host;

interface ScoresProps {
  view: View;
  send: Send;
  reactions: ReactNode;
}

interface MenuScoresProps extends Omit<ScoresProps, "send"> {
  onClose: () => void;
}

/** From the menu, during a round: the totals so far, without this round. */
export const MenuScores = ({ view, reactions, onClose }: MenuScoresProps) => (
  <ScoresPage view={view} heading={roundOf(view)} title="Scores" reactions={reactions}>
    <button type="button" className="go big" onClick={onClose}>
      Back to the table
    </button>
  </ScoresPage>
);

export function RoundScores({ view, send, reactions }: ScoresProps) {
  const { round, nextDouble } = view;
  const title = winLine(view, view.result!.winners);
  return (
    <ScoresPage {...{ view, title, reactions }} heading={roundOf(view)} points="This round">
      <div className="next-double">
        <Domino tile={[nextDouble!, nextDouble!]} size={62} />
        <h2>
          Double {nextDouble}
          <br />
          is next
        </h2>
      </div>
      {isHost(view) ? (
        <button type="button" className="go big" onClick={() => send({ type: "nextRound" })}>
          Start round {round + 1}
        </button>
      ) : (
        <strong role="status">
          Waiting for {hostOf(view)} to start round {round + 1}
        </strong>
      )}
    </ScoresPage>
  );
}

export function FinalScores({ view, send, reactions }: ScoresProps) {
  const winners = view.winners!;
  const title = `${winLine(view, winners)}!`;
  return (
    <>
      <ScoresPage {...{ view, title, reactions }} heading="Final scores" points="Last round" fan>
        <div className="champions">
          {winners.map((seat) => (
            <Face key={seat} avatar={view.players[seat].avatar} size={winners.length > 1 ? 130 : 200} />
          ))}
        </div>
        {isHost(view) ? (
          <button type="button" className="go big" onClick={() => send({ type: "playAgain" })}>
            Play again
          </button>
        ) : (
          <strong role="status">Waiting for {hostOf(view)}</strong>
        )}
      </ScoresPage>
      <Celebration theme={useTheme()} />
    </>
  );
}

const roundOf = ({ round, rounds }: View) => `Round ${round} of ${rounds}`;

interface ScoresPageProps extends Omit<ScoresProps, "send"> {
  heading: string;
  title: string;
  /** What to call the points from one round, if they show. */
  points?: string;
  fan?: boolean;
  /** What to do next. */
  children: ReactNode;
}

/** The totals on one side, and what to do next on the other. */
const ScoresPage = ({ view, heading, title, points, fan, children, reactions }: ScoresPageProps) => (
  <div className="scores">
    <Scene className="standings">
      <div className="heading">
        <span>{heading}</span>
        <Title>{title}</Title>
      </div>
      <div>
        {/* There's only room for it above a short list. */}
        {fan && view.players.length < 6 && <Fan />}
        <Totals view={view} points={points} />
      </div>
    </Scene>
    <Tray className="next beside">
      {children}
      {reactions}
    </Tray>
  </div>
);

/**
 * Everyone's total, lowest first. If there's a heading for the last round's points, it shows them
 * too, and the tiles they came from.
 */
function Totals({ view, points }: { view: View; points?: string }) {
  const rows = view.players
    .map((player, seat) => ({ ...player, seat, added: view.result?.points[seat] }))
    .sort((a, b) => a.total - b.total);
  return (
    <table className="totals">
      <thead>
        <tr>
          <th scope="col">Lowest total wins</th>
          {points && (
            <>
              <th scope="col" className="held">
                Left holding
              </th>
              <th scope="col">{points}</th>
            </>
          )}
          <th scope="col">Total</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ seat, name, avatar, computer, personality, held, added, total }) => (
          <tr key={name}>
            <th scope="row">
              <span>
                <Face avatar={avatar} size={38} seat={seat} />
                <span className="named">
                  {name}
                  {computer && <ComputerMark personality={personality} />}
                </span>
              </span>
            </th>
            {points && (
              <>
                <td className="held">
                  <div>
                    {held.map((tile) => (
                      <Domino key={tileName(tile)} tile={tile} size={28} upright={false} />
                    ))}
                  </div>
                </td>
                <td>+{added}</td>
              </>
            )}
            <td className="total">{total}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Tiles that come up from behind the scores. */
const fan: [Tile, turn: number][] = [
  [[9, 9], -17],
  [[8, 8], 0],
  [[7, 7], 17],
];

const Fan = () => (
  <svg className="fan" viewBox="0 0 600 268" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
    {fan.map(([tile, turn]) => (
      <g key={turn} transform={`rotate(${turn} 300 640) translate(234 22) scale(1.32)`}>
        <g>
          <DominoShape tile={tile} upright />
        </g>
      </g>
    ))}
  </svg>
);
