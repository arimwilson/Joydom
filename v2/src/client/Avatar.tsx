import type { ReactNode } from "react";
import type { Avatar as AvatarName } from "../game/view";

// The characters people play as. Each is drawn on a 100 by 100 square, and may poke out of
// the top and sides a little. The dark outline comes from the group around the drawing, so a
// shape only needs its fill. There are no ids in here, since many copies share a page.

export const avatarLabel: Record<AvatarName, string> = {
  can: "ginger ale can",
  icecream: "ice cream bar",
  apple: "apple",
  pelican: "pelican",
  crab: "crab",
  hotdog: "hot dog",
  firecracker: "firecracker",
  flamingo: "flamingo pool float",
  nutcracker: "nutcracker",
  gingerbread: "gingerbread cookie",
  snowman: "snowman",
  train: "toy train",
};

/** Happy is also the everyday face. */
export type Mood = "happy" | "sad" | "shocked";

export const INK = "#1b1033";
export const PINK = "#ff3d8b";
export const YELLOW = "#ffe033";
export const TEAL = "#25cfc0";
export const MOUTH = "#7a1237";
export const TONGUE = "#ff7aa8";
const WHITE = "#fff";
const GOLD = "#ffc21a";
const WATER = "#6cc8ff";
const RED = "#f5323c";
const DARK_RED = "#b8123a";
const BLUE = "#2b4fd8";
const CREAM = "#fff3cf";
const BROWN = "#8a431f";

// Parts that several characters share.

/** A line with no fill, for arms, eyebrows, and wrinkles. */
export const Line = ({ d, color = INK, width = 3 }: LineProps) => (
  <path d={d} fill="none" stroke={color} strokeWidth={width} />
);

interface LineProps {
  d: string;
  color?: string;
  width?: number;
}

/** A thick line with an outline of its own, for necks, sleeves, and legs. */
const Tube = ({ d, color, width }: Required<LineProps>) => (
  <>
    <Line d={d} width={width + 6} />
    <Line d={d} color={color} width={width} />
  </>
);

/** A shape with a darker strip along its right side. The outline goes on last, to tidy the edge. */
const Solid = ({ d, color, shade, dark }: SolidProps) => (
  <>
    <path d={d} fill={color} stroke="none" />
    <path d={shade} fill={dark} stroke="none" />
    <path d={d} fill="none" />
  </>
);

interface SolidProps {
  d: string;
  color: string;
  /** The outline of the darker strip. */
  shade: string;
  dark: string;
}

/** A spot of color with no outline. */
export const Dot = ({ x, y, r = 3.5, color }: DotProps) => (
  <circle cx={x} cy={y} r={r} fill={color} stroke="none" />
);

interface DotProps {
  x: number;
  y: number;
  r?: number;
  color: string;
}

interface EyeProps {
  x: number;
  y: number;
  rx: number;
  ry: number;
  /** How far the pupil is from the middle. */
  lookX?: number;
  lookY?: number;
  pupil?: number;
}

const Eye = ({ x, y, rx, ry, lookX = 0, lookY = 0, pupil = 4.4 }: EyeProps) => (
  <>
    <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={WHITE} />
    <Dot x={x + lookX} y={y + lookY} r={pupil} color={INK} />
    <Dot
      x={x + lookX + pupil * 0.35}
      y={y + lookY - pupil * 0.4}
      r={pupil * 0.32}
      color={WHITE}
    />
  </>
);

/** An eye that's half shut. A tilt turns the lid, in degrees. */
const SadEye = ({ x, y, rx, ry, lid, tilt }: EyeProps & { lid: string; tilt: number }) => (
  <>
    <Eye x={x} y={y} rx={rx} ry={ry} lookY={ry * 0.4} pupil={3.4} />
    <path
      d={`M${x - rx} ${y}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`}
      fill={lid}
      transform={`rotate(${tilt} ${x} ${y})`}
    />
  </>
);

/** A thin arm with a white glove at the end. */
const Arm = ({ d, x, y }: { d: string; x: number; y: number }) => (
  <>
    <Line d={d} width={5} />
    <circle cx={x} cy={y} r="6.5" fill={WHITE} />
  </>
);

export const Tear = ({ x, y, size = 1, color = "#3aa8ff" }: TearProps) => (
  <path
    d={`M${x} ${y}q${6 * size} ${9 * size} 0 ${12 * size}q${-6 * size} ${-3 * size} 0 ${-12 * size}Z`}
    fill={color}
    strokeWidth="2"
  />
);

interface TearProps {
  x: number;
  y: number;
  size?: number;
  color?: string;
}

interface MouthProps {
  x: number;
  y: number;
  /** Half its width. */
  w: number;
  h: number;
}

/** A wide open smile. Its top edge is at y. */
export const Grin = ({ x, y, w, h }: MouthProps) => (
  <>
    <path
      d={`M${x - w} ${y}Q${x} ${y + 5} ${x + w} ${y}Q${x + w * 0.9} ${y + h} ${x} ${y + h}Q${x - w * 0.9} ${y + h} ${x - w} ${y}Z`}
      fill={MOUTH}
    />
    <path
      d={`M${x - w * 0.55} ${y + h * 0.8}Q${x} ${y + h * 0.35} ${x + w * 0.55} ${y + h * 0.8}Q${x} ${y + h * 1.1} ${x - w * 0.55} ${y + h * 0.8}Z`}
      fill={TONGUE}
      stroke="none"
    />
  </>
);

/** A round, shocked mouth. Its middle is at y, and h is half its height. */
export const Gasp = ({ x, y, w, h }: MouthProps) => (
  <>
    <ellipse cx={x} cy={y} rx={w} ry={h} fill={MOUTH} />
    <ellipse cx={x} cy={y + h * 0.55} rx={w * 0.6} ry={h * 0.36} fill={TONGUE} stroke="none" />
  </>
);

/** The outline of a star, or of a burst if it has many points. */
export function star(points: number, outer: number, inner: number, x = 0, y = 0) {
  const corners = Array.from({ length: points * 2 }, (_, corner) => {
    const r = corner % 2 ? inner : outer;
    const angle = (Math.PI * corner) / points - Math.PI / 2;
    return `${(x + r * Math.cos(angle)).toFixed(1)} ${(y + r * Math.sin(angle)).toFixed(1)}`;
  });
  return `M${corners.join("L")}Z`;
}

type Drawings = Record<Mood, ReactNode>;

// Ginger ale can: fizzes over with joy, gets crushed, and goes off like a shaken can.

