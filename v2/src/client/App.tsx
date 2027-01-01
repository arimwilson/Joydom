import { useEffect, useState } from "react";
import type { Tile } from "../game/game";
import type { View } from "../game/view";
import { keys, savedAvatar, savedName, savedTheme, usePath } from "./browser";
import { type Send, useGame } from "./connection";
import { Home } from "./Home";
import { Arrival, Join } from "./Join";
import { Menu, type MenuItem } from "./Menu";
import { Flights, ReactionsProvider, useReactionBar } from "./Reactions";
import { type Reading, ReadingPage } from "./Reading";
import { FinalScores, MenuScores, RoundScores } from "./Scores";
import { playEffect } from "./sound";
import { useMuteItems, useSound, useTaps } from "./sound/useSound";
import { Table, useDrawn } from "./Table";
import { Themed } from "./theme";
import { WaitingRoom } from "./WaitingRoom";

/** How long an error stays, in milliseconds. */
const NOTICE = 5_000;

export function App() {
  const [path, go] = usePath();
  const [reading, setReading] = useState<Reading | null>(null);
  const [problem, setProblem] = useState<{ text: string } | null>(null);
  const code = path.match(/^\/g\/(\w+)/)?.[1];
  useTaps();

  // Errors go away by themselves, or when you tap them.
  useEffect(() => {
    if (!problem) return;
    const timer = setTimeout(() => setProblem(null), NOTICE);
    return () => clearTimeout(timer);
  }, [problem]);

  async function create(url: string, you?: Record<string, string>) {
    try {
      const body = new URLSearchParams({ ...you, theme: savedTheme.get() });
      const response = await fetch(url, { method: "POST", body });
      const made = (await response.json()) as { code: string; key: string };
      if (you) keys.set(made.code, made.key);
      go(`/g/${made.code}`);
    } catch {
      setProblem({ text: "Couldn’t connect. Try again." });
    }
  }
  const createGame = () => create("/api/games");
  const playComputer = () =>
    create("/api/one-tap-games", { name: savedName.get(), avatar: savedAvatar.get() ?? "" });

  return (
    <>
      {code ? (
        <GamePage
          key={code}
          code={code}
          onHome={() => go("/")}
          onCreate={createGame}
          onRead={setReading}
          onProblem={(text) => setProblem({ text })}
        />
      ) : (
        <Themed theme={savedTheme.get()}>
          <Home onCreate={createGame} onPlayComputer={playComputer} onRead={setReading} />
        </Themed>
      )}
      {reading && <ReadingPage page={reading} onClose={() => setReading(null)} />}
      <div role="alert">
        {problem && (
          <button type="button" className="notice" onClick={() => setProblem(null)}>
            <svg width="26" height="26" viewBox="0 0 26 26" role="img" aria-label="Problem:">
              <circle cx="13" cy="13" r="13" fill="var(--problem)" />
              <path d="M13 6.5v7.5M13 18.9v.2" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
            </svg>
            <span>{problem.text}</span>
          </button>
        )}
      </div>
    </>
  );
}

interface GamePageProps {
  code: string;
  onHome: () => void;
  onCreate: () => void;
  onRead: (page: Reading) => void;
  onProblem: (text: string) => void;
}

function GamePage({ code, onHome, onCreate, onRead, onProblem }: GamePageProps) {
  const { screen, reactions, online, send } = useGame(code, (reason) => {
    onProblem(reason);
    playEffect("wontFit");
  });
  useSound(screen);
  const theme = screen && "theme" in screen ? screen.theme : savedTheme.get();
  const seated = screen?.type === "waitingRoom" || screen?.type === "table";
  useEffect(() => {
    if (seated) savedTheme.set(theme);
  }, [seated, theme]);
  return (
    <Themed theme={theme}>
      <ReactionsProvider value={reactions}>
        <GameScreen {...{ screen, online, send, code, onHome, onCreate, onRead }} />
        <Flights />
        <div role="status">
          {!online && (
            <div className="notice">
              <svg className="spin" width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
                <path d="M13 3a10 10 0 1 1-10 10" />
              </svg>
              <span>Reconnecting</span>
            </div>
          )}
        </div>
      </ReactionsProvider>
    </Themed>
  );
}

type GameScreenProps = Omit<GamePageProps, "onProblem"> &
  Omit<ReturnType<typeof useGame>, "reactions">;

function GameScreen({ screen, online, send, code, onHome, onCreate, onRead }: GameScreenProps) {
  const removed = screen?.type === "removed";
  useEffect(() => {
    if (removed) onHome();
  }, [removed]);

  const leave = () => {
    send({ type: "leave" });
    onHome();
  };
  const menu: MenuItem[] = [
    ["Rules", () => onRead("rules")],
    ["Joyce’s story", () => onRead("story")],
    ...useMuteItems(),
    ["Leave game", leave],
  ];

  switch (screen?.type) {
    case "noGame":
      return (
        <Arrival headline="No game here">
          <p>{screen.oldVersion ? "This game is from an older version." : "The link is wrong."}</p>
          <button type="button" className="go big" onClick={onCreate}>
            Create a game
          </button>
        </Arrival>
      );
    case "join":
      return <Join screen={screen} send={send} />;
    case "waitingRoom":
      return <WaitingRoom screen={screen} send={send} menu={<Menu items={menu} />} />;
    case "table": {
      const { game, view } = screen;
      return <AtTable key={`${game} ${view.round}`} {...{ view, online, send, code, menu }} />;
    }
    default:
      return null;
  }
}

interface AtTableProps {
  view: View;
  code: string;
  online: boolean;
  send: Send;
  menu: MenuItem[];
}

/** The table, or the scores if you've asked to see them. It starts over every round. */
function AtTable({ view, code, online, send, menu }: AtTableProps) {
  // When a round starts or ends, everyone goes back to the table.
  const now = `${view.round} ${view.result ? "over" : "playing"}`;
  const [scoresAt, setScoresAt] = useState("");
  const { bar: reactions, showing, smiley } = useReactionBar(view, send);
  // These are here, not in Table, so that they're the same after you look at the scores.
  const [tapped, setTapped] = useState<Tile | null>(null);
  const drawn = useDrawn(view, setTapped);
  const myTurn = view.turn === view.seat;
  // So that you can see it from another tab.
  useEffect(() => {
    const { title } = document;
    if (myTurn) document.title = `Your turn · ${title}`;
    return () => void (document.title = title);
  }, [myTurn]);
  if (scoresAt === now) {
    if (view.result) {
      const Scores = view.winners ? FinalScores : RoundScores;
      return (
        <>
          <Scores {...{ view, send, reactions }} />
          <div className="corner">
            <Menu items={menu} />
          </div>
        </>
      );
    }
    return <MenuScores {...{ view, reactions }} onClose={() => setScoresAt("")} />;
  }
  const seeScores = () => setScoresAt(now);
  return (
    <Table
      view={view}
      code={code}
      send={send}
      online={online}
      tapped={tapped}
      onTap={setTapped}
      drawn={drawn}
      menu={menu}
      reactions={showing && reactions}
      smiley={smiley}
      onSeeScores={seeScores}
    />
  );
}
