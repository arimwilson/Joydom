// Makes every sound in the game out of waves and noise. There are no recordings.

/** One voice: a wave, or a burst of noise, that starts and fades away. */
export interface Tone {
  wave: OscillatorType | "noise";
  /** In Hz. A list slides from each one to the next. Noise has a pitch too: the middle of its hiss. */
  pitch: number | number[];
  volume: number;
  /** Seconds until it has faded away. */
  length: number;
  /** Seconds to wait before it starts. */
  at?: number;
  /** Seconds to get to full volume. */
  attack?: number;
  /** Seconds to stay there before fading. */
  hold?: number;
  /** Muffles whatever is above this, in Hz. A list slides, like pitch. */
  soften?: number | number[];
  /** How close noise keeps to its pitch. Under 1 is a hiss, and 10 is nearly a whistle. */
  focus?: number;
}

export type Mixer = ReturnType<typeof createMixer>;
export type Channel = ReturnType<Mixer["channel"]>;

const semitones: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** The pitch of a note, in Hz: "A4" is 440. "C4" is middle C. */
export function hz(note: string): number {
  const [letter, ...rest] = note;
  const sharp = rest[0] === "#" ? 1 : rest[0] === "b" ? -1 : 0;
  return 440 * 2 ** ((semitones[letter] + sharp - 9) / 12 + Number(rest.at(-1)) - 4);
}

/** When the last of these has faded away, in seconds. */
export const lengthOf = (tones: Tone[]) => Math.max(...tones.map(({ at = 0, length }) => at + length));

/** Music stays well below the effects, and goes a bit lower while one plays. */
const musicVolume = 0.12;
const duckedVolume = 0.08;

/** Music and effects each have a volume of their own, and meet in a limiter. */
export function createMixer(ctx: BaseAudioContext) {
  // Turns it down when a lot plays at once, so that it never crackles. To make up for that, it
  // makes everything else about 1.7 times louder.
  const limiter = new DynamicsCompressorNode(ctx, {
    threshold: -12,
    knee: 6,
    ratio: 20,
    attack: 0.002,
    release: 0.15,
  });
  limiter.connect(ctx.destination);

  const effects = new GainNode(ctx, { gain: 0.8 });
  effects.connect(limiter);

  // Music plays in a small room. Effects don't, which keeps them crisp and in front.
  const music = new GainNode(ctx, { gain: musicVolume });
  const room = new ConvolverNode(ctx, { buffer: echoes(ctx) });
  const roomVolume = new GainNode(ctx, { gain: 0.35 });
  music.connect(limiter);
  music.connect(room).connect(roomVolume).connect(limiter);

  const noise = noiseFor(ctx, 2);
  let duckedUntil = 0;

  /** Turns the music down a little until an effect is over. */
  function duck(until: number) {
    duckedUntil = Math.max(duckedUntil, until);
    music.gain.cancelScheduledValues(ctx.currentTime);
    music.gain.setTargetAtTime(duckedVolume, ctx.currentTime, 0.03);
    music.gain.setTargetAtTime(musicVolume, duckedUntil, 0.25);
  }

  /** Something that plays tones, and can be stopped early: an effect, or a song. */
  function channel(to: AudioNode, volume: number) {
    const output = new GainNode(ctx, { gain: volume });
    output.connect(to);
    const sources = new Set<AudioScheduledSourceNode>();

    function play(tone: Tone, from: number) {
      const { wave, pitch, volume, length, attack = 0.004, hold = 0, soften, focus = 1 } = tone;
      const start = from + (tone.at ?? 0);
      const envelope = new GainNode(ctx, { gain: 0 });
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(volume, start + attack);
      envelope.gain.setValueAtTime(volume, start + attack + hold);
      // This kind of fade can't reach 0, but a thousandth is too quiet to click.
      envelope.gain.exponentialRampToValueAtTime(volume / 1000, start + length);
      envelope.connect(output);

      let source: AudioScheduledSourceNode;
      if (wave === "noise") {
        source = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true });
      } else {
        const oscillator = new OscillatorNode(ctx, { type: wave });
        slide(oscillator.frequency, pitch, start, length);
        source = oscillator;
      }
      // Noise gets its pitch from a filter that lets only that part of it through.
      const filtered = wave === "noise" ? pitch : soften;
      if (filtered) {
        const type = wave === "noise" ? "bandpass" : "lowpass";
        const filter = new BiquadFilterNode(ctx, { type, Q: focus });
        slide(filter.frequency, filtered, start, length);
        source.connect(filter).connect(envelope);
      } else {
        source.connect(envelope);
      }
      source.start(start);
      source.stop(start + length);
      sources.add(source);
      // Let go of it as soon as it's done. Otherwise phones slow down as the old ones pile up.
      source.onended = () => {
        sources.delete(source);
        envelope.disconnect();
      };
    }

    function stop(seconds: number) {
      output.gain.setTargetAtTime(0, ctx.currentTime, seconds / 5);
      for (const source of sources) source.stop(ctx.currentTime + seconds);
    }

    return { output, play, stop };
  }

  return { ctx, effects, music, duck, channel };
}

/** Goes from each value to the next, evenly over the whole length. */
function slide(param: AudioParam, values: number | number[], start: number, length: number) {
  const [first, ...rest] = [values].flat();
  param.setValueAtTime(first, start);
  rest.forEach((value, i) => {
    param.exponentialRampToValueAtTime(value, start + (length * (i + 1)) / rest.length);
  });
}

function noiseFor(ctx: BaseAudioContext, seconds: number) {
  const length = Math.round(seconds * ctx.sampleRate);
  const buffer = new AudioBuffer({ length, sampleRate: ctx.sampleRate });
  const samples = buffer.getChannelData(0);
  for (let at = 0; at < length; at++) samples[at] = Math.random() * 2 - 1;
  return buffer;
}

/**
 * What a cozy room adds to a sound: noise that fades and gets duller. A bigger room, or one in
 * stereo, would be twice as much work for a phone as all the music in it.
 */
function echoes(ctx: BaseAudioContext) {
  const buffer = noiseFor(ctx, 0.8);
  const samples = buffer.getChannelData(0);
  let last = 0;
  for (let at = 0; at < samples.length; at++) {
    last += (samples[at] - last) * 0.25;
    samples[at] = last * (1 - at / samples.length) ** 3;
  }
  return buffer;
}
