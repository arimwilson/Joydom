import { type FormEvent, type ReactNode, useState } from "react";
import { type JoinScreen, MAX_NAME, MAX_SEATS, type SeatInfo } from "../server/messages";
import { savedName } from "./browser";
import type { Send } from "./connection";
import { ComputerMark, SeatPips } from "./Domino";

/** A headline on one side, and what to do on the other. */
export function Arrival({ headline, children }: { headline: string; children: ReactNode }) {
  return (
    <div className="arrival">
      <div className="headline">
        <span>Joyce Dominoes</span>
        <h1>{headline}</h1>
      </div>
      <div className="panel">{children}</div>
    </div>
  );
}

/** What you see at a game's link until you have a seat. */
export function Join({ screen, send }: { screen: JoinScreen; send: Send }) {
  const { started, seats, waitingAs } = screen;
  const [name, setName] = useState(savedName.get);
  const host = seats.find((seat) => seat.host)?.name;
  const computers = seats.filter((seat) => seat.computer);
  const offline = seats.filter((seat) => !seat.computer && seat.offline);
  const full = started ? computers.length === 0 : seats.length >= MAX_SEATS;
  const sitDown = () => {
    savedName.set(name);
    send({ type: "join", name });
  };

  const comingBack = offline.length > 0 && (
    <>
      <h2>Coming back?</h2>
      {offline.map((seat) => (
        <SeatButton
          key={seat.name}
          seat={seat}
          number={seats.indexOf(seat)}
          action="That’s me"
          onClick={() => send({ type: "comeBack", seat: seat.name })}
        />
      ))}
    </>
  );

  if (waitingAs && full) {
    return (
      <Arrival headline="You’re in the next game">
        <p>
          Every seat is taken right now. Keep this page open, and you’ll sit down when {host}{" "}
          starts another.
        </p>
        <div className="row">
          <strong>{waitingAs}</strong>
          <span className="note">you</span>
        </div>
        {started && comingBack}
      </Arrival>
    );
  }

  const saveSeat = (
    <>
      <p>Every seat is taken right now.</p>
      <NameForm name={name} onName={setName} button="Save me a seat" onSubmit={sitDown} />
    </>
  );
  if (full && (!started || offline.length === 0)) {
    return <Arrival headline="Join the next game">{saveSeat}</Arrival>;
  }

  if (!started) {
    return (
      <Arrival headline={host ? `${host} saved you a seat` : "Pull up a chair"}>
        {seats.map((seat, i) => (
          <div key={seat.name} className="row">
            <SeatPips seat={i} />
            <SeatName seat={seat} />
          </div>
        ))}
        <NameForm
          name={name}
          onName={setName}
          seat={seats.length}
          button="Sit down"
          onSubmit={sitDown}
        />
      </Arrival>
    );
  }

  return (
    <Arrival headline={`${host}’s game has started`}>
      {comingBack}
      {comingBack && <h2>New here?</h2>}
      {full ? (
        saveSeat
      ) : (
        <>
          <NameBox name={name} onName={setName} />
          {computers.map((seat) => (
            <SeatButton
              key={seat.name}
              seat={seat}
              number={seats.indexOf(seat)}
              action="Take over"
              onClick={() => {
                savedName.set(name);
                send({ type: "takeOver", seat: seat.name, name });
              }}
            />
          ))}
        </>
      )}
    </Arrival>
  );
}

const SeatName = ({ seat }: { seat: SeatInfo }) => (
  <>
    <strong>{seat.name}</strong>
    {seat.computer && <ComputerMark />}
    {seat.host && <span className="note">host</span>}
  </>
);

interface SeatButtonProps {
  seat: SeatInfo;
  number: number;
  action: string;
  onClick: () => void;
}

const SeatButton = ({ seat, number, action, onClick }: SeatButtonProps) => (
  <button type="button" className="row" onClick={onClick}>
    <SeatPips seat={number} />
    <strong>{seat.name}</strong>
    {seat.computer && <ComputerMark />}
    <span className="action">{action}</span>
  </button>
);

interface NameBoxProps {
  name: string;
  onName: (name: string) => void;
  /** The seat you'd get, if you'd get one now. */
  seat?: number;
}

const NameBox = ({ name, onName, seat }: NameBoxProps) => (
  <label className="row">
    {seat !== undefined && <SeatPips seat={seat} />}
    <input
      type="text"
      value={name}
      onChange={(event) => onName(event.target.value)}
      maxLength={MAX_NAME}
      autoComplete="off"
      aria-label="Your name"
      placeholder="Your name"
    />
  </label>
);

interface NameFormProps extends NameBoxProps {
  button: string;
  onSubmit: () => void;
}

export function NameForm({ button, onSubmit, ...box }: NameFormProps) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };
  return (
    <form onSubmit={submit}>
      <NameBox {...box} />
      <button type="submit" className="gold big">
        {button}
      </button>
    </form>
  );
}
