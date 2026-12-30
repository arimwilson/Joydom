// What this browser remembers, and how it gets around.

import { useEffect, useState } from "react";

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
