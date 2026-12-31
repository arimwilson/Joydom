import { type CSSProperties, type ReactNode, memo, useId } from "react";
import type { Theme } from "../server/messages";
import "./scenery.css";

// The world behind the game: a cozy old house at Christmas, and the pier at Oceanside on the
// 4th of July. Each piece is its own drawing, all at one scale, standing on the ground or
// against an edge, so a tall phone and a wide desktop both get a whole picture.

type Props = { theme: Theme };

const ink = "#1b1033";
const [white, cream, yellow, orange] = ["#fff", "#fff4dc", "#ffe033", "#ffb03a"];
const [red, pink, teal, lime] = ["#e5203f", "#ff3d8b", "#25cfc0", "#b9f23a"];
const [green, pine, blue, sky] = ["#19b35a", "#0e8a4a", "#2b4fd8", "#62c4ff"];
const [wood, bark, trunk, lit] = ["#c8743a", "#8a431f", "#a85a24", "#fff27a"];
const [plum, violet, mint, shade] = ["#c2347a", "#7b4be0", "#14a08f", "#3a1238"];
const bulbs = ["#ff5b9f", yellow, "#3fe8d2", "#ff9a2e", lime];

const times = <T,>(count: number, draw: (i: number) => T) =>
  Array.from({ length: count }, (_, i) => draw(i));
const row = (count: number, draw: (i: number) => string) => times(count, draw).join("");
/** A number from 0 to 1 that looks random but never changes. */
const chance = (i: number) => Math.abs(Math.sin(i * 78.233 + 4) * 43758.5) % 1;

// Shapes, as path data

type Point = [x: number, y: number];
const box = (x: number, y: number, width: number, height: number) =>
  `M${x} ${y}h${width}v${height}h${-width}Z`;
const oval = (x: number, y: number, a: number, b: number) =>
  `M${x - a} ${y}a${a} ${b} 0 1 0 ${2 * a} 0a${a} ${b} 0 1 0 ${-2 * a} 0Z`;
const dot = (x: number, y: number, r: number) => oval(x, y, r, r);
/** The point on a circle that's this many turns clockwise from its top. */
const around = (x: number, y: number, r: number, turns: number): Point => [
  Math.round((x + r * Math.sin(turns * 2 * Math.PI)) * 10) / 10,
  Math.round((y - r * Math.cos(turns * 2 * Math.PI)) * 10) / 10,
];
const star = (x: number, y: number, r: number, points = 5, inner = 0.45) =>
  `M${times(points * 2, (i) => around(x, y, i % 2 ? r * inner : r, i / points / 2)).join("L")}Z`;
/** A string hanging from (x1, y) to (x2, y), and places along it for bulbs. */
const string = (x1: number, x2: number, y: number, sag: number) =>
  `M${x1} ${y}Q${(x1 + x2) / 2} ${y + 2 * sag} ${x2} ${y}`;
const along = (count: number, x1: number, x2: number, y: number, sag: number) =>
  times(count, (i): Point => {
    const t = (i + 0.5) / count;
    return [x1 + (x2 - x1) * t, y + 4 * sag * t * (1 - t)];
  });

type Shape = [d: string, fill: string, line?: string, width?: number];
/** A line with the dark outline around it, for poles, branches, and strings. */
const stick = (d: string, color: string, width = 5): Shape[] => [
  [d, "none", ink, width + 5],
  [d, "none", color, width],
];
/** Shapes, back to front. */
const Shapes = ({ of }: { of: Shape[] }) =>
  of.map(([d, fill, line, width], i) => (
    <path key={i} d={d} fill={fill} stroke={line} strokeWidth={width} />
  ));