const can: Drawings = {
  happy: (
    <>
      <Arm d="M24 54Q8 48 9 28" x={9} y={23} />
      <Arm d="M76 54Q92 48 91 28" x={91} y={23} />
      <g transform="rotate(-5 50 60)">
        <circle cx="34" cy="8" r="4.5" fill="#c9fbff" />
        <circle cx="50" cy="3" r="6" fill="#c9fbff" />
        <circle cx="65" cy="9" r="3.5" fill="#c9fbff" />
        <path d="M29 21L22 31V84Q50 98 78 84V31L71 21Z" fill={GOLD} />
        <path d="M68 22L71 21L77 31V83.5L67 87.5V32Z" fill="#e88600" stroke="none" />
        <path d="M22 70Q50 84 78 70V84Q50 98 22 84Z" fill={TEAL} />
        <Line d="M26 79l6 5 6-4 6 6 6-4 6 4 6-6 6 4 5-5" color={WHITE} />
        <ellipse cx="50" cy="21" rx="21" ry="6" fill="#dbe9f5" />
        <path d="M46 20Q44 10 52 11Q58 13 54 20Z" fill="#9fb4cc" />
        <Eye x={40} y={42} rx={8} ry={10} lookX={1} lookY={1} pupil={4.5} />
        <Eye x={60} y={42} rx={8} ry={10} lookX={1} lookY={1} pupil={4.5} />
        <Line d="M31 29q7-5 13-1M56 28q7-4 13 1" />
        <Grin x={50} y={55} w={15} h={17} />
        <Dot x={30} y={55} color="#ff7a5c" />
        <Dot x={70} y={55} color="#ff7a5c" />
      </g>
    </>
  ),
  sad: (
    <>
      <ellipse cx="50" cy="95" rx="46" ry="6" fill={WATER} />
      <Arm d="M22 68Q6 74 11 88" x={11} y={90} />
      <Arm d="M78 68Q94 74 89 88" x={89} y={90} />
      <path d="M27 38L19 47L27 58L18 70V88Q50 99 81 88V73L72 62L82 49L73 40Z" fill="#e9b53a" />
      <path
        d="M73 40L82 49L72 62L81 73V88L69 91.5V72L62 62L70 50L66 41Z"
        fill="#c07a10"
        stroke="none"
      />
      <Line d="M24 52l12 3M76 57l-10 5M24 76l9-3" width={2.4} />
      <g transform="rotate(6 50 38)">
        <ellipse cx="50" cy="38" rx="24" ry="7" fill="#c3d2e2" />
        <path d="M56 38q14-3 16 6q-8 4-16-6Z" fill="#8ba2bc" />
      </g>
      <SadEye x={40} y={61} rx={8} ry={9} lid="#e9b53a" tilt={-14} />
      <SadEye x={62} y={61} rx={8} ry={9} lid="#e9b53a" tilt={14} />
      <Line d="M30 49l12-4M60 45l12 4" width={3.4} />
      <Line d="M41 82Q51 73 61 82" />
      <Line d="M44 87h13" width={2} />
      <Tear x={35} y={68} />
      <Tear x={68} y={69} size={0.9} />
    </>
  ),
  shocked: (
    <>
      <path
        d="M40 24Q32 8 14 14Q18 2 32 4Q44 -10 56 0Q72 -8 84 5Q88 12 82 15Q68 8 61 24Z"
        fill="#c9fbff"
      />
      <circle cx="8" cy="28" r="4" fill="#c9fbff" />
      <circle cx="92" cy="27" r="5" fill="#c9fbff" />
      <path d="M33 25L28 34V90Q50 100 73 90V34L68 25Z" fill={GOLD} />
      <path d="M66 26L73 34V89.5L63 93V35Z" fill="#e88600" stroke="none" />
      <ellipse cx="50.5" cy="25" rx="18" ry="5" fill="#dbe9f5" />
      <Eye x={39} y={47} rx={12} ry={14} lookY={1} pupil={2.6} />
      <Eye x={63} y={45} rx={10} ry={12} lookY={1} pupil={2.4} />
      <Line d="M27 30l12-5M58 25l12 4" width={3.4} />
      <Gasp x={51} y={76} w={8} h={11} />
      <Arm d="M28 86Q4 88 24 72" x={25} y={71} />
      <Arm d="M73 86Q97 88 77 72" x={76} y={71} />
    </>
  ),
};

// Ice cream bar: gets dropped on its head, and jumps out of its chocolate shell.

const icecream: Drawings = {
  happy: (
    <>
      <rect x="44" y="74" width="12" height="24" rx="5" fill="#f2c383" />
      <Arm d="M26 56Q10 54 11 38" x={11} y={34} />
      <Arm d="M74 56Q90 60 89 74" x={89} y={76} />
      <path
        d="M24 76V30Q24 4 50 4Q56 4 60 6Q58 16 66 17Q66 27 76 27V76Q50 84 24 76Z"
        fill={BROWN}
      />
      <path d="M60 6Q58 16 66 17Q66 27 76 27Q74 12 60 6Z" fill={CREAM} />
      <path d="M24 64q7 7 13 0t13 0t13 0t13 0V76Q50 84 24 76Z" fill={PINK} />
      <Line d="M33 18l5-4" color={YELLOW} width={4} />
      <Line d="M46 13l5 3" color={TEAL} width={4} />
      <Line d="M33 28l1 5" color={PINK} width={4} />
      <Eye x={41} y={38} rx={8} ry={9.5} lookX={1} lookY={1} />
      <Eye x={60} y={38} rx={8} ry={9.5} lookX={1} lookY={1} />
      <Grin x={50} y={50} w={12} h={12} />
    </>
  ),
  sad: (
    <>
      <path
        d="M20 82Q2 80 0 90Q-1 100 14 98Q26 104 38 98Q52 104 64 98Q80 104 90 98Q102 98 100 89Q96 80 80 83Z"
        fill={CREAM}
      />
      <Arm d="M34 64Q8 64 12 84" x={12} y={87} />
      <Arm d="M70 70Q92 72 89 86" x={89} y={89} />
      <g transform="rotate(7 50 88)">
        <rect x="44" y="-3" width="12" height="28" rx="5" fill="#f2c383" />
        <path
          d="M24 24Q50 16 76 24V84L68 91L59 83L50 92L41 84L32 91L24 84Z"
          fill={BROWN}
        />
        <path d="M24 24Q50 16 76 24V34q-6 9-13 1q-3 12-9 1q-8 6-14 0q-6 6-16-1Z" fill={PINK} />
        <Line d="M31 75l1 5" color={YELLOW} width={4} />
        <Line d="M66 76l5-2" color={TEAL} width={4} />
        <SadEye x={40} y={54} rx={8.5} ry={9.5} lid="#a8623a" tilt={-14} />
        <SadEye x={61} y={54} rx={8.5} ry={9.5} lid="#a8623a" tilt={14} />
        <Line d="M42 76Q50 67 59 76" />
        <Tear x={35} y={61} />
        <Tear x={67} y={62} size={0.9} />
      </g>
    </>
  ),
  shocked: (
    <>
      <Arm d="M32 58Q9 60 9 42" x={9} y={38} />
      <Arm d="M68 58Q91 60 91 42" x={91} y={38} />
      <rect x="44" y="78" width="12" height="21" rx="5" fill="#f2c383" />
      <Solid
        d="M27 80V42Q27 20 50 20Q73 20 73 42V80Q50 86 27 80Z"
        color={CREAM}
        shade="M60 22Q73 26 73 42V80H65V40Q65 28 57 21Z"
        dark="#f0d08c"
      />
      <path d="M24 67l8 5 7-6 8 6 8-6 8 6 6-5 7 4V79Q50 87 24 79Z" fill={BROWN} />
      <g transform="rotate(-10 50 2)">
        <path d="M23 13V6Q25 -12 50 -12Q75 -12 77 6V13L69 8L60 15L51 8L42 15L32 8Z" fill={BROWN} />
        <Line d="M34 1l5-4" color={YELLOW} width={4} />
        <Line d="M50 -4l5 3" color={TEAL} width={4} />
        <Line d="M65 1l3 4" color={PINK} width={4} />
      </g>
      <Eye x={40} y={41} rx={10} ry={11.5} pupil={2.5} />
      <Eye x={61} y={40} rx={9} ry={10.5} pupil={2.4} />
      <Gasp x={50} y={60} w={6.5} h={8} />
    </>
  ),
};

// Apple: a teacher's pet with a pencil, eaten to the core, then surprised by a worm.

const LEAF = "#35c24f";

const wholeApple = (
  <Solid
    d="M48 32Q38 22 25 25Q7 31 9 56Q12 85 32 95Q41 99 48 95Q55 99 64 95Q84 85 87 56Q89 31 71 25Q58 22 48 32Z"
    color={RED}
    shade="M71 25Q89 31 87 56Q84 85 64 95Q58 98 52 96Q76 82 77 54Q77 34 65 24Z"
    dark={DARK_RED}
  />
);

/** Round teacher's glasses, with the eyes behind them. */
const Glasses = ({ x, y, gap, r, children }: GlassesProps) => (
  <>
    <Line d={`M${x - gap} ${y}H${x + gap}`} />
    <circle cx={x - gap} cy={y} r={r} fill={TEAL} />
    <circle cx={x + gap} cy={y} r={r} fill={TEAL} />
    <g strokeWidth="1.5">{children}</g>
  </>
);

interface GlassesProps {
  x: number;
  y: number;
  /** From the middle of the nose to the middle of a lens. */
  gap: number;
  r: number;
  children: ReactNode;
}

