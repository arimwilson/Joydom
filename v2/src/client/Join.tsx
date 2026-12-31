import { type FormEvent, type ReactNode, useState } from "react";
import { AVATARS, type Avatar } from "../game/view";
import { type JoinScreen, MAX_NAME, MAX_SEATS, type SeatInfo } from "../server/messages";
import { AvatarPicker } from "./AvatarPicker";
import { savedAvatar, savedName } from "./browser";
import type { Send } from "./connection";
import { ComputerMark } from "./Domino";
import { Logo, Title } from "./Logo";
import { Face } from "./Reactions";
import { Scene, Tray } from "./theme";

/** A headline on one side, and what to do on the other. */
export function Arrival({ headline, children }: { headline: string; children: ReactNode }) {
  return (
    <div className="arrival">
      <Scene className="headline">
        <Logo />
        {/* So that "Player 1" never splits in two */}
        <Title>{headline.replace(/ (?=\d)/g, "\u00a0")}</Title>
      </Scene>
      <Tray className="panel beside">{children}</Tray>
    </div>
  );
}

/** What you see at a game's link until you have a seat. */
export function Join({ screen, send }: { screen: JoinScreen; send: Send }) {
  const { started, seats, waitingAs } = screen;
  const taken = seats.map((seat) => seat.avatar);
  const [you, setYou] = useState(() => ({ name: savedName.get(), avatar: firstPick(taken) }));
  const host = seats.find((seat) => seat.host)?.name;
  const computers = seats.filter((seat) => seat.computer);
  const offline = seats.filter((seat) => seat.offline);
  const full = started ? computers.length === 0 : seats.length >= MAX_SEATS;
  const sitDown = () => send({ type: "join", ...you });

  const comingBack = started && offline.length > 0 && (
    <>
      <h2>Coming back?</h2>
      {offline.map((seat) => (
        <SeatButton
          key={seat.name}
          seat={seat}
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
        {comingBack}
      </Arrival>
    );
  }

  const saveSeat = (
    <>
      <p>Every seat is taken right now.</p>
      <NameForm {...{ you, taken }} onChange={setYou} button="Save me a seat" onSubmit={sitDown} />
    </>
  );
  if (full && !comingBack) {
    return <Arrival headline="Join the next game">{saveSeat}</Arrival>;
  }

  if (!started) {
    return (
      <Arrival headline={host ? `${host} saved you a seat` : "Pull up a chair"}>
        {seats.map((seat) => (
          <div key={seat.name} className="row">
            <SeatName seat={seat} />
          </div>
        ))}
        <NameForm {...{ you, taken }} onChange={setYou} button="Sit down" onSubmit={sitDown} />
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
          <NameBox {...{ you, taken }} onChange={setYou} />
          {computers.map((seat) => (
            <SeatButton
              key={seat.name}
              seat={seat}
              action="Take over"
              onClick={() => send({ type: "takeOver", seat: seat.name, ...you })}
            />
          ))}
        </>
      )}
    </Arrival>
  );
}

interface SeatNameProps {
  seat: SeatInfo;
  /** What the host sees in place of a computer's personality. */
  menu?: ReactNode;
}

export const SeatName = ({ seat, menu }: SeatNameProps) =>
  seat.computer ? (
    <span className="computer">
      <Face avatar={seat.avatar} size={42} />
      <strong>{seat.name}</strong>
      <ComputerMark personality={menu ? null : seat.personality} />
      {menu}
    </span>
  ) : (
    <>
      <Face avatar={seat.avatar} size={42} />
      <strong>{seat.name}</strong>
      {seat.host && <span className="note">host</span>}
    </>
  );

interface SeatButtonProps {
  seat: SeatInfo;
  action: string;
  onClick: () => void;
}

const SeatButton = ({ seat, action, onClick }: SeatButtonProps) => (
  <button type="button" className="row" onClick={onClick}>
    <SeatName seat={seat} />
    <span className="action">{action}</span>
  </button>
);

interface You {
  name: string;
  avatar: Avatar;
}

/** Your last avatar if nobody has it, or one of the others. */
function firstPick(taken: Avatar[]): Avatar {
  const free = AVATARS.filter((avatar) => !taken.includes(avatar));
  const last = savedAvatar.get();
  return last && free.includes(last) ? last : free[Math.floor(Math.random() * free.length)];
}

interface NameBoxProps {
  you: You;
  taken: Avatar[];
  onChange: (you: You) => void;
}

/** Your name, and the avatars to choose from. */
const NameBox = ({ you, taken, onChange }: NameBoxProps) => (
  <>
    <label className="row">
      <Face avatar={you.avatar} size={42} />
      <input
        type="text"
        value={you.name}
        onChange={(event) => onChange({ ...you, name: event.target.value })}
        maxLength={MAX_NAME}
        autoComplete="off"
        aria-label="Your name"
        placeholder="Your name"
      />
    </label>
    <AvatarPicker
      picked={you.avatar}
      taken={taken}
      onPick={(avatar) => onChange({ ...you, avatar })}
    />
  </>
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
      <button type="submit" className="go big">
        {button}
      </button>
    </form>
  );
}