type MoveProps = { x: number; y?: number; turn?: number; size?: number; flip?: boolean };
const Move = ({ x, y = 0, turn = 0, size = 1, flip, of }: MoveProps & { of: Shape[] }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${flip ? -size : size} ${size})`}>
    <Shapes of={of} />
  </g>
);

/** Numbers are in the drawings' own units. "down" is from the top of the ground. */
type Place = { [side in "left" | "right" | "top" | "down" | "size"]?: number | string };
const variables = (place: Place, prefix: string) =>
  Object.entries(place).map(([side, value]) => [
    prefix + side,
    typeof value === "number" && side !== "size" ? `calc(${value} * var(--u))` : value,
  ]);

type Drawing = { name: string; size: Point; of?: Shape[]; children?: ReactNode };
/** One piece of a scene, outlined in ink, and where it goes on tall and wide screens. */
const Piece = ({ name, size, of = [], at = {}, wide = {}, order, children }: PieceProps) => (
  <svg
    className={`sc-piece sc-${name}`}
    viewBox={`0 0 ${size.join(" ")}`}
    style={{
      "--width": size[0],
      "--order": order,
      ...Object.fromEntries([...variables(at, "--"), ...variables(wide, "--wide-")]),
    }}
  >
    <g stroke={ink} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">
      <Shapes of={of} />
      {children}
    </g>
  </svg>
);
type PieceProps = Drawing & { at?: Place; wide?: Place; order?: number };

/** A drawing that repeats across its box, for things as wide as the screen. */
function Repeat({ name, size, of = [], top, children }: Drawing & { top?: string }) {
  const id = useId();
  return (
    <svg className={`sc-${name}`} style={{ top }}>
      <pattern id={id} width={size[0]} height={size[1]} patternUnits="userSpaceOnUse">
        <Shapes of={of} />
        {children}
      </pattern>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

/** The ground, drawn 1200 by 240 around its middle. */
const Ground = ({ name, of }: { name: string; of: Shape[] }) => (
  <svg className={`sc-${name}`} viewBox="0 0 1200 240" preserveAspectRatio="xMidYMin slice">
    <Shapes of={of} />
  </svg>
);

/** Colored bulbs in two groups, which take turns being dim. */
const Lights = ({ at, r }: { at: Point[]; r: number }) =>
  [0, 1].map((group) => (
    <g key={group} className={`sc-blink sc-turn-${group}`}>
      <Shapes
        of={at
          .map(([x, y], i): Shape => [dot(x, y, r), bulbs[i % 5], ink, r / 2.8])
          .filter((_, i) => i % 2 === group)}
      />
    </g>
  ));

const frond = "M0 0Q46 -48 116 22Q100 12 94 26Q86 8 76 20Q68 0 57 10Q47 -8 36 6Q20 -4 0 0Z";
/** All eight fronds, back to front. "of" draws one. */
const Fronds = ({ of }: { of: (i: number) => Shape[] }) =>
  [-66, 66, 44, -44, -28, 28, 10, -10].map((turn, i) => (
    <Move key={turn} x={130} y={120} turn={turn} flip={i % 2 > 0} of={of(i)} />
  ));
const greenFrond = (i: number): Shape[] => [
  [frond, i < 4 ? pine : green],
  ["M8 -4Q48 -26 92 4", "none", ink, 1.8],
];
/** A tall, thin palm that's far away, from its foot up to its crown at (x, y). */
const FarPalm = ({ x, y, foot, size, of, color }: FarPalmProps) => (
  <>
    <Shapes of={stick(`M${x} ${y}Q${x + 5} ${(y + foot) / 2} ${x + 3} ${foot}`, color, 4)} />
    <g
      transform={`translate(${x} ${y}) scale(${size}) translate(-130 -120)`}
      strokeWidth={2 / size}
    >
      <Fronds of={of} />
    </g>
  </>
);
type FarPalmProps = {
  x: number;
  y: number;
  foot: number;
  size: number;
  of: (i: number) => Shape[];
  color: string;
};
/** Places for the lights wound around a far palm's trunk. */
const wound = (x: number, y: number, foot: number, count: number) =>
  times(count, (i): Point => {
    return [x + 2.5 + (i % 2 ? 2 : -2), y + ((i + 1) * (foot - y)) / (count + 1)];
  });

// Christmas

const wallpaper: Shape[] = [
  [box(0, 0, 36, 72), "#5527be"],
  [star(18, 18, 9, 4, 0.35) + star(54, 54, 9, 4, 0.35), "#6a3cd2"],
  [dot(18, 54, 2.5) + dot(54, 18, 2.5), "#6a3cd2"],
];
const panels: Shape[] = [
  [box(0, 0, 96, 90), mint],
  [box(14, 24, 68, 46), "#1bb3a1", "#0c7f7c", 2.6],
  [box(-4, 1.3, 104, 11), "#2cc4b2", ink, 2.6],
  [box(-4, 79, 104, 14), "#0c7f7c", ink, 2.6],
];
const floor: Shape[] = [
  [box(0, 0, 1200, 240), "#a8431c"],
  [row(27, (i) => `M${28 + i * 44} 0L${i * 118 - 934} 240`), "none", "#8c3212", 2.4],
  ["M0 1.3H1200", "none", ink, 2.6],
  [oval(600, 120, 232, 50), "#7d1640"],
  [oval(600, 120, 214, 43), "#b5173f"],
  [oval(600, 120, 172, 31), "none", "#d9702b", 3],
  [oval(600, 120, 116, 18), "#7d1640"],
];
const track: Shape[] = [
  [box(6, 3, 8, 9), "#5e1f10"],
  [box(-2, 1, 24, 4), "#b9a8e6", ink, 1.6],
];

// Across the street: a Spanish house, a Victorian, and a bungalow
const roofTile = "#e8622c";
const spanish: Shape[] = [
  [box(120, 214, 53, 50) + box(94, 192, 27, 72), cream],
  ["M114 216L122 196H171L177 216Z", roofTile],
  ["M88 194L107 172L127 194Z", roofTile],
  [row(5, (i) => `M${128 + i * 10} 199l${i - 2} 14`), "none", "#a83a14"],
  ["M107 176V191M101 183L98 191M113 183L117 191", "none", "#a83a14"],
  ["M126 264V246A10 10 0 0 1 146 246V264Z", bark],
  ["M153 256V244A6 6 0 0 1 165 244V256ZM102 215V206A5 5 0 0 1 112 206V215Z", lit],
];
const victorian: Shape[] = [
  [box(190, 194, 28, 70), "#ff7ab5"],
  ["M190 196L204 172L218 196Z", "#ff7ab5"],
  ["M185 198L204 167L223 198L218 201L204 177L190 201Z", violet],
  [box(217, 192, 18, 72), "#ffb8d6"],
  ["M213 194L226 164L239 194Z", violet],
  [dot(204, 190, 3.6) + box(199, 203, 10, 15) + box(222, 200, 8, 16) + box(222, 239, 8, 13), lit],
  ["M198 264V244H210V264Z", mint],
];
const bungalow: Shape[] = [
  [box(247, 214, 50, 50), "#3fb58a"],
  ["M240 220L271 196L302 220Z", "#3fb58a"],
  ["M236 221L271 194L303 218V226L271 203L239 227Z", "#a5482a"],
  [box(262, 211, 18, 8) + box(278, 240, 13, 13), lit],
  [box(258, 240, 14, 24), "#a5482a"],
  ["M247 264L249 236H254L256 264ZM291 264L293 236H298L300 264Z", cream],
];
const glass = "M56 160A124 124 0 0 1 304 160V296H56Z";
const farStars = [
  star(218, 74, 7, 4, 0.3) + star(82, 118, 6, 4, 0.3) + dot(160, 62, 1.6) + dot(237, 122, 1.6),
  star(150, 50, 5, 4, 0.3) + star(200, 114, 6, 4, 0.3) + dot(112, 104, 1.6) + dot(192, 92, 1.6),
];
const outside: Shape[] = [
  ["M38 160A142 142 0 0 1 322 160V312H38Z", cream],
  [glass, "#2b178a"],
  ["M57 172Q110 140 160 158T303 146V240H57Z", "#41209f", "none"],
  [dot(146, 88, 17), yellow],
  ["M57 208Q90 184 130 197T200 193T258 195T303 188V262H57Z", "#24106b", ink, 2],
];
const bars = "M180 37V295M57 160H303M57 228H303M92 72L180 160L268 72";
const curtain: Shape[] = [
  ["M-22 14H52Q46 130 4 208Q18 220 8 228Q26 280 20 328H-24Q-28 220 -22 14Z", red],
  ["M-8 20Q-10 130 -14 204M16 20Q12 130 -6 204", "none", "#a3112e"],
  ["M-10 236Q-6 280 -10 324M4 240Q10 280 6 322", "none", "#a3112e"],
  ["M-26 206Q-8 218 10 206L12 222Q-8 234 -27 222Z", yellow],
];
/** A clear night in an old California neighborhood. */
const Window = () => (
  <Piece name="window" size={[360, 344]} of={outside}>
    {farStars.map((stars, i) => (
      <path key={i} className={`sc-glow sc-turn-${i}`} d={stars} fill={lit} stroke="none" />
    ))}
    <g strokeWidth="2">
      <FarPalm x={262} y={140} foot={230} size={0.21} of={greenFrond} color={trunk} />
      <Shapes of={[...spanish, ...victorian, ...bungalow]} />
      <path d="M56 262Q120 256 180 261T304 260V296H56Z" fill={green} />
      <path d="M56 283H304V296H56Z" fill="#5b45ad" />
      <FarPalm x={78} y={142} foot={272} size={0.21} of={greenFrond} color={trunk} />
    </g>
    <Lights
      at={[
        ...wound(78, 142, 272, 11),
        ...wound(262, 140, 200, 5),
        ...along(6, 114, 177, 217, 0),
        ...times(6, (i): Point => [271 + (i - 2.5) * 11.6, 201 + Math.abs(i - 2.5) * 7.6]),
      ]}
      r={2.4}
    />
    <g strokeLinecap="butt">
      <Shapes of={[...stick(bars, cream), [glass, "none"], [box(26, 310, 308, 16), cream]]} />
    </g>
    <Move x={30} of={curtain} />
    <Move x={330} flip of={curtain} />
    <Shapes of={[...stick("M6 13H354", orange, 6), [dot(8, 13, 8) + dot(352, 13, 8), orange]]} />
  </Piece>
);

const candle = (x: number, top: number, color: string): Shape[] => [
  [box(x - 5, top, 10, 142 - top), color],
  [`M${x - 11} 142h22l-4 8h-14Z`, orange],
  [`M${x} ${top - 22}q10 13 0 19q-10 -6 0 -19Z`, yellow],
];
const bricks =
  row(7, (i) => `M50 ${210 + i * 26}h200`) +
  row(20, (i) => `M${60 + (i % 5) * 40} ${184 + Math.floor(i / 5) * 52}v26m20 0v26`);
const fireplace: Shape[] = [
  ...candle(30, 100, pink),
  ...candle(56, 114, teal),
  ...candle(244, 114, yellow),
  ...candle(270, 100, pink),
  ["M116 150V130Q116 98 150 98T184 130V150Z", "#ff7a3a"],
  [dot(150, 127, 16), cream],
  ["M150 117V127L157 131", "none"],
  [box(20, 170, 260, 226), cream],
  [box(50, 184, 200, 212), "#d8432f"],
  [bricks, "none", "#a82c22", 2.4],
  [box(50, 184, 200, 212), "none"],
  ["M82 396V300Q82 258 150 258T218 300V396Z", "#2a0f3a"],
  ["M92 396Q92 316 150 316T208 396Z", "#6b1b52", "none"],
  ...stick("M102 382L196 390", bark, 12),
];
const flames = [
  "M104 390Q92 346 118 328Q116 348 130 348Q126 306 156 284Q154 312 172 324" +
    "Q176 332 174 346Q186 340 186 324Q208 356 196 390Z",
  "M122 390Q114 362 134 350Q138 364 146 358Q146 334 160 320Q162 346 176 356Q188 372 178 390Z",
];
const mantel: Shape[] = [
  ...stick("M196 378L104 392", trunk, 12),
  [box(0, 396, 300, 15), "#b9a8e6"],
  [`${box(4, 150, 292, 14)}M14 164H286L278 176H22Z`, cream],
  ...stick(row(3, (i) => string(8 + i * 95, 103 + i * 95, 160, 13)), green, 11),
];
const stocking = (color: string, toe: string): Shape[] => [
  ["M-10 8V36Q-28 40 -28 52Q-26 62 -10 62H6Q14 58 14 46V8Z", color],
  ["M-20 41Q-28 44 -28 52Q-26 62 -15 62Q-12 50 -20 41ZM14 40V46Q14 58 6 62Q0 50 14 40Z", toe],
  [box(-14, -2, 32, 14), white],
];
const Fireplace = () => (
  <Piece
    name="fireplace"
    size={[300, 412]}
    of={fireplace}
    at={{ left: -30, down: 14 }}
    wide={{ left: "6cqw" }}
  >
    <path className="sc-flame" d={flames[0]} fill="#ff6a2e" />
    <path className="sc-flame sc-turn-1" d={flames[1]} fill={yellow} stroke="none" />
    <Shapes of={mantel} />
    <Lights at={times(3, (i) => along(4, 8 + i * 95, 103 + i * 95, 160, 13)).flat()} r={4.5} />
    {[[pink, yellow], [blue, orange], [lime, red], [red, teal]].map(([color, toe], i) => (
      <Move key={color} x={62 + i * 60} y={176} turn={4} of={stocking(color, toe)} />
    ))}
  </Piece>
);

const chairBack = "M40 150V56Q40 8 105 8T170 56V150Z";
const chair: Shape[] = [
  ...stick("M38 198V214M172 198V214", bark, 8),
  [chairBack, pink],
  ["M136 13Q170 20 170 56V150H146V56Q146 26 136 13Z", plum, "none"],
  [chairBack, "none"],
  [row(5, (i) => dot(74 + i * 14, i % 2 ? 72 : 44, 4)), yellow],
  [box(44, 148, 122, 50), plum],
  ["M44 128Q105 114 166 128V156H44Z", "#ff7ab5"],
  ["M14 200V122Q14 98 34 98T54 122V200ZM156 200V122Q156 98 176 98T196 122V200Z", pink],
];

const pouf: Shape[] = [
  ...stick("M22 40V48M84 40V48", bark, 7),
  ["M8 14Q8 4 18 4H88Q98 4 98 14V34Q98 42 88 42H18Q8 42 8 34Z", pink],
  ["M8 20Q53 32 98 20", "none"],
];
const [coat, tan] = ["#4a281f", "#f2ab63"];
const ear = "M25 46Q4 18 9 -14Q42 -8 58 24Z";
const chihuahua: Shape[] = [
  // Sitting up, with a white chest and tan paws
  ["M46 74Q28 92 26 126H94Q92 92 74 74Z", coat],
  [oval(32, 114, 14, 13) + oval(88, 114, 14, 13), coat],
  ["M48 78Q46 104 60 112Q74 104 72 78Z", tan, "none"],
  ["M46 98Q43 112 45 124M60 112V124M74 98Q77 112 75 124", "none"],
  [oval(30, 125, 10, 5) + oval(90, 125, 10, 5) + oval(52, 125, 8, 5) + oval(68, 125, 8, 5), tan],
  // The scarf
  ["M66 84L84 106L72 113L58 90Z", red],
  ["M77 97L66 104", "none", white, 4],
  ["M40 72Q60 86 80 72L84 82Q60 98 36 82Z", red],
];
const chihuahuaHead: Shape[] = [
  ["M60 18Q96 18 96 46Q96 60 80 68Q72 78 60 78Q48 78 40 68Q24 60 24 46Q24 18 60 18Z", coat],
  ["M60 50Q76 52 76 64Q74 76 60 76Q46 76 44 64Q44 52 60 50Z", tan, "none"],
  [oval(46, 28, 6, 4) + oval(74, 28, 6, 4), tan, "none"],
  [dot(42, 46, 11.5) + dot(78, 46, 11.5), white],
  [dot(43, 47, 8.5) + dot(77, 47, 8.5), ink, "none"],
  [dot(39.5, 43, 3.4) + dot(73.5, 43, 3.4) + dot(46, 51, 1.6) + dot(80, 51, 1.6), white, "none"],
  ["M56 68Q60 80 64 68Z", pink],
  ["M50 65Q55 71 60 66Q65 71 70 65M60 60V66", "none"],
  ["M54 55Q60 52 66 55Q65 61 60 61Q55 61 54 55Z", ink],
];
/** In the armchair on a wide screen, and otherwise on a stool by the fire. */
const Dog = () => (
  <Piece
    name="dog"
    size={[120, 132]}
    at={{ left: 216, down: -32 }}
    wide={{ left: "calc(37cqw + 45 * var(--u))", down: -62 }}
  >
    <g className="sc-wag">
      <Shapes of={stick("M92 116Q114 112 110 92", coat, 6)} />
    </g>
    <Shapes of={chihuahua} />
    {[false, true].map((flip) => (
      <Move
        key={`${flip}`}
        x={flip ? 120 : 0}
        flip={flip}
        of={[[ear, coat], ["M30 38Q15 16 17 -4Q38 2 48 22Z", "#ff9f9a", "none"]]}
      />
    ))}
    <Shapes of={chihuahuaHead} />
  </Piece>
);

const tiers = [[240, 396, 140], [165, 318, 116], [95, 236, 90], [40, 154, 62]]; // prettier-ignore
const tree: Shape[] = [
  [box(134, 390, 32, 40), bark],
  ["M70 432Q84 402 150 402T230 432Q150 446 70 432Z", red],
  ...tiers.flatMap(([top, bottom, half]): Shape[] => {
    const curve = (side: number) => `Q${150 + side * half * 0.3} ${top + (bottom - top) * 0.65}`;
    const scallops = (count: number) => `q${-half / 5} 18 ${-half * 0.4} 0`.repeat(count);
    const right = `M150 ${top}${curve(1)} ${150 + half} ${bottom}`;
    const whole = `${right}${scallops(5)}${curve(-1)} 150 ${top}Z`;
    return [
      [whole, green],
      [`${right}${scallops(2)}${curve(1)} 150 ${top}Z`, pine, "none"],
      [whole, "none"],
      [string(150 - half * 0.47, 150 + half * 0.47, bottom - 52, 14), "none"],
    ];
  }),
  ...[
    [84, 382, blue], [150, 384, pink], [216, 382, orange], [96, 304, yellow], [150, 308, pink],
    [204, 304, teal], [114, 222, red], [184, 222, lime], [150, 142, pink],
  ].flatMap(([x, y, color]): Shape[] => [
    [dot(+x, +y, 11), `${color}`],
    [`M${+x - 10} ${+y - 2}q10 7 20 0`, "none", white],
  ]), // prettier-ignore
];
const treeLights = tiers.flatMap(([, bottom, half], i) =>
  along(7 - i, 150 - half * 0.47, 150 + half * 0.47, bottom - 50, 14),
);

const present = (x: number, y: number, width: number, color: string, ribbon: string): Shape[] => {
  const middle = x + width / 2;
  return [
    [box(x, y, width, 126 - y), color],
    [box(middle - 6, y, 12, 126 - y), ribbon],
    [box(x - 4, y, width + 8, 14), color],
    [box(middle - 6, y, 12, 14), ribbon],
    [`M${middle} ${y}q-26 -4 -20 -18q14 -6 20 18q6 -24 20 -18q6 14 -20 18Z`, ribbon],
  ];
};
const gifts = [...present(8, 54, 66, teal, pink), ...present(66, 88, 48, yellow, red)];
const toys: Shape[] = [
  ...present(196, 44, 58, violet, lime),
  // The bear
  [oval(156, 90, 26, 28) + dot(136, 32, 9) + dot(176, 32, 9), wood],
  [oval(156, 96, 15, 17), "#ffcf9e", "none"],
  [oval(156, 48, 25, 22), wood],
  [oval(156, 56, 11, 8) + dot(138, 116, 11) + dot(174, 116, 11), "#ffcf9e"],
  [dot(147, 45, 2.6) + dot(165, 45, 2.6) + oval(156, 53, 3.4, 2.4), ink, "none"],
  [oval(130, 86, 8, 14) + oval(182, 86, 8, 14), wood],
  ["M156 73L142 66V81ZM156 73L170 66V81Z", pink],
  // The drum
  ["M240 86h54v36q-27 10 -54 0Z", red],
  ["M240 88l9 36l9 -33l9 36l9 -36l9 33l9 -36", "none", yellow, 4],
  [oval(267, 86, 27, 8), white],
  ["M262 82L290 60M278 84L250 62", "none", ink, 3.4],
  // The blocks
  [box(302, 96, 28, 28), lime],
  [box(332, 96, 28, 28), pink],
  [box(317, 67, 28, 28), yellow],
  [star(331, 82, 9), red],
  [dot(316, 110, 7), blue],
  [star(346, 110, 9, 4), white],
];
const wheels = (r: number, ...places: number[]): Shape[] =>
  places.flatMap((x): Shape[] => [
    [dot(x, 58, r), yellow],
    [dot(x, 58, 2), ink],
  ]);
const train: Shape[] = [
  ["M4 50h200", "none", ink, 4],
  [dot(26, 24, 11), pink],
  [dot(42, 22, 9), lime],
  [box(74, 12, 19, 20), violet],
  [box(94, 6, 16, 26), yellow],
  ["M144 30l15 -20l15 20Z", green],
  [star(159, 8, 7), yellow],
  ...[teal, pink, orange].flatMap((color, i): Shape[] => [
    [`M${10 + i * 62} 32h50l-4 24h-42Z`, color],
    [box(8 + i * 62, 29, 54, 7), white],
  ]),
  [box(200, 14, 30, 42), blue],
  [box(207, 21, 16, 13), lit],
  [box(194, 6, 42, 9), red],
  ["M230 28h36q10 0 10 14t-10 14h-36Z", red],
  ["M250 28l-3 -20h16l-3 20Z", yellow],
  ["M274 46l12 16h-16Z", orange],
  [dot(240, 27, 6), orange],
  ...wheels(11, 215),
  ...wheels(9, 23, 47, 85, 109, 147, 171, 244, 264),
];

const House = () => (
  <>
    <Repeat name="wall" size={[72, 72]} of={wallpaper} />
    <Repeat name="string" size={[200, 52]} of={[[string(-1, 201, 2, 24), "none", ink, 2.6]]}>
      <Lights at={along(8, 0, 200, 9, 24)} r={6} />
    </Repeat>
    <Repeat name="panels" size={[96, 90]} of={panels} />
    <Ground name="floor" of={floor} />
    <Window />
    <Piece name="wide" size={[210, 220]} of={chair} at={{ left: "37cqw", down: 26 }} />
    <Fireplace />
    <Piece name="tree" size={[300, 440]} of={tree} at={{ right: -40, down: 20 }}>
      <Lights at={treeLights} r={5.5} />
      <path className="sc-twinkle" d={star(150, 32, 27)} fill={yellow} />
    </Piece>
    <Piece name="tall" size={[106, 52]} of={pouf} at={{ left: 223, down: 18 }} />
    <Dog />
    <Piece
      name="roomy"
      size={[370, 130]}
      of={gifts}
      at={{ right: -60, down: 34 }}
      wide={{ right: -10 }}
    />
    <Piece
      name="toys"
      size={[370, 130]}
      of={toys}
      at={{ right: -60, down: 34 }}
      wide={{ right: -10 }}
    />
    <Repeat name="track" size={[20, 12]} of={track} />
    <Piece
      name="train"
      size={[290, 70]}
      of={train}
      at={{ left: "4cqw", down: 57 }}
      wide={{ left: "30cqw" }}
    />
  </>
);

// 4th of July

type Kind = { spoke: (i: number) => string; tip: (i: number) => Point; width: number };
/** Fireworks have 12 spokes with a dot for each. */
const kinds: Record<"rays" | "willow" | "flower", Kind> = {
  rays: {
    spoke: (i) => `M${around(100, 100, 30, i / 12)}L${around(100, 100, i % 2 ? 60 : 78, i / 12)}`,
    tip: (i) => around(100, 100, i % 2 ? 74 : 92, i / 12),
    width: 5.5,
  },
  willow: {
    spoke: (i) => {
      const [bend, end] = [around(100, 88, 74, i / 12), around(100, 122, 74, i / 12)];
      return `M${around(100, 100, 28, i / 12)}Q${bend} ${end}`;
    },
    tip: (i) => around(100, 122, 74, i / 12),
    width: 5.5,
  },
  flower: {
    spoke: (i) => `M${around(100, 100, 42, i / 12)}L${around(100, 100, 74, i / 12)}`,
    tip: (i) => around(100, 100, 92, (i + 0.5) / 12),
    width: 12,
  },
};
const burst = (kind: keyof typeof kinds, color: string): Shape[] => {
  const { spoke, tip, width } = kinds[kind];
  const half = (draw: (i: number) => string, odd: number) => row(6, (i) => draw(i * 2 + odd));
  const spark = (i: number) => dot(...tip(i), 5.5);
  return [
    [row(12, spoke), "none", ink, width + 4.5],
    [half(spoke, 0), "none", color, width],
    [half(spoke, 1), "none", white, width],
    [half(spark, 0), white, ink, 2.2],
    [half(spark, 1), color, ink, 2.2],
    [star(100, 100, 19, 8, 0.55), yellow],
  ];
};
const fireworks: { name?: string; of: Shape[]; at: Place; wide?: Place }[] = [
  {
    of: burst("rays", bulbs[2]),
    at: { top: "max(21cqh, 33cqw)", left: "3cqw" },
    wide: { top: "4cqh", left: "57cqw", size: 1.2 },
  },
  {
    of: burst("willow", yellow),
    at: { top: "max(19cqh, 32cqw)", right: "4cqw" },
    wide: { top: "3cqh", right: "3cqw" },
  },
  {
    of: burst("flower", bulbs[0]),
    at: { top: "38cqh", left: "26cqw", size: 0.9 },
    wide: { top: "32cqh", left: "70cqw", size: 0.65 },
  },
  {
    of: burst("rays", red),
    at: { top: "41cqh", left: "-4cqw", size: 0.75 },
    wide: { top: "37cqh", left: "37cqw", size: 0.55 },
  },
  {
    name: "burst sc-wide",
    of: burst("flower", sky),
    at: { top: "36cqh", left: "17cqw", size: 0.7 },
  },
];

const bands = ["#9429a4", "#e0348e", "#ff6a4d", "#ff8f3a", "#ffb02e"];
const wave: Shape[] = [["M-10 11L0 4L10 11L20 4L30 11L40 4L50 11", "none", "#7ff0ea", 3.4]];
const halfSun = "M6 134A124 124 0 0 1 254 134Z";
const sun: Shape[] = [
  [halfSun, yellow, "none"],
  ["M20 82H240M14 99H246M8 116H252", "none", "#ff8f3a", 6],
  [halfSun, "none"],
  ["M66 148H196M92 162H150M168 162H184M80 176H124M142 176H176", "none", yellow, 5],
];
const pier: Shape[] = [
  [row(27, (i) => `M${10 + i * 60} 104V210`), "none", "#5b2a14", 8],
  [row(26, (i) => `M${10 + i * 60} 108l60 62m0 -62l-60 62`), "none", "#5b2a14", 3],
  [row(48, (i) => `M${20 + i * 30} 80V94`), "none", ink, 2.4],
  ...[red, white, blue].map((color, group): Shape => {
    return [row(48, (i) => `M${group * 10 - 9 + i * 30} 80h10l-5 9Z`), color, ink, 1.6];
  }),
  ["M-10 80H1430M1510 14V-20", "none", ink, 3],
  [box(-10, 94, 1604, 13), wood],
  [box(1420, 90, 178, 18), wood],
  [row(12, (i) => `M${20 + i * 120} 94V56`), "none", ink, 3.4],
  [row(12, (i) => dot(20 + i * 120, 50, 6)), lit],
  [box(1494, 12, 32, 20) + box(1440, 52, 140, 38), white],
  ["M1486 14L1510 0L1534 14ZM1424 54L1450 26H1570L1596 54Z", red],
  ["M1450 34H1570", "none", "#ff7a72", 3],
  [row(5, (i) => box(1448 + i * 22, 62, 14, 15)), lit],
  [box(1559, 63, 14, 27), teal],
];
const foam: Shape[] = [["M-5 16Q150 -4 330 12T700 10T1205 6V240H-5Z", white, ink, 2.6]];
const grain = (i: number) => dot(chance(i) * 1200, 56 + chance(i + 70) * 180, 1.8);
const beach: Shape[] = [
  ["M-5 30Q150 10 330 26T700 24T1205 20V240H-5Z", "#efb45c"],
  ["M-5 44Q150 24 330 40T700 40T1205 32V240H-5Z", "#ffdf8f"],
  ["M-5 130Q200 90 420 124T860 116T1205 104V240H-5Z", "#ffd67a"],
  [row(70, grain), "#efb45c"],
];
const tower: Shape[] = [
  ...stick("M46 124L30 214M150 124L166 214M36 180L156 130M160 180L40 130", cream),
  ...stick("M168 126L204 214", cream, 7),
  ["M98 22V-6", "none"],
  ["M99 -5l28 9l-28 9Z", yellow],
  [box(42, 52, 112, 66), sky],
  [box(132, 52, 22, 66), "#2f8fdc", "none"],
  [box(42, 52, 112, 66), "none"],
  [box(56, 66, 66, 30), "#2b178a"],
  [box(56, 66, 66, 8), white],
  ["M22 56L44 24H152L174 56Z", red],
  ["M45 32H151", "none", "#ff7a72", 3],
  [box(16, 116, 162, 12), cream],
  [dot(142, 86, 13), white],
  [dot(142, 86, 5), "#2f8fdc"],
  ["M18 116V88H40M18 102H40", "none"],
];

const palmTrunk = "M150 470Q164 300 122 122L138 118Q190 300 180 470Z";
const palm: Shape[] = [
  [palmTrunk, trunk],
  [row(9, (i) => `M${137 + i * (5 - i * 0.36)} ${166 + i * 32}q10 8 18 1`), "none", "#6b2f10"],
  ["M136 470L128 450L144 460L152 440L163 458L176 442L182 460L200 452L192 470Z", green],
];
const Palm = (place: { at: Place; name: string }) => (
  <Piece size={[260, 470]} of={palm} {...place}>
    <g className="sc-sway">
      <Fronds of={greenFrond} />
      <path d={dot(122, 128, 9) + dot(140, 130, 9)} fill={bark} />
    </g>
  </Piece>
);

const surfboard = (color: string): Shape[] => [
  ["M0 0Q26 60 16 170H-16Q-26 60 0 0Z", color],
  ["M-19 60Q0 76 21 60L21 82Q0 98 -20 82Z", yellow],
  ["M0 2V170", "none"],
];
const crown = "h9v7h8v-7h9v7h8v-7h9";
const castle: Shape[] = [
  ["M65 22V-4", "none"],
  ["M66 -3l22 7l-22 8Z", pink],
  [`M44 104V26${crown}V104Z`, "#ffc15a"],
  [`M8 104V50${crown}V104ZM80 104V50${crown}V104Z`, "#ffc15a"],
  ["M54 104V84Q65 68 76 84V104Z", trunk],
  [dot(65, 54, 5) + dot(30, 74, 4) + dot(102, 74, 4), trunk, "none"],
];
const towel = "M18 160L58 136H214L186 160Z";
const umbrella: Shape[] = [
  [towel, sky],
  ["M52 159L88 137M96 159L128 137M142 159L170 137", "none", white, 7],
  [towel, "none"],
  ...stick("M118 30L104 148", cream),
  ["M16 74Q34 6 122 8Q200 16 208 92Q190 80 172 90Q150 72 126 84Q98 68 72 78Q44 62 16 74Z", red],
  ["M72 78Q82 20 122 8Q134 40 126 84Q98 68 72 78Z", white],
  ["M172 90Q168 34 122 8Q200 16 208 92Q190 80 172 90Z", white],
  [dot(122, 7, 5), yellow],
];
const ball: Shape[] = [
  [dot(22, 22, 19), white],
  ["M22 22L8 9A19 19 0 0 1 32 6Z", pink],
  ["M22 22L41 21A19 19 0 0 1 30 39Z", blue],
  ["M22 22L14 39A19 19 0 0 1 3 24Z", yellow],
];

const Shore = () => (
  <>
    <div className="sc-sky">
      {bands.map((color, i) => (
        <Repeat
          key={color}
          name="band"
          size={[260, 1400]}
          of={[["M0 14Q65 -14 130 14T260 14V1400H0Z", color]]}
          top={`${14 + i * 17}%`}
        />
      ))}
    </div>
    {fireworks.map((firework, i) => (
      <Piece key={i} name="burst" size={[200, 200]} order={i} {...firework} />
    ))}
    <div className="sc-sea">
      {["back", "middle", "front"].map((name) => (
        <Repeat key={name} name={`wave sc-${name}`} size={[40, 14]} of={wave} />
      ))}
    </div>
    <Piece
      name="sun"
      size={[260, 132]}
      of={sun}
      at={{ right: "45cqw", down: -100 }}
      wide={{ right: "38cqw" }}
    />
    <Piece
      name="pier"
      size={[1600, 210]}
      of={pier}
      at={{ right: "22cqw", down: 12 }}
      wide={{ right: "25cqw" }}
    >
      <path className="sc-flag" d="M1511 -19l26 8l-26 8Z" fill={blue} />
    </Piece>
    <Ground name="foam" of={foam} />
    <Ground name="beach" of={beach} />
    <Piece name="wide" size={[210, 220]} of={tower} at={{ left: "6cqw", down: 50 }} />
    <Palm name="palm" at={{ right: -60, down: 70 }} />
    <Palm name="palm sc-wide" at={{ right: 115, down: 90, size: 0.7 }} />
    <Piece name="boards" size={[110, 190]} at={{ left: "2cqw", down: 60 }} wide={{ left: "3cqw" }}>
      <Move x={34} y={6} turn={-6} of={surfboard(pink)} />
      <Move x={76} y={28} turn={8} of={surfboard(teal)} />
    </Piece>
    <Piece name="wide" size={[130, 110]} of={castle} at={{ left: "32cqw", down: 80 }} />
    <Piece
      name="umbrella"
      size={[220, 170]}
      of={umbrella}
      at={{ left: "30cqw", down: 90 }}
      wide={{ left: "48cqw" }}
    />
    <Piece name="ball" size={[44, 44]} of={ball} at={{ right: "21cqw", down: 100 }} />
  </>
);

/**
 * Fills its parent. The parent has to be positioned, and so does whatever goes on top. What's in
 * front changes often, so this is only drawn again when the theme does.
 */
export const Backdrop = memo(({ theme }: Props) => (
  <div className="sc-backdrop" aria-hidden="true">
    {theme === "christmas" ? <House /> : <Shore />}
  </div>
));

// The strip behind the table's top bar, 1920 by 64. White text goes across the middle of it, so
// whatever is brighter than a deep color is tiny, or below the words.

const roll = (y: number, width: number, rise: number) =>
  `M0 ${y}q${width / 2} ${-rise} ${width} 0${`t${width} 0`.repeat(1920 / width)}V70H0Z`;

const street: Shape[] = [
  [roll(26, 240, 22), "#3a1da0"],
  [row(70, (i) => dot(chance(i) * 1920, 1 + chance(i + 7) * 14, 1)), "#b9a8e6"],
  [row(16, (i) => star(60 + i * 120, 6 + chance(i) * 12, 4, 4, 0.3)), "#b9a8e6"],
  [roll(46, 320, 26), "#24106b"],
  ...times(16, (i): Shape[] => {
    const [x, half, top] = [i * 120 + 34, 24 + chance(i + 5) * 6, 38 + chance(i + 9) * 5];
    const [wall, roof] = [i % 2 ? "#5230b8" : "#4826ae", ["#8c2f3c", "#7a2199", "#1d5a7a"][i % 3]];
    // Tile roofs with a chimney, low gables, and steep ones with a turret, in turn
    const tops = [
      `M${x - 5} ${top}l8 -10h${half * 2 - 6}l8 10Z${box(x + 10, top - 16, 7, 8)}`,
      `M${x - 7} ${top}l${half + 7} -12l${half + 7} 12Z`,
      `M${x - 3} ${top}l${half - 4} -20l${half - 4} 20ZM${x + half * 2 - 18} ${top}l10 -24l10 24Z`,
    ];
    return [
      [box(x, top - 1, half * 2, 30), wall],
      [tops[i % 3], roof],
      [box(x + 8, top + 6, 6, 8) + box(x + half * 2 - 15, top + 6, 6, 8), "#a8581e"],
      [`M${x + half - 4} 64V${top + 10}a4 4 0 0 1 8 0V64Z`, shade],
    ];
  }).flat(),
];
const streetPalms = times(16, (i): Point => [i * 120 + 6 + chance(i + 2) * 8, 17 + chance(i) * 8]);

const spray = (x: number, y: number, r: number) =>
  row(12, (i) => `M${around(x, y, r / 3, i / 12)}L${around(x, y, i % 2 ? r * 0.75 : r, i / 12)}`);
const pavilion = "M1002 45V33H996L1006 24H1030V18L1035 14L1040 18V24H1062L1072 33H1066V45Z";
const dusk: Shape[] = [
  [roll(18, 120, 8), "#7a2199"],
  [roll(36, 120, 8), "#a8236f"],
  [spray(130, 18, 15) + spray(700, 16, 13) + spray(1240, 17, 15), "none", "#c65bd8", 1.8],
  [spray(420, 20, 12) + spray(912, 15, 12) + spray(1560, 16, 13), "none", "#35a9b8", 1.8],
  ["M944 50A32 32 0 0 1 1008 50Z", "#cf3a3a"],
  [box(0, 49, 1920, 16), "#0b6a80"],
  [row(64, (i) => `M${i * 30 + 6} 55l5 -3l5 3l5 -3l5 3`), "none", "#2f97a8", 1.6],
  [row(27, (i) => `M${i * 40} 48V64`), "none", shade, 3.4],
  [row(12, (i) => `M${i * 80 + 10} 48V34m-2 0h4`), "none", shade, 1.8],
  [box(0, 45, 1078, 4) + pavilion, shade],
  [row(5, (i) => box(1009 + i * 11, 36, 5, 5)), "#a8581e"],
];

/** Fills the top bar, on the same terms as Backdrop. */
export const TopScene = memo(({ theme }: Props) => (
  <div className={`sc-top sc-${theme}`} aria-hidden="true">
    <svg viewBox="0 0 1920 64">
      {theme === "christmas" ? (
        <>
          <Shapes of={street} />
          {streetPalms.map(([x, y]) => (
            <FarPalm
              key={x}
              x={x}
              y={y}
              foot={64}
              size={0.17}
              of={() => [[frond, "#0c6b45"]]}
              color="#6b2f4a"
            />
          ))}
          <Lights at={streetPalms.flatMap(([x, y]) => wound(x, y, 60, 6))} r={1.5} />
        </>
      ) : (
        <>
          <Shapes of={dusk} />
          {[210, 545, 1088, 1380, 1750].map((x, i) => (
            <g key={x} transform={`translate(${x} ${i % 2 ? -2 : 6}) scale(0.32)`}>
              <path d={palmTrunk} fill={shade} />
              <Fronds of={() => [[frond, shade]]} />
            </g>
          ))}
        </>
      )}
      <path
        d={roll(60, 160, 6)}
        fill={theme === "christmas" ? green : "#ffdf8f"}
        stroke={ink}
        strokeWidth="2"
      />
    </svg>
  </div>
));

const bunting: Shape[] = [
  ["M0 .8h22l-11 12Z", red, ink, 1.6],
  ["M22 .8h22l-11 12Z", white, ink, 1.6],
  ["M44 .8h22l-11 12Z", "#2b6bff", ink, 1.6],
  [star(55, 5, 3.4), white],
];
/** A string of bulbs, or bunting, to hang along an edge of any width. It's 14px tall. */
export const Trim = ({ theme }: Props) =>
  theme === "july" ? (
    <Repeat name="trim" size={[66, 14]} of={bunting} />
  ) : (
    <Repeat name="trim" size={[200, 14]} of={[[string(-2, 202, 1, 3), "none", ink, 2]]}>
      {[0, 1].map((group) => (
        <g key={group} className={`sc-blink sc-turn-${group}`}>
          {times(5, (i) => (
            <path
              key={i}
              d={`M${i * 40 + group * 20 + 7} 3h6q4 6 -3 10q-7 -4 -3 -10Z`}
              fill={bulbs[(i * 2 + group) % 5]}
              stroke={ink}
              strokeWidth="1.4"
            />
          ))}
        </g>
      ))}
    </Repeat>
  );

const squiggle = "M-18 0q9 -18 18 0t18 0";
/** Each one is about 40 across, around (0, 0). */
const confetti: Shape[][] = [
  [[squiggle, "none", pink, 7]],
  [["M-10 -9l22 8l-18 17Z", yellow]],
  // An ornament
  [
    [box(-5, -21, 10, 8), orange, ink, 2.4],
    [dot(0, 2, 15), red, ink, 2.4],
    ["M-13 -1q13 9 26 0", "none", white, 4],
  ],
  [["M-18 -6l9 13l9 -13l9 13l9 -13", "none", teal, 7]],
  [[star(0, 0, 16), lime]],
  // A candy cane
  [
    ...stick("M-7 20V-8Q-7 -19 2 -19T11 -8", white, 8),
    ["M-10 14l6 -5M-10 3l6 -5M-10 -8l7 -4M-1 -22l2 7M7 -9l7 -4", "none", red, 4.4],
  ],
  [[dot(0, 0, 8), "none", orange, 6]],
  [[star(0, 0, 18), yellow, ink, 2.4]],
  [[squiggle, "none", sky, 7]],
  [["M-10 -8l22 -6l-6 22Z", red]],
];
const Party = () =>
  times(40, (i) => (
    <svg
      key={i}
      className="sc-confetti"
      viewBox="0 0 110 110"
      strokeLinejoin="round"
      strokeLinecap="round"
      style={
        {
          top: `${((i * 0.618) % 1) * 100 - 5}%`,
          left: `${((i + chance(i)) * 100) / 40 - 5}%`,
          width: `${7 + chance(i + 40) * 6}vmax`,
          "--order": chance(i + 80) * 10,
        } as CSSProperties
      }
    >
      {times(4, (j) => (
        <Move
          key={j}
          x={28 + (j % 2) * 54}
          y={j < 2 ? 28 : 82}
          of={confetti[(Math.floor(chance(i + 20) * 10) + j * 3) % 10]}
        />
      ))}
    </svg>
  ));

const finale: [x: number, y: number, of: Shape[]][] = [
  [18, 17, burst("rays", bulbs[2])],
  [84, 22, burst("flower", bulbs[0])],
  [12, 60, burst("flower", sky)],
  [88, 64, burst("rays", red)],
  [50, 88, burst("willow", yellow)],
  [56, 15, burst("willow", yellow)],
  [22, 35, burst("rays", lime)],
  [78, 40, burst("flower", violet)],
  [32, 70, burst("flower", red)],
  [62, 62, burst("rays", bulbs[2])],
];
const embers = row(20, (i) => dot(...around(120, 120, i % 2 ? 116 : 106, i / 20), i % 2 ? 3 : 4.5));
const Finale = () =>
  finale.map(([x, y, of], i) => (
    <div
      key={i}
      className="sc-firework"
      style={{ left: `${x}%`, top: `${y}%`, "--order": i } as CSSProperties}
    >
      <Piece name="rocket" size={[12, 90]} of={stick("M6 6V84", yellow, 4)} />
      <Piece name="embers" size={[240, 240]} of={[[embers, i % 2 ? white : yellow, ink, 2]]} />
      <Piece name="burst" size={[200, 200]} of={of} />
    </div>
  ));

/** Goes over the whole screen for the winner of the game. It's over in about 6 seconds. */
export const Celebration = ({ theme }: Props) => (
  <div className="sc-celebration" aria-hidden="true">
    {theme === "christmas" ? <Party /> : <Finale />}
  </div>
);
