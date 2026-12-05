import { expect, type APIRequestContext } from '@playwright/test';

/**
 * Test setup through the server's own HTTP API (what the web app calls). Only for preparing state a flow starts from;
 * the flow under test itself goes through the browser.
 */
export class ChessbookApi {
  constructor(private readonly request: APIRequestContext) {}

  /**
   * Back to a first-run state: no repertoires but the two defaults, default settings without usernames.
   * Synced games and the explorer cache stay (no endpoint removes them).
   */
  async reset({ onboarded }: { onboarded: boolean }): Promise<void> {
    const repertoires = await this.json<{ id: string }[]>(await this.request.get('/api/repertoires'));
    for (const { id } of repertoires) expect((await this.request.delete(`/api/repertoires/${id}`)).ok()).toBe(true);
    await this.createRepertoire('White openings', 'white');
    await this.createRepertoire('Black openings', 'black');
    await this.json(
      await this.request.patch('/api/settings', {
        data: {
          rating: 1500,
          ratingSystem: 'lichess',
          timeControl: 'blitz',
          coverageThreshold: 1 / 150,
          winningThreshold: 1.5,
          practiceMode: 'individual',
          dailyGoal: 10,
          pauseAfterMove: 'never',
          sound: false,
          animation: 'none',
          theme: 'dark',
          lichessUsername: null,
          chesscomUsername: null,
          onboarded,
        },
      }),
    );
  }

  async createRepertoire(name: string, side: 'white' | 'black'): Promise<string> {
    const created = await this.json<{ id: string }>(
      await this.request.post('/api/repertoires', { data: { name, side } }),
    );
    return created.id;
  }

  async repertoireId(name: string): Promise<string> {
    const repertoires = await this.json<{ id: string; name: string }[]>(await this.request.get('/api/repertoires'));
    const found = repertoires.find((repertoire) => repertoire.name === name);
    if (!found) throw new Error(`no repertoire named ${name}`);
    return found.id;
  }

  async importPgn(repertoireId: string, pgn: string): Promise<void> {
    await this.json(await this.request.post(`/api/repertoires/${repertoireId}/import`, { data: { pgn } }));
  }

  /** Stores an engine evaluation of `epd` (White's view), as the browser engine would. */
  async recordEvaluation(epd: string, cp: number, bestUci?: string): Promise<void> {
    await this.json(await this.request.post('/api/positions/evaluation', { data: { epd, cp, depth: 245, bestUci } }));
  }

  private async json<T = unknown>(response: Awaited<ReturnType<APIRequestContext['get']>>): Promise<T> {
    if (!response.ok()) throw new Error(`${response.url()} answered ${response.status()}: ${await response.text()}`);
    return (await response.json()) as T;
  }
}
