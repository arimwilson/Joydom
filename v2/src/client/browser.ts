// What this browser remembers, and how it gets around.

import { useEffect, useState } from "react";
import type { Avatar } from "../game/view";
import { isAvatar } from "../server/messages";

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
