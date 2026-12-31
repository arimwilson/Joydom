// What every sound effect is made of. Most are bits of tunes in C, which fit over the music.

import { type Tone, hz } from "./synth";

type Voice = Omit<Tone, "pitch" | "at">;

const notes = (names: string) => names.split(" ").map(hz);

/** One voice playing each pitch in turn, every so many seconds or at the times given. */
const run = (pitches: Tone["pitch"][], voice: Voice, every: number | number[], from = 0): Tone[] =>
  pitches.map((pitch, i) => ({
    ...voice,
    pitch,
    at: from + (typeof every === "number" ? i * every : every[i]),
  }));

/** Notes played together. */
const chord = (names: string, voice: Voice, at = 0): Tone[] => run(notes(names), voice, 0, at);

/** Two dominoes knocking together: a click, a ring, and a little weight. */
const clack = (at = 0, size = 1): Tone[] => [
  { wave: "noise", pitch: 2800 / size, focus: 1, volume: 0.9, attack: 0.001, length: 0.03, at },
  { wave: "triangle", pitch: [1300 / size, 1000 / size], volume: 0.5, attack: 0.001, length: 0.08, at },
  { wave: "sine", pitch: [420 / size, 220 / size], volume: 0.6, attack: 0.001, length: 0.11, at },
];

/** A tick, for when many of them come at once. */
const tick = (at: number, pitch: number, volume: number): Tone => ({
  wave: "triangle",
  pitch: [pitch, pitch * 0.7],
  volume,
  attack: 0.001,
  length: 0.05,
  at,
});

/** A knuckle on a wooden table. */
const knock = (at: number, pitch: number): Tone[] => [
  { wave: "sine", pitch: [pitch, pitch * 0.7], volume: 0.6, attack: 0.002, length: 0.2, at },
  { wave: "triangle", pitch: [pitch * 2.7, pitch * 2], volume: 0.7, attack: 0.002, length: 0.13, at },
];

/** A small coin landing. */
const clink = (at: number, volume: number, length: number): Tone[] => [
  { wave: "sine", pitch: 1865, volume, attack: 0.001, length, at },
  { wave: "sine", pitch: 2960, volume: volume * 0.6, attack: 0.001, length: length * 0.7, at },
];

/** Each note after the one before, left to ring. */
const bell = (names: string, every: number, length: number, from = 0): Tone[] => [
  ...run(notes(names), { wave: "triangle", volume: 0.5, length }, every, from),
  ...run(
    notes(names).map((pitch) => pitch * 3),
    { wave: "sine", volume: 0.12, length: length / 3 },
    every,
    from,
  ),
];

const brass = (length: number): Voice => ({
  wave: "sawtooth",
  soften: [700, 2400, 1500, 900],
  volume: 0.35,
  attack: 0.02,
  hold: length * 0.55,
  length,
});

/** Like an old game console. */
const beep = (length: number): Voice => ({
  wave: "square",
  soften: 2400,
  volume: 0.25,
  hold: length * 0.5,
  length,
});

const whistle = (length: number): Voice => ({
  wave: "triangle",
  volume: 0.5,
  attack: 0.02,
  hold: length * 0.6,
  length,
});

/** Tiles sliding over a table. */
const swish = (pitch: number[], length: number, volume = 0.5): Tone => ({
  wave: "noise",
  pitch,
  focus: 1.2,
  volume,
  attack: length * 0.3,
  length,
});

/**
 * How loud each effect is, and what it plays. The volumes make them all sound about as loud as
 * each other, except that your turn stands out and a button doesn't.
 */
