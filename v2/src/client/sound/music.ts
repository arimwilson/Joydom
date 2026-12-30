import { type Mixer, type Tone, hz } from "./synth";
import { type Instrument, type Section, chordNotes } from "./songs";

export interface Note {
  by: Instrument;
  /** In Hz. */
  pitch: number;
  /** In beats, from the start of its section. */
  start: number;
  length: number;
  /** Compared to how loud the instrument usually is. */
  volume: number;
}

export interface Score {
  /** In the order they start, with their start and length in seconds. */
  notes: Note[];
  /** Seconds until it starts over. */
  length: number;
}

/** Notes as they're written in songs.ts, with their start and length in beats. */
export function read(written: string) {
  let start = 0;
  return written
    .split(/[\s|]+/)
    .filter(Boolean)
    .map((word) => {
      const [names, beats = "1"] = word.split(":");
      const length = Number(beats);
      start += length;
      return { names: names === "-" ? [] : names.split("+"), start: start - length, length };
    });
}

export const beatsIn = (written: string) => read(written).reduce((sum, { length }) => sum + length, 0);

/** Every note in a section, with each pattern written out until the section ends. */
export function notesIn({ beats, chords, parts }: Section): Note[] {
  const harmony = read(chords);
  const end = beatsIn(chords);

  /** A numbered note, which moves when the chord does. */
  function inChord(number: number, start: number, length: number) {
    const held: Pick<Note, "pitch" | "start" | "length">[] = [];
    for (const chord of harmony) {
      const from = Math.max(start, chord.start);
      const until = Math.min(start + length, chord.start + chord.length);
      if (from >= until) continue;
      const pitch = hz(chordNotes[chord.names[0]].split(" ")[number - 1]);
      const last = held.at(-1);
      if (last?.pitch === pitch) last.length += until - from;
      else held.push({ pitch, start: from, length: until - from });
    }
    return held;
  }

  return parts.flatMap(({ by, notes, volume = 1, octavesUp = 0 }) => {
    const pattern = read(notes);
    const lasts = beatsIn(notes);
    return Array.from({ length: Math.ceil(end / lasts) }, (_, i) => i * lasts).flatMap((from) =>
      pattern.flatMap(({ names, start, length }) =>
        names
          .flatMap((name) =>
            Number(name)
              ? inChord(Number(name), from + start, length)
              : { pitch: hz(name), start: from + start, length },
          )
          .map((note) => ({
            by,
            ...note,
            pitch: note.pitch * 2 ** octavesUp,
            // The first beat of a bar is the strongest, and anything between beats is the weakest.
            volume: volume * (note.start % beats === 0 ? 1 : note.start % 1 === 0 ? 0.85 : 0.7),
          })),
      ),
    );
  });
}

/** A whole song in seconds, ready to play. */
export function scoreOf(song: Section[]): Score {
  let length = 0;
  const notes = song.flatMap((section) => {
    const from = length;
    const beat = 60 / section.tempo;
    length += beatsIn(section.chords) * beat;
    return notesIn(section).map((note) => ({
      ...note,
      start: from + note.start * beat,
      length: note.length * beat,
    }));
  });
  return { notes: notes.sort((a, b) => a.start - b.start), length };
}

/** A long note wavers a little once it's been held for a moment. */
const waver = (pitch: number, seconds: number, amount: number) =>
  seconds < 0.8
    ? pitch
    : Array.from({ length: Math.round(seconds * 11) }, (_, i) =>
        i < 5 ? pitch : pitch * (i % 2 ? 1 + amount : 1 - amount),
      );