const apple: Drawings = {
  happy: (
    <>
      <Tube d="M48 32Q47 18 53 8" color={BROWN} width={2.5} />
      <path d="M52 20Q56 2 80 4Q78 22 52 20Z" fill={LEAF} />
      <Arm d="M14 62Q1 56 5 40" x={5} y={36} />
      {wholeApple}
      <Line d="M18 45Q20 36 28 34" color={WHITE} width={4} />
      <Glasses x={47} y={52} gap={14.5} r={13.5}>
        <Eye x={32.5} y={52} rx={9} ry={9} lookX={1} lookY={1} pupil={4.8} />
        <Eye x={61.5} y={52} rx={9} ry={9} lookX={1} lookY={1} pupil={4.8} />
      </Glasses>
      <Grin x={47} y={69} w={14} h={15} />
      <Line d="M82 66Q97 68 94 50" width={5} />
      <g transform="rotate(8 94 44)">
        <path d="M89.5 10L94 -3L98.5 10V48H89.5Z" fill={GOLD} />
        <path d="M89.5 48H98.5V55H89.5Z" fill={PINK} />
      </g>
      <circle cx="94" cy="44" r="6.5" fill={WHITE} />
    </>
  ),
  sad: (
    <>
      <Tube d="M50 22Q50 10 42 4" color={BROWN} width={2.5} />
      <path d="M48 12Q64 0 74 14Q76 24 70 28Q62 14 48 12Z" fill="#8fae3a" />
      <Arm d="M36 66Q18 68 18 86" x={18} y={91} />
      <Arm d="M64 66Q82 68 82 86" x={82} y={91} />
      <path
        d="M20 34Q19 18 37 19Q46 19 50 24Q54 19 63 19Q81 18 80 34Q79 42 71 44Q65 53 66 63Q67 73 76 79Q79 95 60 97Q50 94 40 97Q21 95 24 79Q33 73 34 63Q35 53 29 44Q21 42 20 34Z"
        fill={CREAM}
      />
      <path
        d="M20 34Q19 18 37 19Q46 19 50 24Q54 19 63 19Q81 18 80 34Q79 42 71 44Q65 36 58 42Q50 35 42 42Q35 36 29 44Q21 42 20 34Z"
        fill={RED}
      />
      <path
        d="M76 79Q79 95 60 97Q50 94 40 97Q21 95 24 79Q32 84 38 80Q44 87 51 81Q58 87 64 80Q70 85 76 79Z"
        fill={RED}
      />
      <Glasses x={50} y={52} gap={12.5} r={12}>
        <SadEye x={37.5} y={52} rx={7.8} ry={7.8} lid="#e8cf90" tilt={-14} />
        <SadEye x={62.5} y={52} rx={7.8} ry={7.8} lid="#e8cf90" tilt={14} />
      </Glasses>
      <Line d="M43 75Q50 67 57 75" />
      <Tear x={33} y={60} />
      <Tear x={68} y={60} />
    </>
  ),
  shocked: (
    <>
      <Tube d="M48 32Q46 20 38 14" color={BROWN} width={2.5} />
      <path d="M42 20Q24 24 16 8Q36 -2 42 20Z" fill={LEAF} />
      {wholeApple}
      <ellipse cx="70" cy="33" rx="11" ry="5" fill={MOUTH} />
      <Tube d="M70 33Q84 18 72 6" color="#b9f23a" width={10} />
      <circle cx="69" cy="1" r="10" fill="#b9f23a" />
      <g strokeWidth="2">
        <Eye x={64.5} y={-2} rx={4.5} ry={5} lookX={-1} lookY={1} pupil={2} />
        <Eye x={73.5} y={-2} rx={4.5} ry={5} lookX={-1} lookY={1} pupil={2} />
        <Line d="M66 6.5h5" width={2} />
      </g>
      <Glasses x={46} y={55} gap={15.5} r={15.5}>
        <Eye x={30.5} y={55} rx={11.2} ry={11.2} lookX={3} lookY={-4} pupil={2.8} />
        <Eye x={61.5} y={55} rx={11.2} ry={11.2} lookX={2} lookY={-4} pupil={2.8} />
      </Glasses>
      <Gasp x={47} y={82} w={7} h={8} />
      <Arm d="M14 72Q-4 92 20 84" x={22} y={83} />
      <Arm d="M82 72Q100 92 76 84" x={73} y={83} />
    </>
  ),
};

// Pelican: keeps a domino in its beak, gets rained on, and loses a few feathers.

const pelican: Drawings = {
  happy: (
    <>
      <path d="M36 88l-9 9h15zM50 88l-3 9h15z" fill="#ff8a1f" />
      <path d="M16 66L1 62L13 78Z" fill="#7fb4ff" />
      <path d="M13 72Q12 50 36 50Q62 52 62 74Q60 91 38 91Q15 91 13 72Z" fill={WHITE} />
      <Line d="M36 64Q22 44 36 26" width={24} />
      <Line d="M36 66Q22 44 36 26" color={WHITE} width={18} />
      <path d="M28 13L15 6L27 8L25 -3L38 8Z" fill={PINK} />
      <circle cx="38" cy="24" r="15" fill={WHITE} />
      <Line d="M34 42Q24 44 30 60" color={WHITE} width={10} />
      <path
        d="M20 72Q-2 56 1 28Q10 30 12 38Q18 30 22 40Q36 54 40 72Q30 80 20 72Z"
        fill="#7fb4ff"
      />
      <Line d="M12 38l5 16M22 40l3 14" width={2.4} />
      <path d="M48 28L96 14L95 42L50 38Z" fill={MOUTH} />
      <path
        d="M47 17Q74 14 99 23Q102 29 96 31Q72 28 47 31Z"
        fill="#ff8a1f"
        transform="rotate(-14 48 28)"
      />
      <g transform="rotate(16 74 30)">
        <rect x="66" y="12" width="17" height="32" rx="3" fill="#fffdf5" />
        <Line d="M68 28H81" width={2} />
        <Dot x={74.5} y={20} r={2.6} color="#c8102e" />
        <Dot x={70.5} y={33} r={2} color="#0069b8" />
        <Dot x={78.5} y={38} r={2} color="#0069b8" />
      </g>
      <path d="M46 32Q70 46 98 36Q95 72 68 71Q48 66 46 32Z" fill="#ffc933" />
      <Line d="M58 48q3 10 11 14M70 50q3 7 8 10" color="#e07a00" width={2.6} />
      <Eye x={41} y={20} rx={7} ry={8} lookX={1.5} pupil={4} />
      <Dot x={35} y={35} r={4} color="#ff9cc4" />
    </>
  ),
  sad: (
    <>
      <path
        d="M62 20Q54 20 55 12Q56 4 65 6Q70 -4 80 2Q92 0 92 10Q98 18 88 20Z"
        fill="#8d97c9"
      />
      <Line d="M64 27l-2 6M76 27l-2 6M88 27l-2 6" color="#2f7fe0" />
      <path d="M34 90l-9 7h15zM48 90l-3 7h15z" fill="#ff8a1f" />
      <path d="M10 76Q9 58 32 57Q56 58 57 78Q55 93 34 93Q12 93 10 76Z" fill="#eef0ff" />
      <Line d="M30 70Q14 50 38 44" width={23} />
      <Line d="M30 72Q14 50 38 44" color="#eef0ff" width={17} />
      <path d="M32 32Q20 26 16 38Q24 35 30 40Z" fill={PINK} />
      <circle cx="41" cy="43" r="14" fill="#eef0ff" />
      <path d="M12 72Q2 86 8 98Q14 92 18 96Q26 92 32 80Q26 66 12 72Z" fill="#6f94dd" />
      <g transform="rotate(52 48 46)">
        <path d="M50 52Q74 60 97 47Q90 66 70 63Q52 62 50 52Z" fill="#f0b428" />
        <path d="M49 36Q76 36 100 44Q103 49 97 51Q74 50 49 51Z" fill="#f07c18" />
      </g>
      <SadEye x={44} y={40} rx={7} ry={7.5} lid="#c9cff0" tilt={12} />
      <Line d="M36 29l13 1" width={3.4} />
      <Tear x={38} y={49} size={1.1} />
      <Tear x={45} y={62} size={0.8} />
    </>
  ),
  shocked: (
    <>
      <path d="M36 88l-13 7h17zM48 88l1 9h15z" fill="#ff8a1f" />
      <path d="M26 66Q2 62 -1 38L9 44L11 34L19 46L25 40Q34 52 34 66Z" fill="#7fb4ff" />
      <path d="M15 74Q14 54 36 54Q60 56 60 76Q58 91 38 91Q17 91 15 74Z" fill={WHITE} />
      <Line d="M36 66V26" width={24} />
      <Line d="M36 68V26" color={WHITE} width={18} />
      <path d="M26 14L10 12L23 6L14 -6L29 3L32 -9L38 4L48 -6L46 10Z" fill={PINK} />
      <circle cx="37" cy="24" r="15" fill={WHITE} />
      <path d="M46 22L84 -4L92 72L50 42Z" fill={MOUTH} />
      <path d="M54 36Q72 34 80 54Q66 54 54 40Z" fill={TONGUE} />
      <path
        d="M45 15Q72 12 97 21Q100 27 94 29Q70 26 45 29Z"
        fill="#ff8a1f"
        transform="rotate(-34 46 24)"
      />
      <path
        d="M45 31Q72 36 99 30Q92 60 66 56Q48 52 45 31Z"
        fill="#ffc933"
        transform="rotate(34 46 36)"
      />
      <Eye x={33} y={20} rx={9} ry={11} pupil={2.4} />
      <Eye x={48} y={17} rx={9} ry={12} pupil={2.4} />
      <path
        d="M70 82q8-8 14-2q-6 6-14 2ZM4 80q-6-8 2-12q5 6-2 12Z"
        fill="#7fb4ff"
        strokeWidth="2.4"
      />
    </>
  ),
};

