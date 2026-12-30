import type { CSSProperties, ReactNode } from "react";
import type { Tile } from "../game/game";
import type { View } from "../game/view";
import { YOU } from "../server/messages";
import type { Send } from "./connection";
import { ComputerMark, Domino, DominoShape } from "./Domino";
import { Face } from "./Reactions";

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
export function MenuScores({ view, reactions, onClose }: MenuScoresProps) {
  return (
    <div className="scores">
      <div className="standings">
        <Heading round={`Round ${view.round} of ${view.rounds}`} title="Scores" />
        <Totals view={view} />
      </div>
      <div className="next tray beside">
        <button type="button" className="go big" onClick={onClose}>
          Back to the table
        </button>
        {reactions}
      </div>
    </div>
  );
}

export function RoundScores({ view, send, reactions }: ScoresProps) {
  const double = view.nextDouble!;
  return (
    <div className="scores">
      <div className="standings">
        <Heading
          round={`Round ${view.round} of ${view.rounds}`}
          title={winLine(view, view.result!.winners)}
        />
        <Totals view={view} points="This round" />
      </div>
      <div className="next tray beside">
        <div className="next-double">
          <Domino tile={[double, double]} size={62} />
          <h2>
            Double {double}
            <br />
            is next
          </h2>
        </div>
        {isHost(view) ? (
          <button type="button" className="go big" onClick={() => send({ type: "nextRound" })}>
            Start round {view.round + 1}
          </button>
        ) : (
          <strong role="status">
            Waiting for {hostOf(view)} to start round {view.round + 1}
          </strong>
        )}
        {reactions}
      </div>
    </div>
  );
}

export function FinalScores({ view, send, reactions }: ScoresProps) {
  return (
    <div className="final">
      <div className="winner">
        <Heading round="Final scores" title={`${winLine(view, view.winners!)}!`} />
        <Fan />
      </div>
      <div className="results">
        <Totals view={view} points="Last round" />
        <div className="again tray">
          {isHost(view) ? (
            <button type="button" className="go big" onClick={() => send({ type: "playAgain" })}>
              Play again
            </button>
          ) : (
            <strong role="status">Waiting for {hostOf(view)}</strong>
          )}
          {reactions}
        </div>
      </div>
    </div>
  );
}

/** The longest word decides how big the title is, so that it fits on one line. */
const Heading = ({ round, title }: { round: string; title: string }) => {
  const longest = Math.max(...title.split(" ").map((word) => word.length));
  return (
    <div className="heading">
      <span>{round}</span>
      <h1 className="toy" style={{ "--longest": longest } as CSSProperties}>
        {title}
      </h1>
    </div>
  );
};

/** Everyone's total, lowest first, and what the last round added if there's a heading for it. */
function Totals({ view, points }: { view: View; points?: string }) {
  const rows = view.players
    .map((player, seat) => ({ ...player, seat, added: view.result?.points[seat] }))
    .sort((a, b) => a.total - b.total);
  return (
    <table className="totals">
      <thead>
        <tr>
          <th scope="col">Lowest total wins</th>
          {points && <th scope="col">{points}</th>}
          <th scope="col">Total</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ seat, name, avatar, computer, personality, added, total }) => (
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
            {points && <td>+{added}</td>}
            <td className="total">{total}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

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
