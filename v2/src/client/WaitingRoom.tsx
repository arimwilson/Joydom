import { type ReactNode, useState } from "react";
import { MAX_SEATS, NO_NAME, type WaitingRoomScreen } from "../server/messages";
import { savedName, useWindowSize } from "./browser";
import type { Send } from "./connection";
import { CloseIcon, ComputerMark, DownIcon, PlusIcon, SeatPips, UpIcon } from "./Domino";
import { Arrival, NameForm } from "./Join";

interface WaitingRoomProps {
  screen: WaitingRoomScreen;
  send: Send;
  menu: ReactNode;
}

const lengths = { quick: "Quick, 3 rounds", full: "Full, 10 rounds" };

export function WaitingRoom({ screen, send, menu }: WaitingRoomProps) {
  const { seats, seat, length } = screen;
  const wide = useWindowSize().width >= 860;
  const [copied, setCopied] = useState(false);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const isHost = seats[seat].host;
  const host = seats.find((each) => each.host)?.name;
  const unnamed = seats[seat].name === NO_NAME;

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
          name={name}
          onName={setName}
          seat={seat}
          button={shareLabel}
          onSubmit={() => {
            send({ type: "setName", name });
            if (!name.trim()) return;
            savedName.set(name);
            share();
          }}
        />
      </Arrival>
    );
  }

  const list = (
    <ol>
      {seats.map((each, i) => (
        <li key={each.name} className="row">
          <SeatPips seat={i} />
          <strong>{each.name}</strong>
          {each.computer && <ComputerMark />}
          {each.host && <span className="note">host</span>}
          {i === seat && !isHost && <span className="note">you</span>}
          {each.offline && <span className="note">offline</span>}
          {isHost && (
            <span className="controls">
              <button
                type="button"
                className="icon-button"
                disabled={i === 0}
                aria-label={`Move ${each.name} up`}
                onClick={() => send({ type: "moveSeat", seat: each.name, by: -1 })}
              >
                <UpIcon />
              </button>
              <button
                type="button"
                className="icon-button"
                disabled={i === seats.length - 1}
                aria-label={`Move ${each.name} down`}
                onClick={() => send({ type: "moveSeat", seat: each.name, by: 1 })}
              >
                <DownIcon />
              </button>
              {each.host ? (
                <span className="icon-button" />
              ) : (
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Remove ${each.name}`}
                  onClick={() => send({ type: "remove", seat: each.name })}
                >
                  <CloseIcon />
                </button>
              )}
            </span>
          )}
        </li>
      ))}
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
      <div className="lengths" role="group" aria-label="Game length">
        {(["quick", "full"] as const).map((each) => (
          <button
            key={each}
            type="button"
            aria-pressed={length === each}
            onClick={() => send({ type: "setLength", length: each })}
          >
            {lengths[each]}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="gold big"
        disabled={seats.length < 2}
        onClick={() => send({ type: "start" })}
      >
        Start game
      </button>
    </>
  ) : (
    <div className="waiting" role="status">
      <strong>Waiting for {host} to start</strong>
      <span className="quiet">{lengths[length]}</span>
    </div>
  );

  if (wide) {
    return (
      <div className="waiting-room wide">
        <div className="about">
          <h1>
            Joyce
            <br />
            Dominoes
          </h1>
          <div className="setup">
            <div className="link">
              <span>{location.host + location.pathname}</span>
              <button type="button" onClick={startSharing}>
                {shareLabel}
              </button>
            </div>
            {start}
          </div>
        </div>
        <div className="people">
          {menu}
          {list}
          {addComputer}
        </div>
      </div>
    );
  }
  return (
    <div className="waiting-room">
      <header>
        <h1>Joyce Dominoes</h1>
        {menu}
      </header>
      <button type="button" className="outlined bright share" onClick={startSharing}>
        {shareLabel}
      </button>
      {list}
      {addComputer}
      <div className="setup">{start}</div>
    </div>
  );
}
