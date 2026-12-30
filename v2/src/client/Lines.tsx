import { isDouble } from "../game/game";
import { Domino, TALL } from "./Domino";
import { fitLine } from "./layout";
import { CallOut, Cover, type LinesProps, Penny, Spot, Start, Tiles, Who, lineAt } from "./pieces";

/** The Lines layout: a row for each player. Yours is at the bottom, below the others in turn order. */
export const Lines = (props: LinesProps) => {
  const { seat, players } = props.view;
  return players.map((_, i) => {
    const each = (seat + 1 + i) % players.length;
    return <Line key={each} seat={each} {...props} />;
  });
};

function Line({ seat, ...props }: LinesProps & { seat: number }) {
  const { view, layout, picked, send } = props;
  const { small, phone, dense, low, lineTile } = layout;
  const line = lineAt(props, seat);
  const { player, next, saying, canCallOut } = line;
  const open = props.open === seat;

  // The most that can come after the tiles. These widths match style.css.
  const said = [saying ? 112 : 0, canCallOut ? 100 : 0, player.canCover ? 132 : 0];
  const extra =
    (next ? Math.max(47, (isDouble(next) ? 1 : 2) * lineTile + 14) : 0) +
    (player.penny ? lineTile + 8 : 0) +
    (dense ? Math.max(...said) : said[0] + said[1] + said[2]);
  const busy = said.some((width) => width > 0);
  const { size, hidden } = fitLine(player.line, layout.room, lineTile, extra, open);
  const height = lineTile * TALL;

  return (
    <section
      className={`line ${line.className}`}
      data-line={seat}
      aria-label={line.name}
      onClick={line.onClick}
    >
      <Who
        player={player}
        seat={seat}
        face={Math.min(dense ? 22 : low ? 34 : small ? 30 : 50, height)}
        compact={dense}
        words={!dense}
        // On a phone, what they say goes in the same place.
        personality={!dense && !(phone && busy)}
      />
      <div
        className={open ? "tiles open" : "tiles"}
        style={open ? { minHeight: height } : { height }}
      >
        <Start view={view} picked={picked} size={size} onPlay={line.play} />
        {(hidden > 0 || open) && (
          <button
            type="button"
            className="more"
            aria-label={open ? "Show fewer tiles" : `Show ${hidden} more tiles`}
            onClick={() => props.onOpen(open ? null : seat)}
          >
            {open ? "Less" : `+${hidden}`}
          </button>
        )}
        <Tiles tiles={player.line.slice(hidden)} size={size} isLast={line.isLast} />
        {next && (
          <Spot label={line.nextLabel} onPlay={line.play}>
            <Domino tile={next} size={lineTile} />
          </Spot>
        )}
        {player.penny && <Penny size={lineTile - 2} />}
        <div className="said">
          {canCallOut && <CallOut {...{ player, seat, send }} />}
          {player.canCover && <Cover {...{ player, seat, send }} />}
          {saying && <span className="saying">{saying}</span>}
        </div>
      </div>
    </section>
  );
}
