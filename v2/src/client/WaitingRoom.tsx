import { type ReactNode, useState } from "react";
import { PERSONALITIES, type Personality } from "../game/view";
import { MAX_SEATS, type Message, type SeatInfo, type WaitingRoomScreen, YOU } from "../server/messages";
import { useWindowSize } from "./browser";
import type { Send } from "./connection";
import { CloseIcon, DownIcon, PlusIcon, UpIcon, personalityLabel } from "./Domino";
import { Arrival, NameForm, SeatName } from "./Join";
import { Logo } from "./Logo";
import { Scene, Tray, themeLabel } from "./theme";

interface WaitingRoomProps {
  screen: WaitingRoomScreen;
  send: Send;
  menu: ReactNode;
}

const lengths = { quick: "Quick, 3 rounds", full: "Full, 10 rounds" };

export function WaitingRoom({ screen, send, menu }: WaitingRoomProps) {
  const { seats, seat, length, theme } = screen;
  const wide = useWindowSize().width >= 860;
  const [copied, setCopied] = useState(false);
  const [naming, setNaming] = useState(false);
  const [you, setYou] = useState({ name: "", avatar: seats[seat].avatar });
  const isHost = seats[seat].host;
  const host = seats.find((each) => each.host)?.name;
  const unnamed = seats[seat].name === YOU;

  async function share() {
    // Phones have a share menu. If it's closed without sharing, there's nothing to do.
    if (!wide && navigator.share) {
      return navigator.share({ title: "Joyce Dominoes", url: location.href }).catch(() => {});
    }
    await navigator.clipboard.writeText(location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2_000);
  }
  const shareLabel = copied ? "Link copied" : wide ? "Copy link" : "Share link";
  // In a one-tap game, nobody has asked for your name yet, and the people you invite will see it.
  const startSharing = () => (unnamed ? setNaming(true) : share());

  if (naming && unnamed) {
    return (
      <Arrival headline="Who’s inviting?">
        <NameForm
          you={you}
          taken={seats.filter((_, i) => i !== seat).map(({ avatar }) => avatar)}
          onChange={setYou}
          button={shareLabel}
          onSubmit={() => {
            send({ type: "setName", ...you });
            if (you.name.trim()) share();
          }}
        />
      </Arrival>
    );
  }

  const control = (label: string, icon: ReactNode, message: Message, disabled = false) => (
    <button
      type="button"
      className="icon-button"
      disabled={disabled}
      aria-label={label}
      onClick={() => send(message)}
    >
      {icon}
    </button>
  );
  const personalityMenu = ({ name, personality }: SeatInfo) => (
    <select
      aria-label={`${name}’s personality`}
      value={personality!}
      onChange={({ target }) =>
        send({ type: "setPersonality", seat: name, personality: target.value as Personality })
      }
    >
      {PERSONALITIES.map((each) => (
        <option key={each} value={each}>
          {personalityLabel[each]}
        </option>
      ))}
    </select>
  );
  const list = (
    <ol>
      {seats.map((each, i) => {
        const { name } = each;
        const isLast = i === seats.length - 1;
        return (
          <li key={name} className="row">
            <SeatName seat={each} menu={isHost && each.personality && personalityMenu(each)} />
            {i === seat && !isHost && <span className="note">you</span>}
            {each.offline && <span className="note">offline</span>}
            {isHost && (
              <span className="controls">
                {control(`Move ${name} up`, <UpIcon />, { type: "moveSeat", seat: name, by: -1 }, i === 0)}
                {control(`Move ${name} down`, <DownIcon />, { type: "moveSeat", seat: name, by: 1 }, isLast)}
                {each.host ? (
                  <span className="icon-button" />
                ) : (
                  control(`Remove ${name}`, <CloseIcon />, { type: "remove", seat: name })
                )}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
  const addComputer = isHost && seats.length < MAX_SEATS && (
    <button type="button" className="add" onClick={() => send({ type: "addComputer" })}>
      <PlusIcon />
      Add a computer
    </button>
  );
  const start = isHost ? (
    <>
      <TwoWay
        label="Game length"
        options={lengths}
        picked={length}
        onPick={(length) => send({ type: "setLength", length })}
      />
      <TwoWay
        label="Theme"
        options={themeLabel}
        picked={theme}
        onPick={(theme) => send({ type: "setTheme", theme })}
      />
      <button
        type="button"
        className="go big"
        disabled={seats.length < 2}
        onClick={() => send({ type: "start" })}
      >
        Start game
      </button>
    </>
  ) : (
    <div className="waiting" role="status">
      <strong>Waiting for {host} to start</strong>
      <span>{lengths[length]}</span>
      <span>{themeLabel[theme]}</span>
    </div>
  );

  if (wide) {
    return (
      <div className="waiting-room wide">
        <Scene className="about">
          <h1>
            <Logo />
          </h1>
          <div className="setup">
            <div className="link">
              <span>{location.host + location.pathname}</span>
              <button type="button" className="plain" onClick={startSharing}>
                {shareLabel}
              </button>
            </div>
            {start}
          </div>
        </Scene>
        <Tray className="people beside">
          {menu}
          {list}
          {addComputer}
        </Tray>
      </div>
    );
  }
  return (
    <div className="waiting-room">
      <Scene className="about">
        <header>
          <h1>
            <Logo />
          </h1>
          {menu}
        </header>
        <button type="button" className="plain big" onClick={startSharing}>
          {shareLabel}
        </button>
        {list}
        {addComputer}
      </Scene>
      <Tray className="setup">{start}</Tray>
    </div>
  );
}

interface TwoWayProps<T extends string> {
  label: string;
  /** What to call each option. */
  options: Record<T, string>;
  picked: T;
  onPick: (option: T) => void;
}

/** A setting with two options, side by side. */
const TwoWay = <T extends string>({ label, options, picked, onPick }: TwoWayProps<T>) => (
  <div className="two-way" role="group" aria-label={label}>
    {(Object.keys(options) as T[]).map((option) => (
      <button
        key={option}
        type="button"
        aria-pressed={option === picked}
        onClick={() => onPick(option)}
      >
        {options[option]}
      </button>
    ))}
  </div>
);
