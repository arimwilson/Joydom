// The game's sound: `unlock` it on the first tap, then play effects and music.

import { type Theme, isReaction } from "../../server/messages";
import { savedMute } from "../browser";
import { type Effect, effects } from "./effects";
import { playScore, scoreOf } from "./music";
import { songs } from "./songs";
import { type Channel, type Mixer, createMixer, lengthOf } from "./synth";

/** The most effects that play at once. */
export const mostEffects = 6;

/** Made on the first tap. Until then there's no sound, and there never is without AudioContext. */
let mixer: Mixer | null = null;
let ctx: AudioContext;

/** The effects playing now, oldest first. */
let current: { name: Effect; began: number; ends: number; channel: Channel }[] = [];

let theme: Theme | null = null;
let playing: { theme: Theme; stop: (seconds: number) => number } | null = null;
/** How many seconds into each song to carry on from. */
const places = { christmas: 0, july: 0 };

/**
 * Turns sound on. Browsers only allow that during a tap, so call this on every tap: phones also
 * turn sound off for a phone call, or when the page is hidden, and it turns it back on.
 */
export function unlock() {
  if (typeof AudioContext === "undefined") return;
  if (!mixer) {
    ctx = new AudioContext();
    mixer = createMixer(ctx);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) resume();
      updateMusic();
    });
    updateMusic();
  }
  resume();
}

function resume() {
  // Safari says "interrupted" instead of "suspended" after a phone call. If it isn't ready to
  // resume, the next tap tries again.
  if (ctx.state !== "running") ctx.resume().catch(() => {});
}

/**
 * Plays it now. If it can't, because it's muted or not unlocked yet, it never plays. It does play
 * while the page is hidden, if the browser lets it, so you can hear that it's your turn.
 */
export function playEffect(name: Effect) {
  if (!mixer || ctx.state !== "running" || savedMute.get("effects")) return;
  const now = ctx.currentTime;
  current = current.filter(({ ends }) => ends > now);
  // Two of the same at the same moment would only be twice as loud.
  if (current.some((effect) => effect.name === name && now - effect.began < 0.05)) return;
  // In a storm, new reactions replace old ones. They never cut off anything else.
  if (current.length === mostEffects) {
    const oldest = current.find((effect) => isReaction(effect.name));
    if (!oldest && isReaction(name)) return;
    const stopped = oldest ?? current[0];
    stopped.channel.stop(0.04);
    current = current.filter((effect) => effect !== stopped);
  }

  const { volume, tones } = effects[name];
  // The more there are, the quieter each one is.
  const channel = mixer.channel(mixer.effects, volume / Math.sqrt(1 + current.length / 2));
  for (const tone of tones) channel.play(tone, now);
  const ends = now + lengthOf(tones);
  mixer.duck(ends);
  current.push({ name, began: now, ends, channel });
}

/** Changes the music, or stops it. It waits for sound to be unlocked. */
export function playMusic(next: Theme | null) {
  theme = next;
  updateMusic();
}

/** Turns music or effects off, or back on. The browser remembers. */
export function setMuted(what: "music" | "effects", mute: boolean) {
  savedMute.set(what, mute);
  if (what === "music") updateMusic();
  else if (mute) {
    for (const { channel } of current) channel.stop(0.1);
    current = [];
  }
}

/** Starts and stops songs until the right one is playing, or none if it's muted or hidden. */
function updateMusic() {
  if (!mixer) return;
  const wanted = savedMute.get("music") || document.hidden ? null : theme;
  if (wanted === (playing?.theme ?? null)) return;
  if (playing) places[playing.theme] = playing.stop(theme === playing.theme ? 0.3 : 2);
  playing = wanted && { theme: wanted, stop: playScore(mixer, scoreOf(songs[wanted]), places[wanted]) };
}
