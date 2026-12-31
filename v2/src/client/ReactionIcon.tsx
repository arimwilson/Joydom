import type { ReactNode } from "react";
import type { Reaction } from "../game/reactions";
import {
  Dot,
  Gasp,
  Grin,
  INK,
  Line,
  MOUTH,
  PINK,
  TEAL,
  TONGUE,
  Tear,
  YELLOW,
  star,
} from "./Avatar";

// The faces and signs people send to the table. Each has an outline of its own (a sun, a drop,
// a heart), so nobody has to tell them apart by color. A storm puts dozens on the screen at
// once, so they have few shapes, and a thicker outline than the avatars to read when small.

export const reactionLabel: Record<Reaction, string> = {
  joy: "Joy",
  sadness: "Sadness",
  laughter: "Laughter",
  shock: "Shock",
  sneaky: "Sneaky grin",
  sympathy: "Sympathy",
  applause: "Applause",
  hurry: "Hurry up",
};

/** Two dark, shiny eyes, the same distance from the middle. */
const Eyes = ({ y, gap }: { y: number; gap: number }) => (
  <>
    <path
      d={`M${50 - gap} ${y - 3}v6M${50 + gap} ${y - 3}v6`}
      fill="none"
      strokeWidth="13"
    />
    <path
      d={`M${52 - gap} ${y - 4}h.1M${52 + gap} ${y - 4}h.1`}
      fill="none"
      stroke="#fff"
      strokeWidth="5"
    />
  </>
);

/** A hand with its fingers up. The gaps between them are lines, so it's three shapes. */
const Hand = ({ color, transform }: { color: string; transform: string }) => {
  const hand =
    "M-12 -4L12 -4L12 16L-10 16ZM-13 -4L-17 -26M-4 -6L-6 -34M5 -6L6 -34M13 -4L18 -26M12 14L27 0";
  return (
    <g transform={transform}>
      <path d={hand} fill={INK} strokeWidth="20" />
      <path d={hand} fill={color} stroke={color} strokeWidth="11" />
      <Line d="M-9 -10L-11 -24M0 -10V-28M9 -10L12 -24" />
    </g>
  );
};

