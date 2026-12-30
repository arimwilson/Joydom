import { useEffect, useRef, useState } from "react";
import type { Message, Reacted, Screen, Update } from "../server/messages";
import { times } from "../server/times";
import { keys, savedAvatar, savedName } from "./browser";
import { useReactions } from "./Reactions";

/** How long to wait for an answer to "still here" before giving up on a connection. */
const answerWithin = 5_000;
const longestWait = 10_000;

interface Listener {
  onUpdate: (update: Update) => void;
  onReacted: (reacted: Reacted) => void;
  onOnline: (online: boolean) => void;
}

/** Keeps a live connection to a game, and makes a new one whenever it drops (§6). */
function connect(code: string, { onUpdate, onReacted, onOnline }: Listener) {
  let socket: WebSocket | null = null;
  let key = keys.get(code);
  let failures = 0;
  let stopped = false;
  /** Set while something we sent hasn't been answered. Until then, more taps are ignored. */
  let onAnswer: (() => void) | null = null;
  let retry: ReturnType<typeof setTimeout>;
  let giveUp: ReturnType<typeof setTimeout>;

  function open() {
    clearTimeout(retry);
    const opened = new WebSocket(`${location.origin.replace("http", "ws")}/api/games/${code}`);
    socket = opened;
    giveUp = setTimeout(drop, longestWait);
    opened.onopen = () => opened.send(JSON.stringify({ type: "hello", key } satisfies Message));
    opened.onmessage = ({ data }) => {
      clearTimeout(giveUp);
      if (data === "pong") return;
      const message: Update | Reacted = JSON.parse(data);
      if ("reaction" in message) onReacted(message);
      else receive(message);
    };
    opened.onclose = drop;
  }

  function receive(update: Update) {
    const { screen } = update;
    failures = 0;
    key = update.key ?? key;
    if (update.refused !== undefined) answered();
    // Only a key with a seat is worth keeping. Another tab may have saved one that has.
    if (key && (screen.type !== "join" || screen.waitingAs)) keys.set(code, key);
    if (screen.type === "removed") keys.forget(code);
    if (screen.type === "noGame") stop();
    onOnline(true);
    onUpdate(update);
  }

  function answered() {
    onAnswer?.();
    onAnswer = null;
  }

  function drop() {
    if (!socket) return;
    socket.onclose = socket.onmessage = null;
    socket.close();
    socket = null;
    answered();
    clearTimeout(giveUp);
    if (stopped) return;
    onOnline(false);
    retry = setTimeout(open, failures === 0 ? 0 : Math.min(longestWait, 500 * 2 ** failures));
    failures++;
  }

  /** Says "still here". A connection that doesn't answer is dead, even if it looks open. */
  function ping() {
    if (socket?.readyState !== WebSocket.OPEN) return;
    socket.send("ping");
    clearTimeout(giveUp);
    giveUp = setTimeout(drop, answerWithin);
  }

  /** The phone woke up, or the network is back. */
  function wake() {
    if (document.visibilityState !== "visible") return;
    if (socket) ping();
    else open();
  }

  function stop() {
    stopped = true;
    clearTimeout(retry);
    clearTimeout(giveUp);
    clock.terminate();
    document.removeEventListener("visibilitychange", wake);
    removeEventListener("online", wake);
    removeEventListener("offline", drop);
  }

  // Browsers slow down a page's own timers while its tab is hidden, such as behind a video call.
  // A worker's timers keep time, so you stay connected.
  const tick = `setInterval(() => postMessage(null), ${times.stillHere})`;
  const clock = new Worker(URL.createObjectURL(new Blob([tick])));
  clock.onmessage = ping;
  document.addEventListener("visibilitychange", wake);
  addEventListener("online", wake);
  addEventListener("offline", drop);
  open();

  return {
    async send(message: Message) {
      if (socket?.readyState !== WebSocket.OPEN) return;
      // Reactions don't get an answer, so they don't wait for one either.
      if (message.type === "react") return socket.send(JSON.stringify(message));
      if (onAnswer && message.type !== "leave") return;
      if ("name" in message) savedName.set(message.name);
      if ("avatar" in message && message.avatar) savedAvatar.set(message.avatar);
      socket.send(JSON.stringify(message));
      await new Promise<void>((resolve) => (onAnswer = resolve));
    },
    close() {
      stop();
      drop();
    },
  };
}

/** It's done once the server has answered, whatever the answer, or once there won't be one. */
export type Send = (message: Message) => Promise<void>;

/** The game at this code: its latest screen and reactions, whether we're connected, and how to act. */
export function useGame(code: string, onRefused: (reason: string) => void) {
  const [screen, setScreen] = useState<Screen | null>(null);
  const [online, setOnline] = useState(true);
  const [reactions, addReaction] = useReactions();
  const connection = useRef<ReturnType<typeof connect>>(null);

  useEffect(() => {
    const opened = connect(code, {
      onOnline: setOnline,
      onReacted: addReaction,
      onUpdate(update) {
        setScreen(update.screen);
        if (update.refused) onRefused(update.refused);
      },
    });
    connection.current = opened;
    return () => opened.close();
  }, [code]);

  const send: Send = async (message) => connection.current?.send(message);
  return { screen, reactions, online, send };
}
