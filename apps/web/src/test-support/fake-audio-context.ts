/**
 * Hand-written stand-in for WebAudio's `AudioContext` (jsdom has none). Records every sound source started, so tests
 * can tell which sound played: `heard()` names them by their signature tone (or sample).
 *
 * @example
 * const audio = installFakeAudio();
 * playSound('wrong');
 * await vi.waitFor(() => expect(audio.heard()).toEqual(['wrong']));
 */
export interface FakeAudio {
  /** the sounds started so far, oldest first */
  heard(): string[];
  /** the context the app created, once it played something */
  context(): FakeAudioContext | undefined;
  clear(): void;
}

type Started =
  | { readonly kind: 'tone'; readonly type: OscillatorType; readonly frequency: number }
  | { readonly kind: 'sample'; readonly name: string }
  | { readonly kind: 'noise' };

/** Signature tone of each sound (`sounds.ts` synth); tones not listed are the rest of a sound already named. */
const SIGNATURES: Readonly<Record<string, string>> = {
  'sine:380': 'move',
  'sine:300': 'capture',
  'triangle:880': 'check',
  'sine:987.77': 'correct',
  'triangle:220': 'wrong',
  'sine:1046.5': 'session-complete',
};

export function installFakeAudio(initialState: AudioContextState = 'running'): FakeAudio {
  const started: Started[] = [];
  const created: FakeAudioContext[] = [];
  class Context extends FakeAudioContext {
    constructor() {
      super(started, initialState);
      created.push(this);
    }
  }
  Object.defineProperty(window, 'AudioContext', { value: Context, configurable: true, writable: true });
  return {
    heard: () =>
      started.flatMap((source) => {
        if (source.kind === 'sample') return [`sample:${source.name}`];
        if (source.kind === 'noise') return [];
        const name = SIGNATURES[`${source.type}:${source.frequency}`];
        return name ? [name] : [];
      }),
    context: () => created.at(-1),
    clear: () => {
      started.length = 0;
    },
  };
}

export function uninstallFakeAudio(): void {
  Reflect.deleteProperty(window, 'AudioContext');
}

export class FakeAudioContext {
  readonly currentTime = 0;
  readonly sampleRate = 8000;
  readonly destination = {};
  state: AudioContextState;
  readonly #started: Started[];

  constructor(started: Started[], state: AudioContextState) {
    this.#started = started;
    this.state = state;
  }

  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }

  createOscillator() {
    const started = this.#started;
    const oscillator = {
      type: 'sine' as OscillatorType,
      frequency: param(),
      connect: <T>(target: T) => target,
      start: () => started.push({ kind: 'tone', type: oscillator.type, frequency: oscillator.frequency.initial }),
      stop: () => undefined,
    };
    return oscillator;
  }

  createGain() {
    return { gain: param(), connect: <T>(target: T) => target };
  }

  createBiquadFilter() {
    return { type: 'lowpass', frequency: param(), Q: param(), connect: <T>(target: T) => target };
  }

  createBuffer(_channels: number, length: number) {
    const data = new Float32Array(length);
    return { name: 'noise', getChannelData: () => data };
  }

  createBufferSource() {
    const started = this.#started;
    const source = {
      buffer: undefined as { name: string } | undefined,
      connect: <T>(target: T) => target,
      start: () =>
        started.push(
          source.buffer?.name === 'noise' ? { kind: 'noise' } : { kind: 'sample', name: source.buffer?.name ?? '' },
        ),
    };
    return source;
  }

  /** "Decodes" a sample: its name is the file's text content. */
  async decodeAudioData(data: ArrayBuffer): Promise<{ name: string }> {
    return { name: new TextDecoder().decode(data) };
  }
}

function param() {
  const value = {
    /** the value set first (the start frequency of a tone) */
    initial: 0,
    value: 0,
    setValueAtTime: (next: number) => {
      if (value.initial === 0) value.initial = next;
      value.value = next;
    },
    linearRampToValueAtTime: () => undefined,
    exponentialRampToValueAtTime: () => undefined,
  };
  return value;
}
