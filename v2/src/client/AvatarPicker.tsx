import { AVATARS, type Avatar as AvatarName } from "../game/view";
import { Avatar, avatarLabel } from "./Avatar";

interface AvatarPickerProps {
  picked: AvatarName;
  /** The ones other people have. */
  taken: AvatarName[];
  onPick: (avatar: AvatarName) => void;
}

/** Everyone's choices, with yours marked, and the taken ones grayed out. */
export const AvatarPicker = ({ picked, taken, onPick }: AvatarPickerProps) => (
  <div className="avatar-picker" role="radiogroup" aria-label="Your avatar">
    {AVATARS.map((avatar) => {
      const isTaken = taken.includes(avatar);
      return (
        <button
          key={avatar}
          type="button"
          role="radio"
          aria-checked={avatar === picked}
          aria-label={avatarLabel[avatar] + (isTaken ? ", taken" : "")}
          disabled={isTaken}
          onClick={() => onPick(avatar)}
        >
          <Avatar name={avatar} mood={isTaken ? "sad" : "happy"} size={44} />
        </button>
      );
    })}
  </div>
);
