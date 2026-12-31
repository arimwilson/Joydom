// Connects the sound to the game (docs/design/sound.md §3).

import { useEffect, useRef, useSyncExternalStore } from "react";
import type { Screen } from "../../server/messages";
import { savedMute } from "../browser";
import type { MenuItem } from "../Menu";
import { heard } from "./heard";
import { playEffect, playMusic, setMuted, unlock } from "./index";

/** How far apart sounds are when several things happen at once, in milliseconds. */
const APART = 220;
/** After a lost connection, a lot can have happened. Only the last of it is worth hearing. */
const MOST = 4;

/** Plays what happens in a game, and its music. */
export function useSound(screen: Screen | null) {
  const before = useRef<Screen | null>(null);
  useEffect(() => {
    if (!screen) return;
    const sounds = heard(before.current, screen).slice(-MOST);
    sounds.forEach((name, i) => setTimeout(() => playEffect(name), i * APART));
    if (sounds.includes("yourTurn")) buzz();
    before.current = screen;
  }, [screen]);

  const seated = screen?.type === "waitingRoom" || screen?.type === "table";
  const theme = seated ? screen.theme : null;
  useEffect(() => playMusic(theme), [theme]);
  useEffect(() => () => playMusic(null), []);
}

/** A short buzz, on phones that can. It goes with the sound effects, so it's off when they are. */
function buzz() {
  // Before the first tap, browsers don't allow it.
  if (savedMute.get("effects") || !navigator.userActivation?.hasBeenActive) return;
  navigator.vibrate?.(150);
}

/** Turns sound on at the first tap, and plays a click for every button that has no sound of its own. */
export function useTaps() {
  useEffect(() => {
    const tap = (event: Event) => {
      unlock();
      const button = (event.target as Element).closest?.("button");
      const hasItsOwn = button?.matches(".hand button, .spot, .reactions button");
      if (event.type === "click" && button && !hasItsOwn) playEffect("button");
    };
    // Which of these counts as a tap depends on the browser.
    const types = ["pointerup", "touchend", "click", "keydown"];
    for (const type of types) addEventListener(type, tap, { capture: true });
    return () => {
      for (const type of types) removeEventListener(type, tap, { capture: true });
    };
  }, []);
}

/** Everything that shows whether sound is on. */
const watchers = new Set<() => void>();
const watch = (watcher: () => void) => {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
};
const useMuted = (what: "music" | "effects") =>
  useSyncExternalStore(watch, () => savedMute.get(what));

function mute(what: "music" | "effects", muted: boolean) {
  setMuted(what, muted);
  watchers.forEach((watcher) => watcher());
}

/** The menu's switches for music and sound effects. */
export function useMuteItems(): MenuItem[] {
  const [music, effects] = [useMuted("music"), useMuted("effects")];
  return [
    [`Turn music ${music ? "on" : "off"}`, () => mute("music", !music)],
    [`Turn sounds ${effects ? "on" : "off"}`, () => mute("effects", !effects)],
  ];
}

/** Whether it's completely silent, and how to turn everything off or on at once. */
export function useSilence() {
  const [music, effects] = [useMuted("music"), useMuted("effects")];
  const silent = music && effects;
  const toggle = () => {
    mute("music", !silent);
    mute("effects", !silent);
  };
  return [silent, toggle] as const;
}
