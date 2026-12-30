import { expect, test } from "vitest";
import { type Effect, effects } from "../src/client/sound/effects";
import { REACTIONS } from "../src/game/reactions";
import { mostEffects, playEffect, playMusic, unlock } from "../src/client/sound/index";
import { beatsIn, instruments, notesIn, playScore, read, scoreOf } from "../src/client/sound/music";
import { chordNotes, songs } from "../src/client/sound/songs";
import { type Tone, hz, lengthOf } from "../src/client/sound/synth";
import type { Theme } from "../src/server/messages";

// What the sounds are made of. Nobody can listen to them here, so this checks what can be counted.

const themes = Object.keys(songs) as Theme[];
const sections = Object.values(songs).flat();
const names = Object.keys(effects) as Effect[];
const big: Effect[] = ["sheddingBig", "roundStart", "roundWon", "roundOver", "gameWon", "gameOver", "yourTurn"];

/** The most of these that sound at the same moment. */
function mostAtOnce(tones: Tone[]) {
  const changes = tones.flatMap(({ at = 0, length }) => [
    [at, 1],
    [at + length, -1],
  ]);
  let now = 0;
  return Math.max(...changes.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, change]) => (now += change)));
}

/** Every voice in a song, at its time, with the start again after the end. */
function voices(theme: Theme) {
  const { notes, length } = scoreOf(songs[theme]);
  return [0, length].flatMap((from) =>
    notes.flatMap(({ by, pitch, start, length }) =>
      instruments[by](pitch, length).map((tone) => ({ ...tone, at: from + start + (tone.at ?? 0) })),
    ),
  );
}

test("everything that can happen has a sound, and so does each reaction", () => {
  const happenings =
    "pickUp placeTile placeDouble wontFit draw pass takeBack pennyOn pennyOff yourTurn couldPlayOwn " +
    "walking caught wrongCall sheddingBig roundStart roundWon roundOver roundBlocked gameWon gameOver " +
    "sitDown dropOut comeBack computerPlays button";
  const feelings = "joy sadness laughter shock sneaky sympathy applause hurry";
  expect(REACTIONS.toSorted().join(" ")).toBe(feelings.split(" ").sort().join(" "));
  expect(names.join(" ")).toBe(`${happenings} ${feelings}`);
});

test("no two effects are alike", () => {
  // The same pitches at the same times would sound alike, whatever plays them.
  const heard = names.map((name) =>
    JSON.stringify(effects[name].tones.map(({ pitch, at }: Tone) => [pitch, at])),
  );
  expect(new Set(heard).size).toBe(names.length);
});

test("effects are short, and big moments last up to 3 seconds", () => {
  for (const name of names) {
    expect(lengthOf(effects[name].tones), name).toBeLessThanOrEqual(big.includes(name) ? 3 : 0.8);
  }
  const short = names.filter((name) => lengthOf(effects[name].tones) <= 0.5);
  expect(short.length).toBeGreaterThan(names.length / 2);
});

test("every voice fades in, fades out, and stays in range", () => {
  const all = [...names.flatMap((name) => effects[name].tones), ...themes.flatMap(voices)];
  for (const { pitch, volume, length, attack = 0.004, hold = 0, soften = 1000 } of all) {
    expect(attack).toBeGreaterThan(0);
    expect(attack + hold).toBeLessThan(length);
    expect(volume).toBeGreaterThan(0);
    expect(volume).toBeLessThanOrEqual(1);
    for (const each of [pitch, soften].flat()) {
      expect(each).toBeGreaterThan(60);
      expect(each).toBeLessThan(8_000);
    }
  }
});

test("a storm of reactions never has too many voices", () => {
  const most = Math.max(...REACTIONS.map((name) => mostAtOnce(effects[name].tones)));
  expect(most * mostEffects).toBeLessThanOrEqual(24);
});

test("note names, lengths, rests, and notes together", () => {
  expect(hz("A4")).toBe(440);
  expect(hz("A5")).toBe(880);
  expect(hz("C4")).toBeCloseTo(261.63, 2);
  expect(hz("F#4")).toBeCloseTo(369.99, 2);
  expect(hz("Bb3")).toBeCloseTo(233.08, 2);
  expect(read("C4:1.5 - | E4+G4:.5")).toEqual([
    { names: ["C4"], start: 0, length: 1.5 },
    { names: [], start: 1.5, length: 1 },
    { names: ["E4", "G4"], start: 2.5, length: 0.5 },
  ]);
});

test("a held number moves with the chord, and stays put if its note is in both", () => {
  const held = (number: number) =>
    notesIn({
      title: "",
      tempo: 60,
      beats: 4,
      chords: "C:2 F:2",
      parts: [{ by: "strings", notes: `${number}:4` }],
    }).map(({ pitch, start, length }) => [pitch, start, length]);
  expect(held(3)).toEqual([[hz("C4"), 0, 4]]);
  expect(held(4)).toEqual([
    [hz("E4"), 0, 2],
    [hz("F4"), 2, 2],
  ]);
});

test("every bar of every tune and its chords adds up", () => {
  for (const { title, beats, chords, parts } of sections) {
    const written = [chords, ...parts.map(({ notes }) => notes).filter((notes) => notes.includes("|"))];
    for (const text of written) {
      for (const bar of text.split("|")) expect(beatsIn(bar), `${title}: ${bar.trim()}`).toBe(beats);
      expect(beatsIn(text), title).toBe(beatsIn(chords));
    }
    // A pattern has to come out even, or the next section would cut it off.
    for (const { notes } of parts) expect(beatsIn(chords) % beatsIn(notes), `${title}: ${notes}`).toBe(0);
    for (const { names } of read(chords)) expect(chordNotes, title).toHaveProperty(names[0]);
  }
});

test("tunes stay where they're pleasant to hear", () => {
  for (const section of sections) {
    for (const { by, pitch } of notesIn(section)) {
      if (["sleighBells", "shaker", "waves"].includes(by)) continue;
      expect(pitch, `${section.title}, ${by}`).toBeGreaterThanOrEqual(hz("G2"));
      expect(pitch, `${section.title}, ${by}`).toBeLessThanOrEqual(hz("E6"));
    }
  }
});

test.each(themes)("%s lasts at least a minute, and never has more than 12 voices", (theme) => {
  expect(scoreOf(songs[theme]).length).toBeGreaterThan(60);
  expect(mostAtOnce(voices(theme))).toBeLessThanOrEqual(12);
});

test("nothing breaks without AudioContext", () => {
  expect(typeof AudioContext).toBe("undefined");
  playMusic("july");
  playEffect("joy");
  unlock();
  playEffect("joy");
  playMusic(null);
});

test("a song carries on from any moment, even after its last note has started", () => {
  const started: number[] = [];
  const mixer = {
    ctx: { currentTime: 0 },
    music: null,
    channel: () => ({
      output: { gain: { setTargetAtTime() {} } },
      play: (_: Tone, at: number) => void started.push(at),
      stop() {},
    }),
  } as unknown as Parameters<typeof playScore>[0];
  for (const theme of themes) {
    const score = scoreOf(songs[theme]);
    for (const from of [0, score.length / 2, score.length - 0.6, score.length - 0.01]) {
      started.length = 0;
      playScore(mixer, score, from)(0);
      expect(started.every((at) => at >= 0)).toBe(true);
    }
    // The top comes around right away.
    expect(started.length).toBeGreaterThan(0);
  }
});
