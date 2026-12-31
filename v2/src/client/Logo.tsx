import type { CSSProperties } from "react";

/** "Joyce Dominoes" in toy letters, each in its own color. */
export const Logo = () => (
  <span className="logo toy" role="img" aria-label="Joyce Dominoes">
    <Letters word="Joyce" /> <Letters word="Dominoes" />
  </span>
);

const Letters = ({ word }: { word: string }) => (
  <span>
    {[...word].map((letter, i) => (
      <i key={i}>{letter}</i>
    ))}
  </span>
);

/** A title in toy letters. Its longest word decides how big it is, so that it fits on one line. */
export function Title({ children: title }: { children: string }) {
  const longest = Math.max(...title.split(" ").map((word) => word.length));
  return (
    <h1 className="toy" style={{ "--longest": longest } as CSSProperties}>
      {title}
    </h1>
  );
}
