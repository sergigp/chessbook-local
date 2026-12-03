import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeAudio, uninstallFakeAudio } from '../test-support/fake-audio-context';
import type * as Sounds from './sounds';

describe('sounds', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => uninstallFakeAudio());

  it('should play the sound of each event', async () => {
    const audio = installFakeAudio();
    const { playSound } = await sounds();

    playSound('correct');
    playSound('wrong');
    playSound('session-complete');
    playSound('move');
    playSound('capture');
    playSound('check');
    playSound('castle');

    await vi.waitFor(() =>
      expect(audio.heard()).toEqual([
        'correct',
        'wrong',
        'session-complete',
        'move',
        'capture',
        'move',
        'check',
        'move',
        'move',
      ]),
    );
  });

  it('should stay silent while sound is off', async () => {
    const audio = installFakeAudio();
    const { playSound, setSoundEnabled, isSoundEnabled } = await sounds();

    setSoundEnabled(false);
    playSound('correct');
    setSoundEnabled(true);
    playSound('wrong');

    await vi.waitFor(() => expect(audio.heard()).toEqual(['wrong']));
    expect(isSoundEnabled()).toBe(true);
  });

  it('should play the recorded samples for piece sounds when they are there', async () => {
    const audio = installFakeAudio();
    const requested = stubSampleFiles({ '/sounds/move.mp3': 'move.mp3', '/sounds/castle.mp3': 'castle.mp3' });
    const { playSound } = await sounds();

    playSound('move');
    playSound('castle');
    playSound('capture');

    await vi.waitFor(() => expect(audio.heard()).toEqual(['sample:move.mp3', 'sample:castle.mp3', 'capture']));
    expect(requested).toEqual(['/sounds/move.mp3', '/sounds/capture.mp3', '/sounds/castle.mp3']);
  });

  it('should fall back to the synthesized sounds when the samples cannot be fetched', async () => {
    const audio = installFakeAudio();
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
    const { playSound } = await sounds();

    playSound('move');

    await vi.waitFor(() => expect(audio.heard()).toEqual(['move']));
  });

  it('should wake up a suspended audio output before playing', async () => {
    const audio = installFakeAudio('suspended');
    const { playSound } = await sounds();

    playSound('correct');

    await vi.waitFor(() => expect(audio.heard()).toEqual(['correct']));
    expect(audio.context()?.state).toBe('running');
  });

  it('should do nothing where audio is unavailable', async () => {
    const { playSound } = await sounds();

    expect(() => playSound('correct')).not.toThrow();
  });
});

async function sounds(): Promise<typeof Sounds> {
  return import('./sounds');
}

/** `fetch` serving `files` (path → content); anything else is a 404. Returns the requested paths. */
function stubSampleFiles(files: Readonly<Record<string, string>>): string[] {
  const requested: string[] = [];
  vi.stubGlobal('fetch', async (path: string) => {
    requested.push(path);
    const content = files[path];
    return content === undefined ? new Response(null, { status: 404 }) : new Response(content);
  });
  return requested;
}
