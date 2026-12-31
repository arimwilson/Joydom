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