// Crab: snaps its claws, wilts from the eyes down, and has eyes that shoot up.

const SHELL = "#ff6a3d";
const DARK_SHELL = "#d63a26";
const PALE_SHELL = "#e8754f";
const PALE_DARK_SHELL = "#b8452f";

/** A claw that points up, with its big finger on the left. */
const Claw = ({ x, y, turn = 0, flip = false, color = SHELL }: ClawProps) => (
  <path
    d="M-5 13Q-18 7 -15 -8Q-12 -19 -1 -20Q-5 -10 -1 -3Q4 -10 13 -11Q17 3 9 11Q2 15 -5 13Z"
    fill={color}
    transform={`translate(${x} ${y}) rotate(${turn})${flip ? " scale(-1 1)" : ""}`}
  />
);

interface ClawProps {
  x: number;
  y: number;
  turn?: number;
  flip?: boolean;
  color?: string;
}

const crab: Drawings = {
  happy: (
    <>
      <Tube
        d="M22 74L8 80L6 92M31 80L21 88L21 97M78 74L92 80L94 92M69 80L79 88L79 97"
        color={DARK_SHELL}
        width={3.5}
      />
      <Tube d="M20 60Q6 54 11 38M80 60Q94 54 89 38" color={SHELL} width={6} />
      <Claw x={12} y={24} turn={-8} />
      <Claw x={88} y={24} turn={8} flip />
      <Tube d="M39 46V28M61 46V28" color={SHELL} width={5} />
      <Solid
        d="M12 63Q14 41 50 41Q86 41 88 63Q86 86 50 87Q14 86 12 63Z"
        color={SHELL}
        shade="M72 43.5Q87 49 88 63Q86 86 50 87Q77 82 77 63Q77 50 66 42Z"
        dark={DARK_SHELL}
      />
      <Eye x={39} y={22} rx={9.5} ry={11} lookX={1} lookY={1} pupil={4.8} />
      <Eye x={61} y={22} rx={9.5} ry={11} lookX={1} lookY={1} pupil={4.8} />
      <Grin x={49} y={56} w={17} h={20} />
      <Dot x={24} y={60} r={4} color="#ffb08a" />
      <Dot x={73} y={60} r={4} color="#ffb08a" />
    </>
  ),
  sad: (
    <>
      <Tube d="M18 78L3 82L1 94M82 78L97 82L99 94" color={PALE_DARK_SHELL} width={3.5} />
      <Tube
        d="M42 54Q42 28 27 28Q14 29 14 44M58 54Q58 28 73 28Q86 29 86 44"
        color={PALE_SHELL}
        width={5}
      />
      <Solid
        d="M12 72Q14 50 50 50Q86 50 88 72Q88 92 50 93Q12 92 12 72Z"
        color={PALE_SHELL}
        shade="M72 52Q87 58 88 72Q88 92 50 93Q77 89 77 72Q77 59 66 51Z"
        dark={PALE_DARK_SHELL}
      />
      <SadEye x={14} y={50} rx={9.5} ry={10} lid={PALE_SHELL} tilt={-14} />
      <SadEye x={86} y={50} rx={9.5} ry={10} lid={PALE_SHELL} tilt={14} />
      <Line d="M40 73Q50 62 60 73" />
      <Tear x={12} y={61} size={1.1} />
      <Tear x={88} y={61} size={1.1} />
      <Claw x={27} y={87} turn={-112} color={PALE_SHELL} />
      <Claw x={73} y={87} turn={112} flip color={PALE_SHELL} />
    </>
  ),
  shocked: (
    <>
      <Tube
        d="M20 78L3 84M26 84L12 98M80 78L97 84M74 84L88 98"
        color={DARK_SHELL}
        width={3.5}
      />
      <Tube d="M24 66Q12 66 13 54M76 66Q88 66 87 54" color={SHELL} width={6} />
      <Claw x={13} y={42} turn={-20} />
      <Claw x={87} y={42} turn={20} flip />
      <Tube d="M39 60L36 14M61 60L64 14" color={SHELL} width={5} />
      <Solid
        d="M16 72Q18 53 50 53Q82 53 84 72Q82 92 50 93Q18 92 16 72Z"
        color={SHELL}
        shade="M69 55Q83 60 84 72Q82 92 50 93Q73 88 73 72Q73 60 63 54Z"
        dark={DARK_SHELL}
      />
      <Eye x={35} y={4} rx={12} ry={13.5} pupil={2.8} />
      <Eye x={65} y={4} rx={12} ry={13.5} pupil={2.8} />
      <Gasp x={49} y={74} w={9} h={11} />
    </>
  ),
};

// Hot dog: has mustard hair, droops into a frown, and shoots out of its bun.

const SAUSAGE = "#e8573a";
const DARK_SAUSAGE = "#b5341f";
const PALE_SAUSAGE = "#d4664c";
const BUN = "#f7bd68";
const DARK_BUN = "#d18a35";
const MUSTARD = "#ffd21f";

