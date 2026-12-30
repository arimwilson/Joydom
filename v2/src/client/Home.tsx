import type { CSSProperties } from "react";
import { type Tile, isDouble } from "../game/game";
import { DominoShape, boxOf } from "./Domino";
import { Logo } from "./Logo";
import type { Reading } from "./Reading";

const train: Tile[] = [
  [9, 9], [9, 6], [6, 4], [4, 4], [4, 1], [1, 8], [8, 3], [3, 3], [3, 7], [7, 5], [5, 0],
]; // prettier-ignore

interface HomeProps {
  onCreate: () => void;
  onPlayComputer: () => void;
  onRead: (page: Reading) => void;
}

export function Home({ onCreate, onPlayComputer, onRead }: HomeProps) {
  return (
    <div className="home">
      <h1>
        <Logo />
      </h1>
      <div className="train">
        {train.map((tile, i) => {
          const upright = isDouble(tile);
          const { width, height } = boxOf(upright);
          return (
            <svg
              key={i}
              viewBox={`0 0 ${width} ${height}`}
              className={upright ? "upright" : ""}
              style={{ "--order": i } as CSSProperties}
              aria-hidden="true"
            >
              <DominoShape tile={tile} upright={upright} />
            </svg>
          );
        })}
      </div>
      <div className="choices tray">
        <button type="button" className="go big" onClick={onCreate}>
          Create a game
        </button>
        <button type="button" className="plain big" onClick={onPlayComputer}>
          Play the computer
        </button>
        <div className="links">
          <button type="button" onClick={() => onRead("rules")}>
            Rules
          </button>
          <button type="button" onClick={() => onRead("story")}>
            Joyce’s story
          </button>
        </div>
      </div>
    </div>
  );
}
