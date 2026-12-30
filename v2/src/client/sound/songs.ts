// The music as notes. How it sounds is in music.ts.
//
// Notes are written like "G5:1.5", which is a name and a length in beats. A length of 1 is left
// out. "-" is a rest, "+" joins notes played together, and "|" ends a bar.
//
// A number is a note of whatever chord is playing: 1 and 2 are its bass, and 3 to 5 go up from
// around middle C. If the chord changes while one is held, the note changes with it.

import type { Theme } from "../../server/messages";

export type Instrument =
  | "musicBox"
  | "recorder"
  | "strings"
  | "harp"
  | "sleighBells"
  | "guitar"
  | "steelDrum"
  | "bass"
  | "shaker"
  | "waves";

export interface Part {
  by: Instrument;
  /** Starts over until the section ends, so a pattern only has to be written once. */
  notes: string;
  /** Compared to how loud the instrument usually is. */
  volume?: number;
  octavesUp?: number;
}

export interface Section {
  title: string;
  /** Beats a minute. */
  tempo: number;
  /** Beats in a bar. */
  beats: number;
  /** What the numbers in the parts mean, and how long the section is. */
  chords: string;
  /** The first one has the tune. */
  parts: Part[];
}

export const chordNotes: Record<string, string> = {
  C: "C3 G2 C4 E4 G4",
  Cmaj7: "C3 G2 B3 E4 G4",
  C7: "C3 G2 Bb3 E4 G4",
  Dm: "D3 A2 D4 F4 A4",
  D7: "D3 A2 C4 F#4 A4",
  Em: "E3 B2 B3 E4 G4",
  Em7: "E3 B2 D4 E4 G4",
  F: "F3 C3 C4 F4 A4",
  G: "G2 D3 B3 D4 G4",
  G7: "G2 D3 B3 F4 G4",
  Gm: "G2 D3 Bb3 D4 G4",
  Am: "A2 E3 C4 E4 A4",
  Am7: "A2 E3 C4 E4 G4",
  Bb: "Bb2 F3 Bb3 D4 F4",
  Bm7: "B2 F#3 A3 D4 F#4",
};

// Each carol starts with two bars of the chords, to leave some room between them.

const deckTheHalls = `
  -:4 | -:4 |
  G5:1.5 F5:.5 E5 D5 | C5 D5 E5 C5 | D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 | C5 B4 C5:2 |
  G5:1.5 F5:.5 E5 D5 | C5 D5 E5 C5 | D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 | C5 B4 C5:2 |
  D5:1.5 E5:.5 F5 D5 | E5:1.5 F5:.5 G5 D5 | E5:.5 F#5:.5 G5 A5:.5 B5:.5 C6 | B5 A5 G5:2 |
  G5:1.5 F5:.5 E5 D5 | C5 D5 E5 C5 | A5:.5 A5:.5 A5:.5 A5:.5 G5:1.5 F5:.5 | E5 D5 C5:2`;

const deckTheHallsChords = `
  C:4 | G7:4 |
  C:4 | C:4 | G7:2 C:2 | G7:2 C:2 |
  C:4 | C:4 | G7:2 C:2 | G7:2 C:2 |
  G7:4 | C:2 G:2 | Em:2 Am:2 | G D7 G:2 |
  C:4 | C:4 | F:2 C:2 | C G7 C:2`;

const silentNight = `
  -:3 | -:3 |
  D5:1.5 E5:.5 D5 | B4:3 | D5:1.5 E5:.5 D5 | B4:3 |
  A5:2 A5 | F#5:3 | G5:2 G5 | D5:3 |
  E5:2 E5 | G5:1.5 F#5:.5 E5 | D5:1.5 E5:.5 D5 | B4:3 |
  E5:2 E5 | G5:1.5 F#5:.5 E5 | D5:1.5 E5:.5 D5 | B4:3 |
  A5:2 A5 | C6:1.5 A5:.5 F#5 | G5:3 | B5:3 |
  G5:1.5 D5:.5 B4 | D5:1.5 C5:.5 A4 | G4:3 | -:3`;

const silentNightChords = `
  G:3 | D7:3 |
  G:3 | G:3 | G:3 | G:3 |
  D7:3 | D7:3 | G:3 | G:3 |
  C:3 | C:3 | G:3 | G:3 |
  C:3 | C:3 | G:3 | G:3 |
  D7:3 | D7:3 | G:3 | Em:3 |
  G:3 | D7:3 | G:3 | G:3`;