const hotdog: Drawings = {
  happy: (
    <>
      <Arm d="M16 62Q2 56 6 38" x={6} y={33} />
      <Arm d="M84 64Q99 60 95 44" x={95} y={39} />
      <g transform="rotate(5 50 60)">
        <Solid
          d="M24 34Q12 34 12 48V80Q13 95 30 95H70Q87 95 88 80V48Q88 34 76 34Z"
          color={BUN}
          shade="M76 34Q88 34 88 48V80Q87 95 70 95H66Q79 92 79 80V48Q79 37 70 34Z"
          dark={DARK_BUN}
        />
        <Solid
          d="M31 24Q31 5 50 5Q69 5 69 24V82Q69 101 50 101Q31 101 31 82Z"
          color={SAUSAGE}
          shade="M56 6Q69 9 69 24V82Q69 98 56 100Q62 94 62 82V24Q62 10 56 6Z"
          dark={DARK_SAUSAGE}
        />
        <Tube d="M50 9Q35 5 39 -4Q45 -13 57 -8Q65 -2 58 3Q52 5 51 -1" color={MUSTARD} width={5} />
        <Eye x={41} y={28} rx={7.5} ry={9.5} lookX={1} lookY={1} pupil={4.2} />
        <Eye x={58} y={28} rx={7.5} ry={9.5} lookX={1} lookY={1} pupil={4.2} />
        <Grin x={49} y={41} w={12} h={14} />
        <Line d="M46 65C60 65 60 72 50 74S40 82 50 84S58 90 52 93" width={8.5} />
        <Line d="M46 65C60 65 60 72 50 74S40 82 50 84S58 90 52 93" color={MUSTARD} width={4.5} />
      </g>
    </>
  ),
  sad: (
    <>
      <ellipse cx="50" cy="97" rx="50" ry="5" fill={MUSTARD} />
      <path d="M12 62Q10 34 50 34Q90 34 88 62Z" fill={BUN} />
      <Tube d="M8 83Q14 62 50 62Q86 62 92 83" color={PALE_SAUSAGE} width={29} />
      <Solid
        d="M10 72Q50 86 90 72Q94 97 74 97H26Q6 97 10 72Z"
        color={BUN}
        shade="M90 72Q94 97 74 97H68Q82 95 81 76Z"
        dark={DARK_BUN}
      />
      <Tube d="M57 46Q56 33 44 33Q29 34 26 52" color={MUSTARD} width={5} />
      <SadEye x={40} y={56} rx={8} ry={8.5} lid={PALE_SAUSAGE} tilt={-14} />
      <SadEye x={59} y={56} rx={8} ry={8.5} lid={PALE_SAUSAGE} tilt={14} />
      <Line d="M43 73Q50 66 57 73" />
      <Tear x={33} y={66} size={1.3} color={MUSTARD} />
      <Tear x={66} y={66} size={1.3} color={MUSTARD} />
    </>
  ),
  shocked: (
    <>
      <Arm d="M36 50Q14 52 12 36" x={12} y={32} />
      <Arm d="M64 50Q86 52 88 36" x={88} y={32} />
      <Solid
        d="M24 60Q12 60 12 71V87Q13 99 30 99H70Q87 99 88 87V71Q88 60 76 60Z"
        color={BUN}
        shade="M76 60Q88 60 88 71V87Q87 99 70 99H66Q79 97 79 87V71Q79 63 70 60Z"
        dark={DARK_BUN}
      />
      <path d="M32 60H68V84Q68 99 50 99Q32 99 32 84Z" fill="#a85a24" />
      <Tube d="M50 14Q37 9 48 5Q62 2 52 -3Q46 -5 50 -8" color={MUSTARD} width={5} />
      <Solid
        d="M32 30Q32 13 50 13Q68 13 68 30V57Q68 74 50 74Q32 74 32 57Z"
        color={SAUSAGE}
        shade="M56 14Q68 17 68 30V57Q68 71 56 73Q62 67 62 57V30Q62 18 56 14Z"
        dark={DARK_SAUSAGE}
      />
      <Eye x={41} y={32} rx={9.5} ry={11.5} pupil={2.5} />
      <Eye x={60} y={31} rx={9} ry={10.5} pupil={2.4} />
      <Gasp x={50} y={56} w={7.5} h={9} />
      <path
        d="M20 12q-10 0-12-8q10 0 12 8ZM80 12q10 0 12-8q-10 0-12 8Z"
        fill={MUSTARD}
        strokeWidth="2.4"
      />
    </>
  ),
};

// Firecracker: dances with its fuse lit, turns out to be a dud, and goes off.

const firecracker: Drawings = {
  happy: (
    <>
      <path d={star(9, 17, 9, 68, 3)} fill="#ff8a1f" />
      <path d={star(5, 8, 4, 68, 3)} fill={YELLOW} stroke="none" />
      <Line d="M46 24Q44 8 60 6" width={4} />
      <Line d="M42 80L37 92M58 80L74 85" width={5} />
      <path d="M26 98Q26 88 37 89Q43 90 43 98Z" fill={BLUE} />
      <path d="M69 92Q72 78 80 77Q87 78 84 87Z" fill={BLUE} />
      <Arm d="M32 54Q13 52 13 34" x={13} y={30} />
      <Arm d="M68 56Q88 60 90 44" x={91} y={40} />
      <g transform="rotate(-4 50 50)">
        <Solid
          d="M30 25V79Q50 88 70 79V25Z"
          color={RED}
          shade="M62 25H70V79L62 82Z"
          dark={DARK_RED}
        />
        <path d="M30 68Q50 77 70 68V79Q50 88 30 79Z" fill={BLUE} />
        <path d={star(5, 5.5, 2.4, 50, 78)} fill={WHITE} stroke="none" />
        <ellipse cx="50" cy="25" rx="20" ry="5.5" fill={WHITE} />
        <Eye x={41} y={43} rx={7.5} ry={9.5} lookX={1} lookY={1} pupil={4.2} />
        <Eye x={59} y={43} rx={7.5} ry={9.5} lookX={1} lookY={1} pupil={4.2} />
        <Grin x={50} y={55} w={12} h={12} />
      </g>
    </>
  ),
  sad: (
    <>
      <ellipse cx="46" cy="96" rx="46" ry="5" fill={WATER} />
      <path d="M26 64V90Q45 98 64 90V64Z" fill={BLUE} />
      <path d={star(5, 6, 2.6, 45, 85)} fill={WHITE} stroke="none" />
      <g transform="rotate(18 62 70)">
        <Line d="M46 28Q50 12 62 16Q72 20 70 34" width={4} />
        <Solid
          d="M26 28V72Q45 80 64 72V28Z"
          color="#d9505c"
          shade="M57 28H64V72L57 75Z"
          dark="#9c2440"
        />
        <ellipse cx="45" cy="28" rx="19" ry="5.5" fill="#e8e4f5" />
        <SadEye x={37} y={47} rx={7.5} ry={8.5} lid="#d9505c" tilt={-14} />
        <SadEye x={54} y={47} rx={7.5} ry={8.5} lid="#d9505c" tilt={14} />
        <Line d="M38 66Q45 59 52 66" />
        <Tear x={32} y={54} />
      </g>
      <path
        d="M84 30Q76 30 77 22Q80 16 85 18Q90 10 96 17Q103 20 98 28Q92 32 84 30Z"
        fill="#a9a3c4"
      />
      <path d="M12 98Q8 84 17 83Q26 84 28 98ZM62 98Q64 84 73 83Q82 84 78 98Z" fill="#6f94dd" />
    </>
  ),
  shocked: (
    <>
      <path d={star(11, 47, 27, 50, 32)} fill={YELLOW} />
      <path d={star(11, 33, 19, 50, 32)} fill="#ff8a1f" stroke="none" />
      <path d="M30 48V34L37 40L43 26L50 38L57 26L63 40L70 34V48Z" fill={DARK_RED} />
      <Arm d="M30 74L12 78" x={9} y={78} />
      <Arm d="M70 74L88 78" x={91} y={78} />
      <path d="M30 40L36 45L43 41L50 46L57 41L64 45L70 40V92Q50 101 30 92Z" fill="#6a5d86" />
      <path
        d="M32 60L16 58L4 40L15 43L19 33L33 42ZM68 60L84 58L96 40L85 43L81 33L67 42Z"
        fill={RED}
      />
      <path d="M30 80L37 84L43 79L50 85L57 79L63 84L70 80V92Q50 101 30 92Z" fill={RED} />
      <Eye x={40} y={56} rx={9.5} ry={11} pupil={2.5} />
      <Eye x={60} y={56} rx={9.5} ry={11} pupil={2.5} />
      <Gasp x={50} y={76} w={6.5} h={7.5} />
    </>
  ),
};

// Flamingo pool float: rides the waves, springs a leak, and pops its plug.

const FLAMINGO = "#ff5fa2";
const DARK_FLAMINGO = "#d9297a";

const waves = (
  <path
    d="M0 92q8-9 17 0t17 0t17 0t17 0t17 0q8-7 13 0Q103 102 92 102H8Q-5 102 0 92Z"
    fill={WATER}
  />
);

