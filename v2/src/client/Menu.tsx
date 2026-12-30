import { useState } from "react";
import { MenuIcon, SoundIcon } from "./Domino";
import { useSilence } from "./sound/useSound";

export type MenuItem = [label: string, onChoose: () => void];

/** The menu at the upper right of the table and the waiting room, and a button for all the sound. */
export function Menu({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const [silent, toggleSound] = useSilence();
  return (
    <div className="menu">
      <button
        type="button"
        className="icon-button"
        aria-label={silent ? "Turn all sound on" : "Turn all sound off"}
        onClick={toggleSound}
      >
        <SoundIcon silent={silent} />
      </button>
      <button
        type="button"
        className="icon-button"
        aria-label="Menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <MenuIcon />
      </button>
      {open && (
        <>
          <button
            type="button"
            className="menu-backdrop"
            aria-label="Close menu"
            tabIndex={-1}
            onClick={() => setOpen(false)}
          />
          <div className="menu-items">
            {items.map(([label, onChoose]) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  setOpen(false);
                  onChoose();
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