export const effects = {
  // Your own tiles and turn.
  pickUp: {
    volume: 1.21,
    tones: [tick(0, 1500, 0.3), { wave: "triangle", pitch: [500, 900], volume: 0.5, length: 0.11 }],
  },
  placeTile: { volume: 0.72, tones: [...clack(), ...clack(0.045, 0.8).slice(0, 2)] },
  placeDouble: {
    volume: 0.38,
    tones: [...clack(0, 1.15), ...clack(0.12, 0.95), ...bell("G5 C6", 0, 0.45, 0.13)],
  },
  // "Nuh-uh."
  wontFit: { volume: 0.62, tones: run([[233, 220], [185, 165]], { ...beep(0.13), soften: 1700 }, 0.14) },
  draw: { volume: 0.79, tones: [swish([700, 2600], 0.24), ...clack(0.2, 0.75)] },
  // In dominoes, you pass by knocking on the table.
  pass: { volume: 1.13, tones: [...knock(0, 300), ...knock(0.17, 270)] },
  // A tile sliding back the way it came, like a tape rewinding.
  takeBack: {
    volume: 0.28,
    tones: [
      ...clack(0, 0.8).slice(0, 2),
      { ...whistle(0.26), pitch: [950, 420, 700, 300], at: 0.03 },
      swish([2600, 700], 0.24, 0.3),
    ],
  },
  pennyOn: {
    volume: 0.34,
    tones: [
      ...clink(0, 0.5, 0.3),
      ...clink(0.13, 0.35, 0.2),
      ...clink(0.21, 0.25, 0.14),
      ...clink(0.26, 0.15, 0.1),
    ],
  },
  // Flicked off the line and into the air.
  pennyOff: {
    volume: 0.19,
    tones: [
      ...clink(0, 0.4, 0.12),
      { ...whistle(0.24), wave: "sine", pitch: [900, 1300, 2100], at: 0.03 },
    ],
  },
  yourTurn: { volume: 0.39, tones: [...bell("G5 C6", 0.16, 0.5), ...bell("E6 G5", 0, 1, 0.32)] },

  // What people say, or get told.
  // "Ooh, really?"
  couldPlayOwn: { volume: 0.32, tones: [{ ...whistle(0.42), pitch: [420, 400, 380, 480, 640, 660] }] },
  // Tiptoeing off.
  walking: {
    volume: 0.75,
    tones: [
      ...run(notes("C5 G4 D5 G4 E5"), { wave: "triangle", volume: 0.6, length: 0.16 }, 0.12),
      ...[0, 0.12, 0.24, 0.36, 0.48].map((at, i) => tick(at, i % 2 ? 900 : 1200, 0.25)),
    ],
  },
  // A siren, and the net comes down.
  caught: {
    volume: 0.24,
    tones: [
      { ...beep(0.4), pitch: [620, 880, 620, 880, 620] },
      ...chord("C3 G3 C4", brass(0.4), 0.38),
      ...knock(0.38, 220),
    ],
  },
  // "Wah-wah."
  wrongCall: { volume: 0.52, tones: run([[311, 294, 294], [277, 262, 233]], brass(0.28), 0.24) },
  // A pile of tiles tumbling away, and a sparkle.
  sheddingBig: {
    volume: 0.32,
    tones: [
      ...[0, 0.1, 0.18, 0.25, 0.31, 0.36].flatMap((at, i) => clack(at, 1.1 - i * 0.07)),
      ...bell("C5 E5 G5 C6 E6 G6", 0.06, 0.5, 0.42),
      ...chord("C5 E5 G5", { ...whistle(0.6), volume: 0.25 }, 0.78),
    ],
  },

  // The round and the game.
  // Tiles shuffled face down, then tapped into place.
  roundStart: {
    volume: 0.76,
    tones: [
      swish([900, 1800, 1000, 2000, 1100], 1.1, 0.35),
      ...Array.from({ length: 18 }, (_, i) =>
        tick(0.05 + i * 0.055 + ((i * 7) % 5) * 0.006, 900 + ((i * 5) % 7) * 130, 0.35),
      ),
      ...clack(1.2),
    ],
  },
  roundWon: {
    volume: 0.23,
    tones: [
      ...run(notes("C5 E5 G5"), beep(0.12), 0.1),
      ...chord("C5 E5 G5 C6", { ...beep(1), volume: 0.16 }, 0.3),
      ...bell("G6 C6", 0.12, 0.6, 0.34),
    ],
  },
  roundOver: { volume: 0.36, tones: [...bell("G5 E5", 0.2, 0.5), ...bell("C5 G4", 0, 0.9, 0.4)] },
  // Doors shutting, one after another.
  roundBlocked: {
    volume: 0.51,
    tones: [
      ...run(notes("G3 F#3 F3"), { ...brass(0.24), soften: 1800 }, 0.2),
      ...knock(0, 200),
      ...knock(0.2, 190),
      ...knock(0.4, 180),
      ...clack(0.4, 1.8),
    ],
  },
  gameWon: {
    volume: 0.28,
    tones: [
      ...run(notes("G4 G4 G4"), brass(0.13), 0.13),
      ...chord("E4 G4 C5", brass(0.42), 0.39),
      ...chord("F4 A4 D5", brass(0.2), 0.8),
      ...chord("G4 B4 D5", brass(0.2), 0.98),
      ...chord("C4 G4 C5 E5", { ...brass(1.7), volume: 0.3 }, 1.2),
      ...knock(0.39, 130),
      ...knock(1.2, 130),
      ...bell("C6 E6 G6 C6 E6 G6 C7", 0.09, 0.5, 1.3),
    ],
  },
  // "The end": a slow bow.
  gameOver: {
    volume: 0.25,
    tones: [
      ...bell("A5 G5 E5", 0.26, 0.7),
      ...chord("F4 A4 C5", { ...whistle(0.8), volume: 0.18 }),
      ...chord("C4 E4 G4 C5", { ...whistle(1.4), volume: 0.18, attack: 0.05 }, 0.78),
      ...bell("C5", 0, 1.3, 0.78),
    ],
  },

  // People and seats.
  // A cushion, then "hel-lo!"
  sitDown: {
    volume: 0.27,
    tones: [
      { wave: "sine", pitch: [260, 110], volume: 0.7, length: 0.14 },
      ...run([[587, 659], [880, 988, 880]], whistle(0.16), 0.15, 0.1),
    ],
  },
  dropOut: {
    volume: 0.3,
    tones: [{ ...whistle(0.45), hold: 0.1, pitch: [784, 700, 523, 330, 220] }, tick(0, 900, 0.3)],
  },
  // The same way back up, and home.
  comeBack: {
    volume: 0.33,
    tones: [
      { ...whistle(0.3), pitch: [220, 330, 523, 784] },
      ...bell("C6", 0, 0.35, 0.26),
    ],
  },
  // "Bee-boop-beep-boop."
  computerPlays: { volume: 0.42, tones: run(notes("A5 E5 B5 D5 A5"), beep(0.06), 0.07) },
  button: { volume: 0.74, tones: [{ wave: "triangle", pitch: [760, 520], volume: 0.5, length: 0.06 }] },

  // Reactions.
  // "Whee!"
  joy: {
    volume: 0.27,
    tones: [{ ...whistle(0.24), pitch: [500, 800, 1300] }, ...run(notes("G5 C6"), beep(0.09), 0.09, 0.24)],
  },
  // A sniffle and a sob.
  sadness: {
    volume: 0.28,
    tones: [{ ...whistle(0.6), pitch: [494, 520, 466, 490, 415, 440, 370, 392, 330] }],
  },
  // "Ha ha ha ha ha!"
  laughter: {
    volume: 0.54,
    tones: run(
      [[520, 700, 560], [540, 740, 580], [500, 680, 540], [460, 620, 500], [420, 560, 440]],
      { wave: "sawtooth", soften: [900, 2200, 900], volume: 0.4, attack: 0.012, hold: 0.03, length: 0.085 },
      0.095,
    ),
  },
  // A gasp, then "eek!"
  shock: {
    volume: 0.32,
    tones: [
      swish([700, 1800], 0.16, 0.5),
      { ...beep(0.28), pitch: [500, 1250, 1180, 1250, 1180], at: 0.13 },
    ],
  },
  // "Heh heh heh."
  sneaky: {
    volume: 0.5,
    tones: run(
      notes("A3 C4 B3 F4"),
      { wave: "sawtooth", soften: [2200, 800], volume: 0.5, hold: 0.04, length: 0.14 },
      [0, 0.11, 0.22, 0.36],
    ),
  },
  // "Aww."
  sympathy: {
    volume: 0.18,
    tones: [
      { ...whistle(0.5), attack: 0.08, pitch: [659, 680, 587, 523] },
      { ...whistle(0.5), attack: 0.08, pitch: [523, 540, 466, 440] },
    ],
  },
  applause: {
    volume: 1.36,
    tones: Array.from({ length: 16 }, (_, i) => ({
      wave: "noise",
      pitch: 1100 + ((i * 5) % 7) * 170,
      focus: 1.5,
      volume: 0.7,
      attack: 0.002,
      length: 0.06,
      at: i * 0.045 + ((i * 7) % 5) * 0.007,
    })),
  },
  // Tick-tock, tick-tock, ding!
  hurry: {
    volume: 0.58,
    tones: [
      ...[0, 0.08, 0.16, 0.24].map((at, i) => tick(at, i % 2 ? 1000 : 1500, 0.7)),
      ...run([2093, 2093], { wave: "triangle", volume: 0.35, length: 0.18 }, 0.07, 0.32),
    ],
  },
} satisfies Record<string, { volume: number; tones: Tone[] }>;

export type Effect = keyof typeof effects;