const jingleBells = `
  -:4 | -:4 |
  G4 E5 D5 C5 | G4:3 G4:.5 G4:.5 | G4 E5 D5 C5 | A4:4 |
  A4 F5 E5 D5 | B4:4 | G5 G5 F5 D5 | E5:4 |
  G4 E5 D5 C5 | G4:4 | G4 E5 D5 C5 | A4:3 A4 |
  A4 F5 E5 D5 | G5 G5 G5 G5 | A5 G5 F5 D5 | C5:2 G5:2`;

const jingleBellsChords = `
  C:4 | G7:4 |
  C:4 | C:4 | C:4 | F:4 |
  Dm:4 | G7:4 | G7:4 | C:4 |
  C:4 | C:4 | C:4 | F:4 |
  Dm:4 | C:4 | G7:4 | C:2 G7:2`;

const jingleBellsChorus = `
  E5 E5 E5:2 | E5 E5 E5:2 | E5 G5 C5:1.5 D5:.5 | E5:4 |
  F5 F5 F5:1.5 F5:.5 | F5 E5 E5 E5:.5 E5:.5 | E5 D5 D5 E5 | D5:2 G5:2 |
  E5 E5 E5:2 | E5 E5 E5:2 | E5 G5 C5:1.5 D5:.5 | E5:4 |
  F5 F5 F5:1.5 F5:.5 | F5 E5 E5 E5:.5 E5:.5 | G5 G5 F5 D5 | C5:4`;

const jingleBellsChorusChords = `
  C:4 | C:4 | C:4 | C:4 |
  F:4 | C:4 | D7:4 | G7:4 |
  C:4 | C:4 | C:4 | C:4 |
  F:4 | C:4 | G7:4 | C:4`;

const oChristmasTree = `
  -:3 | -:2.5 C5:.5 |
  F5:.75 F5:.25 F5 G5 | A5:.75 A5:.25 A5:1.5 A5:.5 | G5:.5 A5:.5 Bb5 E5 | G5 F5 -:.5 C5:.5 |
  F5:.75 F5:.25 F5 G5 | A5:.75 A5:.25 A5:1.5 A5:.5 | G5:.5 A5:.5 Bb5 E5 | G5 F5 -:.5 C6:.5 |
  C6:.5 A5:.5 D6:1.5 C6:.5 | C6:.5 Bb5:.5 Bb5:1.5 Bb5:.5 |
  Bb5:.5 G5:.5 C6:1.5 Bb5:.5 | Bb5:.5 A5:.5 A5 -:.5 C5:.5 |
  F5:.75 F5:.25 F5 G5 | A5:.75 A5:.25 A5:1.5 A5:.5 | G5:.5 A5:.5 Bb5 E5 | G5 F5:2`;

const oChristmasTreeChords = `
  F:3 | C7:3 |
  F:2 C7 | F:3 | Gm:2 C7 | C7 F:2 |
  F:2 C7 | F:3 | Gm:2 C7 | C7 F:2 |
  F Bb:2 | C7:3 |
  C7:3 | F:3 |
  F:2 C7 | F:3 | Gm:2 C7 | C7 F:2`;

