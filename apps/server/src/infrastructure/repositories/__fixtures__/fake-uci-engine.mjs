/* global process */
// Minimal UCI engine for tests: reports the score given as first argument (side to move, default `cp -35`) and best
// move e7e5 at the requested depth. With `hang` it never answers `go`.
import { createInterface } from 'node:readline';

const score = process.argv[2] ?? 'cp -35';

createInterface({ input: process.stdin }).on('line', (line) => {
  if (line === 'uci') process.stdout.write('id name fake\nuciok\n');
  if (line === 'isready') process.stdout.write('readyok\n');
  const depth = /^go depth (\d+)/.exec(line)?.[1];
  if (depth && score !== 'hang') {
    process.stdout.write('info depth 1 score cp 12 pv d7d5\n');
    process.stdout.write(`info depth ${depth} multipv 1 score ${score} nodes 100 pv e7e5 g1f3\n`);
    process.stdout.write(`info depth ${depth} multipv 2 score cp -80 nodes 100 pv c7c5\n`);
    process.stdout.write('bestmove e7e5 ponder g1f3\n');
  }
});