/** What each instrument is made of. Plucked ones ring for as long as they like. */
export const instruments: Record<Instrument, (pitch: number, seconds: number) => Tone[]> = {
  musicBox: (pitch) => [
    { wave: "triangle", pitch, volume: 0.5, length: 1.4 },
    { wave: "sine", pitch: pitch * 4, volume: 0.06, attack: 0.002, length: 0.16 },
  ],
  recorder: (pitch, seconds) => [
    {
      wave: "triangle",
      pitch: waver(pitch, seconds, 0.004),
      soften: 2200,
      volume: 0.27,
      attack: 0.05,
      hold: Math.max(0, seconds - 0.12),
      length: seconds + 0.12,
    },
  ],
  strings: (pitch, seconds) => [
    {
      wave: "sawtooth",
      pitch,
      soften: 900,
      volume: 0.1,
      attack: 0.35,
      hold: Math.max(0, seconds - 0.45),
      length: seconds + 0.4,
    },
  ],
  harp: (pitch) => [{ wave: "triangle", pitch, soften: [2400, 700], volume: 0.34, length: 0.75 }],
  sleighBells: (pitch) => [
    { wave: "noise", pitch: pitch * 1.3, focus: 3, volume: 0.1, attack: 0.01, length: 0.16 },
  ],
  guitar: (pitch, seconds) => [
    {
      wave: "sawtooth",
      pitch: waver(pitch, seconds, 0.006),
      soften: [4000, 2000, 1200, 900],
      volume: 0.46,
      length: Math.min(2.2, seconds + 1),
    },
  ],
  steelDrum: (pitch) => [
    { wave: "sine", pitch: [pitch * 1.01, pitch, pitch, pitch, pitch], volume: 0.5, length: 1.2 },
    { wave: "sine", pitch: pitch * 2.004, volume: 0.22, attack: 0.02, length: 0.8 },
    { wave: "triangle", pitch: pitch * 3, volume: 0.08, attack: 0.002, length: 0.1 },
  ],
  bass: (pitch, seconds) => [
    {
      wave: "triangle",
      pitch,
      soften: 900,
      volume: 0.26,
      attack: 0.01,
      hold: seconds * 0.6,
      length: seconds + 0.15,
    },
  ],
  shaker: (pitch) => [
    { wave: "noise", pitch, focus: 0.8, volume: 0.16, attack: 0.02, length: 0.08 },
  ],
  waves: (pitch, seconds) => [
    {
      wave: "noise",
      pitch: [pitch * 0.7, pitch * 1.4, pitch * 0.6],
      focus: 0.5,
      volume: 0.3,
      attack: seconds * 0.4,
      length: seconds,
    },
  ],
};

/** How far ahead to schedule notes, and how often, in seconds. Timers can be late, but notes can't. */
const ahead = 1;
const often = 0.25;

/** Plays a score over and over, starting some seconds into it. */
export function playScore({ ctx, music, channel }: Mixer, score: Score, from: number) {
  const { output, play, stop } = channel(music, 0);
  output.gain.setTargetAtTime(1, ctx.currentTime, 0.4);
  const first = ctx.currentTime + 0.05;
  /** When this time through the score started. */
  let began = first - from;
  let next = 0;

  function schedule() {
    while (began + score.notes[next].start < ctx.currentTime + ahead) {
      const { by, pitch, start, length, volume } = score.notes[next];
      // Skip what comes before `from`, and what it missed if the page was too busy to schedule.
      if (began + start >= Math.max(first, ctx.currentTime)) {
        // Nobody plays exactly the same way twice.
        const at = began + start + Math.random() * 0.01;
        const touch = volume * (0.9 + Math.random() * 0.2);
        for (const tone of instruments[by](pitch, length)) {
          play({ ...tone, volume: tone.volume * touch }, at);
        }
      }
      next++;
      if (next === score.notes.length) {
        next = 0;
        began += score.length;
      }
    }
  }
  schedule();
  const timer = setInterval(schedule, often * 1000);

  /** Fades out, and returns how many seconds into the score it got. */
  return function stopPlaying(seconds: number) {
    clearInterval(timer);
    stop(seconds);
    return (ctx.currentTime - began + score.length) % score.length;
  };
}