const christmas: Section[] = [
  {
    title: "Deck the Halls",
    tempo: 104,
    beats: 4,
    chords: deckTheHallsChords,
    parts: [
      { by: "musicBox", notes: deckTheHalls },
      { by: "harp", notes: "1 4+5 2 4+5" },
      { by: "strings", notes: "3:8", volume: 1.3 },
    ],
  },
  {
    title: "Silent Night",
    tempo: 88,
    beats: 3,
    chords: silentNightChords,
    parts: [
      { by: "musicBox", notes: silentNight },
      { by: "harp", notes: "1:.5 3:.5 4:.5 5:.5 4:.5 3:.5" },
      { by: "strings", notes: "3+4:6" },
    ],
  },
  {
    title: "Jingle Bells",
    tempo: 152,
    beats: 4,
    chords: jingleBellsChords,
    parts: [
      { by: "recorder", notes: jingleBells },
      { by: "harp", notes: "1 4+5 2 4+5" },
      { by: "sleighBells", notes: "C8:2 C8:2" },
    ],
  },
  {
    title: "Jingle Bells, chorus",
    tempo: 152,
    beats: 4,
    chords: jingleBellsChorusChords,
    parts: [
      { by: "musicBox", notes: jingleBellsChorus },
      { by: "harp", notes: "1 4+5 2 4+5" },
      { by: "strings", notes: "4:8", volume: 1.2 },
      { by: "sleighBells", notes: "C8 C8 C8 C8" },
    ],
  },
  {
    title: "O Christmas Tree",
    tempo: 96,
    beats: 3,
    chords: oChristmasTreeChords,
    parts: [
      { by: "recorder", notes: oChristmasTree },
      { by: "harp", notes: "1 3+4 3+4" },
      { by: "strings", notes: "3+5:6" },
    ],
  },
  // The same carols again, played by different toys.
  {
    title: "Deck the Halls again",
    tempo: 100,
    beats: 4,
    chords: deckTheHallsChords,
    parts: [
      { by: "recorder", notes: deckTheHalls },
      { by: "harp", notes: "1:2 2:2" },
      { by: "musicBox", notes: "- 5 3 4 - 5 4 3", volume: 0.45 },
      { by: "strings", notes: "3+4:8", volume: 0.8 },
    ],
  },
  {
    title: "Silent Night again",
    tempo: 84,
    beats: 3,
    chords: silentNightChords,
    parts: [
      { by: "recorder", notes: silentNight },
      { by: "strings", notes: "3+4+5:6" },
      { by: "harp", notes: "1:3 2:3" },
      { by: "musicBox", notes: "-:3 - 5 4", volume: 0.4 },
    ],
  },
  {
    title: "Jingle Bells again",
    tempo: 148,
    beats: 4,
    chords: jingleBellsChords,
    parts: [
      { by: "musicBox", notes: jingleBells },
      { by: "harp", notes: "1 3 5 3 2 4 5 4" },
      { by: "sleighBells", notes: "C8:2 C8:2" },
      { by: "strings", notes: "3:8" },
    ],
  },
  {
    title: "Jingle Bells, chorus again",
    tempo: 148,
    beats: 4,
    chords: jingleBellsChorusChords,
    parts: [
      { by: "recorder", notes: jingleBellsChorus },
      { by: "harp", notes: "1 4+5 2 4+5" },
      { by: "musicBox", notes: "-:1.5 5:.5 4 3 -:4", volume: 0.45 },
      { by: "sleighBells", notes: "C8 C8 C8 C8" },
    ],
  },
  {
    title: "O Christmas Tree again",
    tempo: 92,
    beats: 3,
    chords: oChristmasTreeChords,
    parts: [
      { by: "musicBox", notes: oChristmasTree },
      { by: "harp", notes: "1:.5 3:.5 4:.5 5:.5 4:.5 3:.5" },
      { by: "strings", notes: "3+4:6" },
    ],
  },
];

// Our own tune for the beach, in four parts: strolling, looking out at the water, dusk, and sunset.

const stroll = `
  D4:1.5 G4:.5 A4 B4 | D5:1.5 B4:.5 G4:2 | E4:1.5 G4:.5 A4 B4 | A4:3 - |
  D4:1.5 G4:.5 A4 B4 | D5:1.5 E5:.5 D5 B4 | C5 B4:.5 A4:.5 F#4 A4 | G4:3 -`;

const strollOn = `
  D4:1.5 G4:.5 A4 B4 | D5:1.5 B4:.5 G4:2 | E4:1.5 G4:.5 A4 B4 | A4:3 - |
  D4:1.5 G4:.5 B4 D5 | E5:1.5 D5:.5 B4:2 | C5 A4 F#4 A4 | G4:3 -`;

/** The steel drum answers in the gaps the guitar leaves. */
const strollAnswer = `
  -:4 | -:4 | -:4 | -:1.5 A5:.5 F#5 D5 |
  -:4 | -:4 | -:4 | -:1.5 G5:.5 B5 G5`;

const strollChords = `
  G:4 | Em7:4 | Cmaj7:4 | D7:4 |
  G:4 | Em7:4 | Am7:2 D7:2 | G:4`;

const water = `
  E5:1.5 G5:1.5 E5 | D5:1.5 B4:1.5 D5 | C5:1.5 E5:1.5 C5 | A4:1.5 D5:2.5 |
  E5:1.5 G5:1.5 A5 | B5:1.5 A5:.5 F#5:2 | G5 E5:.5 C5:.5 E5 G5 | F#5:3 -`;

const waterChords = `
  Cmaj7:4 | G:4 | Am7:4 | D7:4 |
  Cmaj7:4 | Bm7:4 | Am7:4 | D7:4`;

