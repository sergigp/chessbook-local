import { serve } from '@hono/node-server';
import { buildServer } from './server';
import { parseServerConfig } from './server-config';

const config = parseServerConfig(process.env);
const { app } = await buildServer(config);

serve({ fetch: app.fetch, port: config.port, hostname: config.host }, () => {
  console.log(`chessbook server on http://${config.host}:${config.port}`);
});
