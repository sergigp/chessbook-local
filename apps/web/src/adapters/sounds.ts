/**
 * Every sound the app plays. Synthesized with WebAudio; piece sounds use the samples in `public/sounds/`
 * (`move.mp3`, `capture.mp3`, `castle.mp3`, gitignored) when they are there.
 */
export type SoundKind = 'move' | 'capture' | 'castle' | 'check' | 'correct' | 'wrong' | 'session-complete';

const SYNTHS: Record<SoundKind, (audio: AudioContext, at: number) => void> = {
  move: (audio, at) => piece(audio, at, 'move', () => place(audio, at)),
  capture: (audio, at) =>
    piece(audio, at, 'capture', () => {
      thock(audio, at, { pitch: 150, gain: 0.8, decay: 0.11 });
      knock(audio, at, { frequency: 3000, gain: 0.4, decay: 0.04 });
      thock(audio, at + 0.04, { pitch: 260, gain: 0.35, decay: 0.06 });
    }),
  castle: (audio, at) =>
    piece(audio, at, 'castle', () => {
      place(audio, at);
      place(audio, at + 0.09);
    }),
  check: (audio, at) => {
    piece(audio, at, 'move', () => place(audio, at));
    tone(audio, at + 0.02, { frequency: 880, duration: 0.14, gain: 0.08, type: 'triangle' });
  },
  correct: (audio, at) => {
    tone(audio, at, { frequency: 659.25, duration: 0.12, gain: 0.12, type: 'sine' });
    tone(audio, at + 0.08, { frequency: 987.77, duration: 0.22, gain: 0.12, type: 'sine' });
  },
  wrong: (audio, at) => {
    tone(audio, at, { frequency: 220, endFrequency: 165, duration: 0.24, gain: 0.1, type: 'triangle' });
  },
  'session-complete': (audio, at) => {
    [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) =>
      tone(audio, at + index * 0.09, { frequency, duration: 0.35, gain: 0.09, type: 'sine' }),
    );
  },
};

type SampleKind = 'move' | 'capture' | 'castle';

const SAMPLE_KINDS: readonly SampleKind[] = ['move', 'capture', 'castle'];
const samples = new Map<SampleKind, AudioBuffer>();
let samplesLoaded: Promise<void> | undefined;

let enabled = true;
let context: AudioContext | undefined;

/** Mirrors the `sound` setting; the app shell keeps it in sync with the server settings. */
export function setSoundEnabled(value: boolean): void {
  enabled = value;
}

export function isSoundEnabled(): boolean {
  return enabled;
}

/** Plays a sound unless sound is disabled or WebAudio is unavailable. Never throws. */
export function playSound(kind: SoundKind): void {
  if (!enabled) return;
  const audio = audioContext();
  if (!audio) return;
  if (audio.state === 'suspended') void audio.resume().catch(() => undefined);
  samplesLoaded ??= loadSamples(audio);
  void samplesLoaded.then(() => SYNTHS[kind](audio, audio.currentTime + 0.005));
}

/** Fetches and decodes the optional samples. Always resolves: a missing or broken file leaves the synth in place. */
async function loadSamples(audio: AudioContext): Promise<void> {
  await Promise.all(
    SAMPLE_KINDS.map(async (kind) => {
      try {
        const response = await fetch(`/sounds/${kind}.mp3`);
        if (!response.ok) return;
        samples.set(kind, await audio.decodeAudioData(await response.arrayBuffer()));
      } catch {
        // no sample: the synthesized sound plays instead
      }
    }),
  );
}

/** Plays the sample for a piece sound, or its synthesized stand-in. */
function piece(audio: AudioContext, at: number, kind: SampleKind, synth: () => void): void {
  const buffer = samples.get(kind);
  if (!buffer) return synth();
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(audio.destination);
  source.start(at);
}

function audioContext(): AudioContext | undefined {
  if (context) return context;
  const Constructor = typeof window === 'undefined' ? undefined : window.AudioContext;
  if (!Constructor) return undefined;
  context = new Constructor();
  return context;
}

/** A piece set down on a wooden board: a low thud with a faint contact click. */
function place(audio: AudioContext, at: number): void {
  thock(audio, at, { pitch: 190, gain: 0.6, decay: 0.09 });
  knock(audio, at, { frequency: 2200, gain: 0.18, decay: 0.025 });
}

/** The body of the hit: a sine that drops an octave and dies quickly, like struck wood. */
function thock(audio: AudioContext, at: number, options: { pitch: number; gain: number; decay: number }): void {
  const oscillator = audio.createOscillator();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(options.pitch * 2, at);
  oscillator.frequency.exponentialRampToValueAtTime(options.pitch, at + 0.03);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(options.gain, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + options.decay);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(at);
  oscillator.stop(at + options.decay + 0.02);
}

/** A short filtered noise burst: the contact click of the hit. */
function knock(audio: AudioContext, at: number, options: { frequency: number; gain: number; decay: number }): void {
  const length = Math.ceil(audio.sampleRate * options.decay);
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const data = buffer.getChannelData(0);
  data.forEach((_, index) => {
    data[index] = (Math.random() * 2 - 1) * (1 - index / length) ** 3;
  });
  const source = audio.createBufferSource();
  source.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = options.frequency;
  filter.Q.value = 1.2;
  const gain = audio.createGain();
  gain.gain.value = options.gain;
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(at);
}

function tone(
  audio: AudioContext,
  at: number,
  options: { frequency: number; endFrequency?: number; duration: number; gain: number; type: OscillatorType },
): void {
  const oscillator = audio.createOscillator();
  oscillator.type = options.type;
  oscillator.frequency.setValueAtTime(options.frequency, at);
  if (options.endFrequency) oscillator.frequency.linearRampToValueAtTime(options.endFrequency, at + options.duration);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(options.gain, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + options.duration);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(at);
  oscillator.stop(at + options.duration + 0.02);
}
