/** Every sound the app plays. Synthesized with WebAudio, no assets. */
export type SoundKind = 'move' | 'capture' | 'check' | 'correct' | 'wrong' | 'session-complete';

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
  const now = audio.currentTime + 0.005;
  SYNTHS[kind](audio, now);
}

const SYNTHS: Record<SoundKind, (audio: AudioContext, at: number) => void> = {
  move: (audio, at) => knock(audio, at, { frequency: 1500, gain: 0.5, decay: 0.07 }),
  capture: (audio, at) => {
    knock(audio, at, { frequency: 900, gain: 0.7, decay: 0.1 });
    knock(audio, at + 0.035, { frequency: 1800, gain: 0.35, decay: 0.05 });
  },
  check: (audio, at) => {
    knock(audio, at, { frequency: 1500, gain: 0.5, decay: 0.07 });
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

function audioContext(): AudioContext | undefined {
  if (context) return context;
  const Constructor = typeof window === 'undefined' ? undefined : window.AudioContext;
  if (!Constructor) return undefined;
  context = new Constructor();
  return context;
}

/** A short filtered noise burst: a wooden piece landing on the board. */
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