const dusk = `
  E4:.5 G4:.5 B4:3 | A4:1.5 F#4:.5 D4:2 | E4:.5 G4:.5 B4:2 A4 | G4:3 - |
  E4:.5 G4:.5 B4:2 D5 | D5:1.5 B4:.5 F#4:2 | E4 A4 C5 E5 | D5:3 -`;

const duskChords = `
  Em7:4 | Bm7:4 | Cmaj7:4 | G:4 |
  Em7:4 | Bm7:4 | Am7:4 | D7:4`;

const sunset = `
  B4:3 D5 | F#5:3 D5 | E5:1.5 G5:1.5 E5 | D5:3 - |
  C5:3 E5 | G5:3 E5 | C5:1.5 E5:.5 D5 F#5 | G5:3 -`;

const sunsetChords = `
  G:4 | Bm7:4 | Cmaj7:4 | G:4 |
  Am7:4 | Em7:4 | Am7:2 D7:2 | G:4`;

const beach = { tempo: 100, beats: 4 };
const strum = "- 4+5 - 4+5";
const bassLine = "1:1.5 1:.5 2:2";
const shake = "C8:.5 C8:.5 C8:.5 C8:.5";

const july: Section[] = [
  {
    ...beach,
    title: "Down to the beach",
    chords: "G:4 | Em7:4 | Cmaj7:4 | D7:4",
    parts: [
      { by: "guitar", notes: "1:.5 3:.5 4:.5 5:2.5" },
      { by: "waves", notes: "C5:8" },
    ],
  },
  {
    ...beach,
    title: "Strolling",
    chords: strollChords,
    parts: [
      { by: "guitar", notes: stroll },
      { by: "bass", notes: bassLine },
      { by: "harp", notes: strum },
      { by: "waves", notes: "-:12 C5:20" },
    ],
  },
  {
    ...beach,
    title: "Strolling, with an answer",
    chords: strollChords,
    parts: [
      { by: "guitar", notes: strollOn },
      { by: "steelDrum", notes: strollAnswer, volume: 0.8 },
      { by: "bass", notes: bassLine },
      { by: "harp", notes: strum },
      { by: "shaker", notes: shake },
    ],
  },
  {
    ...beach,
    title: "The water",
    chords: waterChords,
    parts: [
      { by: "steelDrum", notes: water },
      { by: "bass", notes: bassLine },
      { by: "harp", notes: strum },
      { by: "shaker", notes: shake },
    ],
  },
  {
    ...beach,
    title: "Strolling back",
    chords: strollChords,
    parts: [
      { by: "steelDrum", notes: strollOn, octavesUp: 1 },
      { by: "guitar", notes: "1:.5 3:.5 4:.5 5:2.5", volume: 0.45 },
      { by: "strings", notes: "3:8", volume: 1.3 },
      { by: "waves", notes: "-:4 C5:28" },
    ],
  },
  {
    ...beach,
    title: "Dusk",
    chords: duskChords,
    parts: [
      { by: "guitar", notes: dusk },
      { by: "strings", notes: "3+4:8" },
      { by: "bass", notes: "1:4" },
      { by: "waves", notes: "C5:16" },
    ],
  },
  {
    ...beach,
    title: "The water at dusk",
    chords: waterChords,
    parts: [
      { by: "steelDrum", notes: water },
      { by: "guitar", notes: "-:.5 4:.5 5:3", volume: 0.5 },
      { by: "bass", notes: bassLine },
      { by: "shaker", notes: shake, volume: 0.8 },
    ],
  },
  {
    ...beach,
    title: "Sunset",
    chords: sunsetChords,
    parts: [
      { by: "steelDrum", notes: sunset },
      { by: "guitar", notes: "-:.5 3:.5 4:.5 5:2.5 -:.5 5:.5 4:.5 3:2.5", volume: 0.45 },
      { by: "strings", notes: "3:8", volume: 1.3 },
      { by: "bass", notes: "1:2 2:2" },
    ],
  },
  {
    ...beach,
    title: "Home along the pier",
    chords: strollChords,
    parts: [
      { by: "guitar", notes: strollOn },
      { by: "steelDrum", notes: strollAnswer, volume: 0.8 },
      { by: "bass", notes: bassLine },
      { by: "harp", notes: strum },
      { by: "waves", notes: "-:20 C5:12" },
    ],
  },
];

export const songs: Record<Theme, Section[]> = { christmas, july };
