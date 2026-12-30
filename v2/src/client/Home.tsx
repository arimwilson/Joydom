import type { CSSProperties } from "react";
import { type Tile, isDouble } from "../game/game";
import { DominoShape, boxOf } from "./Domino";
import { Logo } from "./Logo";
import type { Reading } from "./Reading";
import { Scene } from "./theme";

/** It fills the space that "Joyce" leaves above "Dominoes". */
const train: Tile[] = [[9, 9], [9, 6], [6, 4]];

interface HomeProps {
  onCreate: () => void;
  onPlayComputer: () => void;
  onRead: (page: Reading) => void;
}

export function Home({ onCreate, onPlayComputer, onRead }: HomeProps) {
  return (
    <Scene className="home">
      <h1>
        <Logo />
        <span className="train" aria-hidden="true">
          {train.map((tile, i) => {
            const upright = isDouble(tile);
            const { width, height } = boxOf(upright);
            return (
              <svg
                key={i}
                viewBox={`0 0 ${width} ${height}`}
                className={upright ? "upright" : ""}
                style={{ "--order": i } as CSSProperties}
              >
                <DominoShape tile={tile} upright={upright} />
              </svg>
            );
          })}
        </span>
      </h1>
      <div className="choices">
        <button type="button" className="go big" onClick={onCreate}>
          Create a game
        </button>
        <button type="button" className="plain big" onClick={onPlayComputer}>
          Quick game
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
    </Scene>
  );
}
