// What this browser remembers, and how it gets around.

import { useEffect, useState } from "react";
import type { Avatar } from "../game/view";
import { type Theme, isAvatar, isTheme } from "../server/messages";

/** This browser's key for each game, which proves which seat is yours (§5). */
export const keys = {
  get: (code: string) => localStorage.getItem(`key ${code}`),
  set: (code: string, key: string) => localStorage.setItem(`key ${code}`, key),
  forget: (code: string) => localStorage.removeItem(`key ${code}`),
};

export const savedName = {
  get: () => localStorage.getItem("name") ?? "",
  set: (name: string) => localStorage.setItem("name", name.trim()),
};

export const savedAvatar = {
  get(): Avatar | null {
    const saved = localStorage.getItem("avatar");
    return isAvatar(saved) ? saved : null;
  },
  set: (avatar: Avatar) => localStorage.setItem("avatar", avatar),
};

/** Whether you left the reactions open. They start open on computers, and closed on the rest. */
export const savedReactions = {
  get(): boolean {
    const saved = localStorage.getItem("reactions");
    return saved ? saved === "open" : innerWidth >= 900;
  },
  set: (open: boolean) => localStorage.setItem("reactions", open ? "open" : "closed"),
};

/** The theme of the last table you sat at, or before that, of whichever holiday is closer. */
export const savedTheme = {
  get(): Theme {
    const saved = localStorage.getItem("theme");
    return isTheme(saved) ? saved : closerHoliday(new Date());
  },
  set: (theme: Theme) => localStorage.setItem("theme", theme),
};

function closerHoliday(today: Date): Theme {
  const away = (month: number, day: number) =>
    Math.min(
      ...[-1, 0, 1].map((years) =>
        Math.abs(today.getTime() - new Date(today.getFullYear() + years, month - 1, day).getTime()),
      ),
    );
  return away(12, 25) < away(7, 4) ? "christmas" : "july";
}

type LayoutName = "pinwheel" | "lines";

/** The layout you've picked, or null if you haven't. */
export const savedLayout = {
  get: () => localStorage.getItem("layout") as LayoutName | null,
  set: (layout: LayoutName) => localStorage.setItem("layout", layout),
};

/** Whether you've turned off the music, or the sound effects. */
export const savedMute = {
  get: (what: "music" | "effects") => localStorage.getItem(`mute ${what}`) === "yes",
  set: (what: "music" | "effects", mute: boolean) =>
    localStorage.setItem(`mute ${what}`, mute ? "yes" : "no"),
};

/** There are only two addresses: `/`, and `/g/` and a game's code. */
export function usePath() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const update = () => setPath(location.pathname);
    addEventListener("popstate", update);
    return () => removeEventListener("popstate", update);
  }, []);
  const go = (to: string) => {
    history.pushState(null, "", to);
    setPath(to);
  };
  return [path, go] as const;
}

/** Whether this person has asked for less motion. */
export const prefersStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useWindowSize() {
  const [size, setSize] = useState({ width: innerWidth, height: innerHeight });
  useEffect(() => {
    const update = () => setSize({ width: innerWidth, height: innerHeight });
    addEventListener("resize", update);
    return () => removeEventListener("resize", update);
  }, []);
  return size;
}

/** The order you last put your hand in, in each game. It can be from an earlier round. */
export const savedOrder = {
  get: (code: string): string[] | null =>
    JSON.parse(localStorage.getItem(`hand ${code}`) ?? "null"),
  set: (code: string, order: string[]) =>
    localStorage.setItem(`hand ${code}`, JSON.stringify(order)),
};

/** The tips you've seen. Each one shows only once. */
export const seenTips = {
  get: (): string[] => JSON.parse(localStorage.getItem("tips") ?? "[]"),
  add: (name: string) =>
    localStorage.setItem("tips", JSON.stringify([...new Set([...seenTips.get(), name])])),
};
