// Which theme everything is in, and the pieces of a page that show it (docs/design/themes.md).

import { type ReactNode, createContext, useContext, useLayoutEffect } from "react";
import type { Theme } from "../server/messages";
import { Backdrop, Trim } from "./Scenery";

export const themeLabel: Record<Theme, string> = {
  christmas: "Christmas",
  july: "4th of July",
};

const Current = createContext<Theme>("christmas");
export const useTheme = () => useContext(Current);

/** Puts the whole page in a theme: its colors, and the scenery of everything inside. */
export function Themed({ theme, children }: { theme: Theme; children: ReactNode }) {
  useLayoutEffect(() => {
    const page = document.documentElement;
    page.dataset.theme = theme;
    // A phone draws its own bar above the page.
    const bar = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;
    bar.content = getComputedStyle(page).getPropertyValue("--bar");
  }, [theme]);
  return <Current value={theme}>{children}</Current>;
}

interface PartProps {
  className: string;
  children: ReactNode;
}

/** A part of a page with the theme's scene behind it. */
export const Scene = ({ className, children }: PartProps) => (
  <div className={`scene ${className}`}>
    <Backdrop theme={useTheme()} />
    {children}
  </div>
);

/** A panel in the color of your hand, with lights or bunting hanging from its top edge. */
export const Tray = ({ className, children }: PartProps) => (
  <div className={`tray ${className}`}>
    <Trim theme={useTheme()} />
    {children}
  </div>
);