const flamingo: Drawings = {
  happy: (
    <>
      <path d="M12 66Q-2 64 -2 50Q10 50 20 58Z" fill={FLAMINGO} />
      <Solid
        d="M2 74A43 21 0 0 1 88 74A43 21 0 0 1 2 74Z"
        color={FLAMINGO}
        shade="M2 76Q20 92 50 90Q78 88 88 72A43 21 0 0 1 2 76Z"
        dark={DARK_FLAMINGO}
      />
      <ellipse cx="42" cy="68" rx="23" ry="7.5" fill="#c9fbff" />
      <Line d="M36 48L28 28L20 27" width={7} />
      <Line d="M36 48L28 28L20 27" color={WHITE} width={2.5} />
      <path d="M27 42H51L47 69Q39 73 31 69Z" fill={YELLOW} />
      <circle cx="49" cy="40" r="7.5" fill="#b9f23a" />
      <Line d="M72 72Q94 54 76 40Q60 28 64 14" width={20} />
      <circle cx="64" cy="12" r="13.5" fill={FLAMINGO} />
      <Line d="M72 72Q94 54 76 40Q60 28 64 14" color={FLAMINGO} width={14} />
      <path d="M74 5Q93 2 97 15Q99 26 91 31Q88 21 72 20Z" fill={CREAM} />
      <path d="M96 13Q100 25 91 31Q89 25 86 22Q93 20 96 13Z" fill={INK} />
      <Eye x={66} y={9} rx={7} ry={8} lookX={1.5} pupil={4} />
      <Dot x={62} y={22} color="#ffb3d1" />
      {waves}
    </>
  ),
  sad: (
    <>
      <path
        d="M2 90Q0 78 16 80Q24 72 36 79Q48 72 58 79Q72 74 80 82Q94 84 92 94Q60 101 30 99Q6 101 2 90Z"
        fill="#ee86b2"
      />
      <Line d="M18 90q8-4 14 1M40 88q6 6 14 2" width={2.4} />
      <Line d="M76 88Q90 28 60 28Q36 29 34 48" width={18} />
      <circle cx="33" cy="51" r="14" fill="#ee86b2" />
      <Line d="M76 90Q90 28 60 28Q36 29 34 48" color="#ee86b2" width={12} />
      <path d="M20 55Q7 64 11 79Q15 86 22 85Q22 73 37 66Z" fill={CREAM} />
      <path d="M11 78Q15 86 22 85Q22 79 25 75Q17 79 11 78Z" fill={INK} />
      <SadEye x={33} y={49} rx={8} ry={9} lid="#d9689a" tilt={-10} />
      <Tear x={42} y={58} size={1.2} />
      <Line d="M95 86l8-6M97 93h8" width={2.6} />
    </>
  ),
  shocked: (
    <>
      <Solid
        d="M2 74A44 24 0 0 1 90 74A44 24 0 0 1 2 74Z"
        color={FLAMINGO}
        shade="M2 76Q20 94 50 92Q80 90 90 72A44 24 0 0 1 2 76Z"
        dark={DARK_FLAMINGO}
      />
      <ellipse cx="42" cy="66" rx="20" ry="6" fill="#c9fbff" />
      <Line d="M62 74V14" width={20} />
      <circle cx="62" cy="12" r="14" fill={FLAMINGO} />
      <Line d="M62 74V14" color={FLAMINGO} width={14} />
      <path d="M72 12L98 -2L88 38Z" fill={MOUTH} />
      <path d="M70 4Q88 -10 102 -6Q104 2 98 6Q86 4 72 16Z" fill={CREAM} />
      <path d="M70 18Q84 22 94 36Q90 44 84 42Q74 38 66 24Z" fill={CREAM} />
      <Eye x={54} y={3} rx={8} ry={10} pupil={2.3} />
      <Eye x={69} y={1} rx={8} ry={10} pupil={2.3} />
      {waves}
      <Line d="M8 60L-2 52M14 55L8 44" color={WHITE} width={2.6} />
      <rect x="-3" y="28" width="11" height="13" rx="3" fill={YELLOW} transform="rotate(-32 3 36)" />
    </>
  ),
};

// Nutcracker: salutes, slips behind its hat, and drops its jaw.

/** The shoulders can drop, but the bottom edge stays put. */
const Coat = ({ drop = 0 }: { drop?: number }) => (
  <>
    <path
      d={`M12 101Q12 ${79 + drop} 32 ${77 + drop}H68Q88 ${79 + drop} 88 101Z`}
      fill="#e5203f"
    />
    <path
      d="M10 86Q12 74 28 76L30 84ZM90 86Q88 74 72 76L70 84Z"
      fill={GOLD}
      transform={`translate(0 ${drop})`}
    />
  </>
);

const hat = (
  <>
    <path d="M27 3H73L69 30H31Z" fill={BLUE} />
    <path d="M66 3H73L69 30H63Z" fill="#17308f" stroke="none" />
    <path d="M30 23H70L69 31H31Z" fill={GOLD} />
    <path d={star(5, 8, 3.6, 49, 13)} fill={GOLD} strokeWidth="2" />
    <path d="M25 30H75Q75 38 50 38Q25 38 25 30Z" fill={INK} />
  </>
);

const nutcracker: Drawings = {
  happy: (
    <>
      <Coat />
      <path d="M31 36Q16 44 22 64Q28 68 34 62ZM69 36Q84 44 78 64Q72 68 66 62Z" fill={WHITE} />
      <rect x="31" y="32" width="38" height="34" rx="4" fill="#ffcf9e" />
      <path d="M35 74H65L62 88L50 97L38 88Z" fill={WHITE} />
      <rect x="34" y="58" width="32" height="17" rx="3" fill={WHITE} />
      <Line d="M34 66.5H66M42 59V74M50 59V74M58 59V74" width={2.2} />
      <path
        d="M50 53Q38 45 23 51Q30 63 50 59Q70 63 77 51Q62 45 50 53Z"
        fill={WHITE}
      />
      <Eye x={41} y={43} rx={6} ry={7} pupil={3.6} />
      <Eye x={59} y={43} rx={6} ry={7} pupil={3.6} />
      <Dot x={34} y={51} r={3.4} color={PINK} />
      <Dot x={66} y={51} r={3.4} color={PINK} />
      <ellipse cx="50" cy="51" rx="4.5" ry="4" fill="#ff8f6b" />
      <g transform="rotate(-5 50 30) translate(0 -1)">
        <path d="M58 2Q60 -12 74 -8Q70 -2 66 3Z" fill={PINK} />
        {hat}
      </g>
      <Tube d="M84 92L95 68L79 42" color="#e5203f" width={8} />
      <circle cx="77" cy="39" r="7" fill={WHITE} />
    </>
  ),
  sad: (
    <>
      <Coat drop={5} />
      <path d="M31 44Q18 56 20 80Q28 80 34 70ZM69 44Q82 56 80 80Q72 80 66 70Z" fill={WHITE} />
      <rect x="31" y="40" width="38" height="40" rx="4" fill="#f4c79c" />
      <path d="M36 80H64L60 92L50 100L40 92Z" fill={WHITE} />
      <Line d="M42 81Q50 75 58 81" />
      <path
        d="M50 65Q38 62 32 72Q28 84 23 88Q38 90 50 71Q62 90 77 88Q72 84 68 72Q62 62 50 65Z"
        fill={WHITE}
      />
      <SadEye x={42} y={54} rx={6.5} ry={7.5} lid="#f4c79c" tilt={-16} />
      <ellipse cx="50" cy="64" rx="4.5" ry="5" fill="#ff8f6b" />
      <Tear x={37} y={60} />
      <Line d="M34 45l11-4" width={3.6} />
      <g transform="rotate(17 50 40) translate(2 11)">{hat}</g>
      <path d="M80 22Q94 24 92 40Q84 36 78 30Z" fill={PINK} />
    </>
  ),
  shocked: (
    <>
      <Arm d="M20 88Q2 74 8 54" x={8} y={50} />
      <Arm d="M80 88Q98 74 92 54" x={92} y={50} />
      <Coat drop={4} />
      <g transform="rotate(-14 50 14) translate(12 -9) scale(.76)">{hat}</g>
      <Line d="M28 27l-5-6M72 27l5-6" width={2.6} />
      <path
        d="M31 34Q14 30 18 42Q12 48 20 52Q16 60 32 58ZM69 34Q86 30 82 42Q88 48 80 52Q84 60 68 58Z"
        fill={WHITE}
      />
      <path d="M31 60V38Q31 28 50 28Q69 28 69 38V60Z" fill="#ffcf9e" />
      <Line d="M46 28q-4-6 1-8M53 28q5-4 3-8" width={2.4} />
      <rect x="35" y="58" width="30" height="25" fill={MOUTH} />
      <rect x="35" y="58" width="30" height="7" fill={WHITE} />
      <Line d="M42.5 59V65M50 59V65M57.5 59V65" width={2} />
      <rect x="35" y="78" width="30" height="7" fill={WHITE} />
      <Line d="M42.5 78V84M50 78V84M57.5 78V84" width={2} />
      <path d="M33 84H67L62 93L50 100L38 93Z" fill={WHITE} />
      <path
        d="M50 56Q40 46 27 45Q29 58 50 60Q71 58 73 45Q60 46 50 56Z"
        fill={WHITE}
      />
      <Eye x={40} y={41} rx={8.5} ry={9.5} pupil={2.3} />
      <Eye x={60} y={41} rx={8.5} ry={9.5} pupil={2.3} />
      <ellipse cx="50" cy="53" rx="4" ry="3.6" fill="#ff8f6b" />
    </>
  ),
};