const drawings: Record<Reaction, ReactNode> = {
  // A sun.
  joy: (
    <>
      <path d={star(11, 50, 37, 50, 50)} fill="#ff8a1f" />
      <circle cx="50" cy="50" r="35" fill={YELLOW} />
      <Eyes y={42} gap={13} />
      <Grin x={50} y={54} w={20} h={22} />
      <Dot x={24} y={56} r={5} color="#ff9a5c" />
      <Dot x={76} y={56} r={5} color="#ff9a5c" />
    </>
  ),
  // A drop.
  sadness: (
    <>
      <path
        d="M50 3Q60 20 76 38Q92 58 85 76Q76 97 50 97Q24 97 15 76Q8 58 24 38Q40 20 50 3Z"
        fill="#4db2ff"
      />
      <Eyes y={58} gap={17} />
      <Line d="M22 46L38 38M78 46L62 38" width={5} />
      <Line d="M36 84Q50 68 64 84" width={5} />
      <Tear x={25} y={67} size={1.5} color="#d9f3ff" />
    </>
  ),
  // A tilted face with its tears flying off.
  laughter: (
    <>
      <g transform="rotate(-10 50 50)">
        <circle cx="50" cy="50" r="42" fill={YELLOW} />
        <Line d="M22 26L38 35L22 43M78 26L62 35L78 43" width={5.5} />
        <path d="M17 51Q50 57 83 51Q82 88 50 88Q18 88 17 51Z" fill={MOUTH} />
        <path d="M20 52Q50 57 80 52L78 63Q50 68 22 63Z" fill="#fff" stroke="none" />
        <path d="M31 81Q50 64 69 81Q50 93 31 81Z" fill={TONGUE} stroke="none" />
      </g>
      <path d="M14 48Q-8 48 -4 64Q8 70 14 48ZM87 38Q108 34 107 50Q96 58 87 38Z" fill="#4db2ff" />
    </>
  ),
  // A long face, held in both hands.
  shock: (
    <>
      <Line d="M33 18L25 1M50 12V-4M67 18L75 1" width={6} />
      <path d="M50 12Q82 12 81 46Q80 97 50 97Q20 97 19 46Q18 12 50 12Z" fill="#a5f2e6" />
      <ellipse cx="35" cy="42" rx="13" ry="15" fill="#fff" />
      <ellipse cx="65" cy="42" rx="13" ry="15" fill="#fff" />
      <Dot x={35} y={42} r={4} color={INK} />
      <Dot x={65} y={42} r={4} color={INK} />
      <Gasp x={50} y={76} w={9.5} h={14} />
      <path
        d="M10 88Q4 66 18 60Q34 60 33 78Q31 96 22 98ZM90 88Q96 66 82 60Q66 60 67 78Q69 96 78 98Z"
        fill="#fff"
      />
    </>
  ),
  // A raccoon, born with a burglar's mask.
  sneaky: (
    <>
      <path d="M10 44Q2 14 14 6Q30 6 40 22ZM90 44Q98 14 86 6Q70 6 60 22Z" fill="#8f86bd" />
      <path
        d="M50 16Q80 16 91 44Q100 58 90 70Q76 97 50 97Q24 97 10 70Q0 58 9 44Q20 16 50 16Z"
        fill="#d5cff0"
      />
      <path
        d="M10 60Q6 40 24 36Q40 34 50 46Q60 34 76 36Q94 40 90 60Q74 64 60 58L50 52L40 58Q26 64 10 60Z"
        fill="#43326e"
      />
      <path
        d="M18 45L42 50Q40 58 30 57Q20 56 18 45ZM82 45L58 50Q60 58 70 57Q80 56 82 45Z"
        fill="#fff"
        strokeWidth="3"
      />
      <Dot x={35} y={52} r={3.6} color={INK} />
      <Dot x={74} y={50.5} r={3.6} color={INK} />
      <path d="M43 62H57L50 69Z" fill={INK} />
      <path d="M24 74Q52 82 80 66Q78 90 52 90Q32 90 24 74Z" fill="#fff" />
      <Line d="M42 78L43 88M60 75L63 87" />
    </>
  ),
  // A heart with a bandage.
  sympathy: (
    <>
      <path
        d="M50 95Q4 66 4 36Q5 8 29 8Q44 8 50 22Q56 8 71 8Q95 8 96 36Q96 66 50 95Z"
        fill={PINK}
      />
      <Eyes y={46} gap={16} />
      <Line d="M24 34L36 28M76 34L64 28" width={5} />
      <Line d="M40 64Q50 73 60 64" width={5} />
      <g transform="rotate(-42 75 68)">
        <rect x="58" y="61" width="34" height="14" rx="7" fill="#ffdca8" strokeWidth="4" />
        <Line d="M71 62V74M79 62V74" />
      </g>
    </>
  ),
  applause: (
    <>
      <Hand color="#ffcf9e" transform="translate(62 50) rotate(14)" />
      <Hand color={YELLOW} transform="translate(40 62) rotate(-24)" />
      <Line d="M50 2v8M22 6l5 8M80 2l-5 8" width={5} />
    </>
  ),
  // A stopwatch, running.
  hurry: (
    <>
      <Line d="M44 78L30 94M64 78L78 88L88 80" width={7} />
      <g transform="rotate(14 56 48)">
        <path d="M49 2H63V16H49Z" fill={TEAL} />
        <circle cx="56" cy="48" r="35" fill="#ff4b3e" />
        <circle cx="56" cy="48" r="24" fill="#fff" />
        <Line d="M56 32V48L67 54" width={6} />
      </g>
      <Line d="M2 32H14M-4 50H12M2 68H16" width={5.5} />
    </>
  ),
};

export function ReactionIcon({ name, size = 28 }: { name: Reaction; size?: number }) {
  return (
    <svg
      className="reaction-icon"
      width={size}
      height={size}
      viewBox="-2 -2 104 104"
      overflow="visible"
      aria-hidden="true"
    >
      <g stroke={INK} strokeWidth="4.5" strokeLinejoin="round" strokeLinecap="round">
        {drawings[name]}
      </g>
    </svg>
  );
}