// Gingerbread cookie: dances, goes soggy in a glass of milk, and gets a bite taken out.

const COOKIE = "#cf8440";
const DARK_COOKIE = "#95511f";
const PALE_COOKIE = "#b87643";

/** Arms, legs, and a body as wide lines, with the edge of the cookie showing on the right. */
const CookieBody = ({ d }: { d: string }) => (
  <>
    <Line d={d} width={24} />
    <Line d={d} color={DARK_COOKIE} width={18} />
    <g transform="translate(-1.8 -.5)">
      <Line d={d} color={COOKIE} width={14.5} />
    </g>
  </>
);

const gingerbread: Drawings = {
  happy: (
    <>
      <CookieBody d="M45 56V70M55 56V70M50 56L15 66M50 56L86 38M45 70L34 91M55 70L80 86" />
      <Line
        d="M20 57q4 3 2 7t3 8M76 35q5 2 4 6t5 7M28 82q5 0 7 4t8 4M69 89q4-3 3-7t5-6"
        color={WHITE}
      />
      <Dot x={50} y={62} r={3.6} color={YELLOW} />
      <Dot x={50} y={73} r={3.6} color={TEAL} />
      <Solid
        d="M28 25A22 22 0 0 1 72 25A22 22 0 0 1 28 25Z"
        color={COOKIE}
        shade="M58 4.5A22 22 0 0 1 58 45.5Q67 37 67 25Q67 13 58 4.5Z"
        dark={DARK_COOKIE}
      />
      <Line d="M35 14Q41 5 48 11Q54 4 63 13" color={WHITE} width={3.6} />
      <Eye x={41} y={24} rx={7.5} ry={9} lookX={1} lookY={1} pupil={4.2} />
      <Eye x={58} y={24} rx={7.5} ry={9} lookX={1} lookY={1} pupil={4.2} />
      <Grin x={49.5} y={34} w={10} h={9} />
      <path d="M50 51L38 44V58ZM50 51L62 44V58Z" fill={PINK} />
    </>
  ),
  sad: (
    <>
      <path d="M19 52L26 99H74L81 52Z" fill="#c4ecff" />
      <path
        d="M34 88V54Q24 46 27 30Q28 8 50 8Q74 8 74 32Q76 48 66 54V88Z"
        fill={PALE_COOKIE}
      />
      <path d="M22 74q7-6 14 0t14 0t14 0t14 0L74 99H26Z" fill={WHITE} />
      <path d="M19 52L26 99H74L81 52" fill="none" />
      <Line d="M34 84l1 8" color="#9fd4f5" width={3.4} />
      <Tube
        d="M32 68Q28 48 16 53Q9 58 10 74M68 68Q72 48 84 53Q91 58 90 74"
        color={PALE_COOKIE}
        width={12}
      />
      <Line d="M5 68q3 3 5 0t6 0M84 68q3 3 5 0t6 0" color={WHITE} />
      <Line d="M34 22Q40 11 47 17Q54 10 65 20L66 28" color={WHITE} width={3.6} />
      <SadEye x={41} y={33} rx={8} ry={9} lid={PALE_COOKIE} tilt={-14} />
      <SadEye x={60} y={33} rx={8} ry={9} lid={PALE_COOKIE} tilt={14} />
      <Line d="M43 52Q50 44 58 52" />
      <Tear x={35} y={41} />
      <Tear x={67} y={41} size={0.9} />
      <Tear x={9} y={84} color={WHITE} />
    </>
  ),
  shocked: (
    <>
      <CookieBody d="M45 62V74M55 62V74M50 62L17 44M50 62L83 44M45 74L26 91M55 74L74 91" />
      <Line
        d="M15 53q5-1 6-5t7-5M72 43q2 5 6 5t5 6M23 80q5 1 6 5t6 5M65 90q0-5 5-5t6-5"
        color={WHITE}
      />
      <Dot x={50} y={68} r={3.6} color={YELLOW} />
      <Dot x={50} y={79} r={3.6} color={TEAL} />
      <Solid
        d="M46 6.4A24 24 0 1 0 73.5 25Q65 26 64 18.5Q56 21 55 13Q47 14 46 6.4Z"
        color={COOKIE}
        shade="M73.5 25A24 24 0 0 1 58 52.6Q68 43 68.5 25Z"
        dark={DARK_COOKIE}
      />
      <Line d="M32 20Q36 10 44 15" color={WHITE} width={3.6} />
      <path
        d="M84 -2l8 1l-3 8l-8-2ZM68 -8l7 2l-4 6l-6-3ZM90 16l7 3l-5 5l-5-4Z"
        fill={COOKIE}
        strokeWidth="2.4"
      />
      <Eye x={40} y={29} rx={8.5} ry={10} lookX={3} lookY={-4} pupil={2.6} />
      <Eye x={59} y={31} rx={8} ry={9} lookX={2.5} lookY={-3.5} pupil={2.5} />
      <Gasp x={49} y={47} w={6} h={6.5} />
      <path d="M50 57L38 50V64ZM50 57L62 50V64Z" fill={PINK} />
    </>
  ),
};

// Snowman: is about to throw a snowball, melts, and loses its head.

const DARK_SNOW = "#b9ccfa";
const CARROT = "#ff8a1f";

/** Bare branches, for arms. */
const Twigs = ({ d }: { d: string }) => (
  <>
    <Line d={d} width={7.5} />
    <Line d={d} color="#a85a24" width={2.8} />
  </>
);

const woolHat = (
  <>
    <circle cx="50" cy="-3" r="6.5" fill={YELLOW} />
    <path d="M30 24Q30 0 50 0Q70 0 70 24Q50 14 30 24Z" fill="#7b3fe4" />
    <path d="M27 25Q50 11 73 25L72 33Q50 20 28 33Z" fill={YELLOW} />
  </>
);

const snowman: Drawings = {
  happy: (
    <>
      <Twigs d="M28 80L5 62M13 68L2 70" />
      <Twigs d="M72 78L93 50M86 59L98 61" />
      <circle cx="93" cy="42" r="9" fill={WHITE} />
      <Solid
        d="M21 83A29 17 0 0 1 79 83A29 17 0 0 1 21 83Z"
        color={WHITE}
        shade="M60 67A29 17 0 0 1 60 99Q71 93 71 83Q71 73 60 67Z"
        dark={DARK_SNOW}
      />
      <Dot x={44} y={83} color={INK} />
      <Dot x={44} y={93} color={INK} />
      <path d="M56 66L68 88L57 92L49 70Z" fill={RED} />
      <Solid
        d="M25 38A25 25 0 0 1 75 38A25 25 0 0 1 25 38Z"
        color={WHITE}
        shade="M59 14.7A25 25 0 0 1 59 61.3Q68 52 68 38Q68 24 59 14.7Z"
        dark={DARK_SNOW}
      />
      <path d="M29 58Q50 70 71 58L74 66Q50 80 26 66Z" fill={RED} />
      {woolHat}
      <Eye x={41} y={37} rx={7.5} ry={9} lookX={1} lookY={1} pupil={4.2} />
      <Eye x={59} y={37} rx={7.5} ry={9} lookX={1} lookY={1} pupil={4.2} />
      <Grin x={49} y={51} w={13} h={10} />
      <path d="M48 43Q60 41 71 47Q60 51 49 49.5Q45 46 48 43Z" fill={CARROT} />
    </>
  ),
  sad: (
    <>
      <path
        d="M10 86Q-3 86 -1 94Q2 101 16 99Q30 104 44 99Q60 104 74 99Q92 103 99 96Q104 87 90 86Z"
        fill="#a5ddff"
      />
      <Twigs d="M16 92L4 66M9 77L-1 78" />
      <Solid
        d="M22 88Q18 40 50 38Q82 40 78 88Q74 97 66 90Q58 97 50 91Q40 97 34 90Q26 97 22 88Z"
        color={WHITE}
        shade="M58 39Q82 44 78 88Q74 96 68 91Q74 54 58 39Z"
        dark={DARK_SNOW}
      />
      <SadEye x={40} y={62} rx={8} ry={9} lid={DARK_SNOW} tilt={-14} />
      <SadEye x={60} y={62} rx={8} ry={9} lid={DARK_SNOW} tilt={14} />
      <Line d="M36 86Q41 79 46 85" />
      <path d="M46 69Q52 65 56 70Q60 80 56 92Q46 82 46 69Z" fill={CARROT} />
      <Tear x={34} y={69} />
      <Tear x={68} y={69} size={0.9} />
      <g transform="rotate(12 50 40) translate(3 22)">{woolHat}</g>
      <Dot x={87} y={93} color={INK} />
    </>
  ),
  shocked: (
    <>
      <Twigs d="M28 84L8 58M14 66L3 66M72 84L92 58M86 66L97 66" />
      <Solid
        d="M21 85A29 16 0 0 1 79 85A29 16 0 0 1 21 85Z"
        color={WHITE}
        shade="M60 70A29 16 0 0 1 60 100Q71 94 71 85Q71 76 60 70Z"
        dark={DARK_SNOW}
      />
      <path d="M30 70Q50 80 70 70L73 77Q50 90 27 77Z" fill={RED} />
      <Line d="M36 66v-5M50 69v-6M64 66v-5" width={2.6} />
      <Solid
        d="M26 34A24 24 0 0 1 74 34A24 24 0 0 1 26 34Z"
        color={WHITE}
        shade="M59 11.5A24 24 0 0 1 59 56.5Q67 48 67 34Q67 20 59 11.5Z"
        dark={DARK_SNOW}
      />
      <g transform="rotate(-12 50 0) translate(6 -7) scale(.88)">{woolHat}</g>
      <Eye x={40} y={32} rx={9} ry={10.5} pupil={2.5} />
      <Eye x={59} y={32} rx={8.5} ry={10} pupil={2.4} />
      <Gasp x={49} y={49} w={5.5} h={6.5} />
      <path d="M82 28Q94 24 104 34Q92 38 84 36Q79 32 82 28Z" fill={CARROT} />
    </>
  ),
};

// Toy train: chugs along, breaks down, and slams on the brakes.

const TRAIN_GREEN = "#1fae5b";

/** Wheels with a yellow hub, each given as its middle and its size. */
const Wheels = ({ at }: { at: [number, number, number][] }) =>
  at.map(([x, y, r]) => (
    <g key={x}>
      <circle cx={x} cy={y} r={r} fill={BLUE} />
      <circle cx={x} cy={y} r={r * 0.35} fill={YELLOW} strokeWidth="2" />
    </g>
  ));

const Cab = ({ color = TRAIN_GREEN, dark = "#0f7a43" }: TrainPartProps) => (
  <>
    <Solid d="M9 18H37V78H9Z" color={color} shade="M30 18H37V78H30Z" dark={dark} />
    <rect x="15" y="26" width="14" height="16" rx="2" fill="#c9fbff" />
  </>
);

const Boiler = ({ color = RED, dark = DARK_RED }: TrainPartProps) => (
  <Solid
    d="M37 36H82Q94 36 94 48V66Q94 78 82 78H37Z"
    color={color}
    shade="M82 36Q94 36 94 48V66Q94 78 82 78H76Q86 77 86 66V48Q86 37 76 36Z"
    dark={dark}
  />
);

interface TrainPartProps {
  color?: string;
  dark?: string;
}

const roof = <path d="M3 19Q3 10 12 10H34Q43 10 43 19Z" fill={YELLOW} />;
const bumper = <path d="M94 74L104 92H86V78Z" fill={YELLOW} />;

const train: Drawings = {
  happy: (
    <>
      <circle cx="83" cy="0" r="8" fill={WHITE} />
      <circle cx="66" cy="-5" r="6" fill={WHITE} />
      <circle cx="54" cy="0" r="4" fill={WHITE} />
      <g transform="rotate(-5 20 90)">
        <path d="M77 37V26L72 16H94L89 26V37Z" fill={YELLOW} />
        <Boiler />
        <Cab />
        {roof}
        {bumper}
        <Eye x={52} y={46} rx={8.5} ry={11} lookX={1} lookY={1} pupil={4.6} />
        <Eye x={71} y={46} rx={8.5} ry={11} lookX={1} lookY={1} pupil={4.6} />
        <Grin x={61} y={59} w={14} h={15} />
        <Wheels at={[[22, 85, 14], [53, 89, 10], [77, 89, 10]]} />
      </g>
    </>
  ),
  sad: (
    <>
      <g transform="rotate(9 20 80) translate(-4 4)">
        <Tube d="M77 38V24Q77 12 86 12Q95 13 95 24" color="#e3c04a" width={9} />
        <rect x="86" y="23" width="18" height="7" rx="2" fill="#e3c04a" />
        <Boiler color="#d9606a" dark="#9c2f48" />
        <Cab color="#5b9c78" dark="#39704f" />
        <g transform="rotate(-14 23 19)">{roof}</g>
        <SadEye x={52} y={50} rx={8.5} ry={10} lid="#d9606a" tilt={-14} />
        <SadEye x={71} y={50} rx={8.5} ry={10} lid="#d9606a" tilt={14} />
        <Line d="M52 72Q61 63 70 72" />
        <Tear x={46} y={58} />
        <Tear x={77} y={58} size={0.9} />
      </g>
      <Wheels at={[[16, 86, 14], [46, 91, 9]]} />
      <ellipse cx="90" cy="97" rx="12" ry="4.5" fill={BLUE} />
      <Dot x={90} y={96.5} r={2.4} color={YELLOW} />
      <path d="M96 58Q90 56 92 52Q94 47 99 50Q105 51 103 56Q101 60 96 58Z" fill="#a9a3c4" />
    </>
  ),
  shocked: (
    <>
      <path
        d="M70 14Q60 16 58 7Q56 -2 66 -3Q68 -13 80 -11Q92 -14 96 -4Q106 -1 102 8Q98 16 88 14Z"
        fill={WHITE}
      />
      <path d={star(7, 14, 7, 6, 92)} fill={YELLOW} />
      <g transform="rotate(-12 20 90)">
        <path d="M77 40V32L73 25H93L89 32V40Z" fill={YELLOW} />
        <Boiler />
        <Cab />
        {bumper}
        <Eye x={52} y={46} rx={11} ry={13} pupil={2.8} />
        <Eye x={74} y={45} rx={10} ry={12} pupil={2.6} />
        <Gasp x={63} y={68} w={8} h={8} />
        <Wheels at={[[22, 85, 14], [55, 94, 9.5], [80, 97, 9.5]]} />
      </g>
      <g transform="rotate(-22 20 10) translate(-4 -8)">{roof}</g>
    </>
  ),
};

const drawings: Record<AvatarName, Drawings> = {
  can,
  icecream,
  apple,
  pelican,
  crab,
  hotdog,
  firecracker,
  flamingo,
  nutcracker,
  gingerbread,
  snowman,
  train,
};

interface AvatarProps {
  name: AvatarName;
  mood: Mood;
  /** The width, in pixels. */
  size?: number;
  /** What a screen reader says. Leave it out next to a name that says it already. */
  label?: string;
}

export function Avatar({ name, mood, size = 46, label }: AvatarProps) {
  return (
    <svg
      className="avatar"
      width={size}
      height={(size * 114) / 108}
      viewBox="-4 -12 108 114"
      overflow="visible"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        {drawings[name][mood]}
      </g>
    </svg>
  );
}
