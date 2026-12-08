// The Ask Dot API server (ADR 0012) and resume-code sync (ADR 0018). Run it with `npm run api` (reads apps/api/.env if present).
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { createApp } from './app';
import { clientAddressFrom } from './client-address';
import { passCodeKey, readConfig } from './config';
import { DemoProvider } from './providers/demo';
import { availableModels, GroqProvider } from './providers/groq';
import type { ChatProvider } from './providers/provider';
import { SqliteProgressRepository } from './progress/sqlite-repository';
import { MissLockout, RateLimiter } from './rate-limit';

/** Codes nobody used for this long are forgotten (ADR 0018): at start-up, then once a day. */
const KEEP_PROGRESS_MS = 365 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const config = readConfig(process.env);
const provider: ChatProvider =
  config.provider === 'groq' && config.groqApiKey
    ? new GroqProvider({ apiKey: config.groqApiKey, model: config.groqModel })
    : new DemoProvider();

// Codes are stored as a keyed hash (ADR 0020). Never print the key.
const passKey = passCodeKey(config);
if ('problem' in passKey) {
  console.error(`Not starting: ${passKey.problem}`);
  process.exit(1);
}
if (!config.passCodeSecret)
  console.warn('PASS_CODE_SECRET is not set: using a development key (fine locally).');

if (config.progressDbPath !== ':memory:') mkdirSync(dirname(config.progressDbPath), { recursive: true });
const repository = new SqliteProgressRepository(config.progressDbPath, { secret: passKey.key });
const prune = () => {
  const forgotten = repository.prune(Date.now() - KEEP_PROGRESS_MS);
  if (forgotten > 0) console.log(`Forgot ${forgotten} resume codes unused for a year.`);
};
prune();
// The machine runs for weeks between deploys (ADR 0019), so start-up alone is not enough.
const daily = setInterval(prune, DAY_MS);
daily.unref();

const app = createApp({
  config,
  provider,
  limiter: new RateLimiter(config),
  clientAddress: clientAddressFrom(config.clientIpHeader, (c) => getConnInfo(c).remote.address),
  sync: {
    repository,
    lookups: new RateLimiter(config.syncLookups),
    saves: new RateLimiter(config.syncSaves),
    claims: new RateLimiter(config.syncClaims),
    misses: new MissLockout(config.syncMisses),
  },
});

// Say so loudly if the model can't be used: otherwise every answer quietly falls back to canned.
if (provider.name === 'groq' && config.groqApiKey) {
  void availableModels(config.groqApiKey).then((models) => {
    if (!models) console.warn('Could not list Groq models: check GROQ_API_KEY and the network.');
    else if (!models.includes(config.groqModel)) {
      console.warn(
        `GROQ_MODEL "${config.groqModel}" is not available to this key. Available: ${models.join(', ')}`,
      );
    }
  });
}

const server = serve({ fetch: app.fetch, port: config.port }, (info) => {
  const how =
    provider.name === 'groq'
      ? `Groq (${config.groqModel})`
      : 'canned demo answers (set CHAT_PROVIDER=groq and GROQ_API_KEY for live AI)';
  console.log(`Ask Dot API on http://localhost:${info.port}, answering with ${how}.`);
  console.log(`Resume-code progress is kept in ${config.progressDbPath}.`);
});

// The host stops the server with a signal on a deploy or restart (Fly sends SIGINT by default, others
// SIGTERM): finish what is in flight, then close the SQLite file. An open chat stream can hold
// server.close up, so after 4 s (Fly kills at 5 s) the file is closed anyway. Committed data is
// safe either way: SQLite replays its write-ahead log on the next start.
const stop = () => {
  clearInterval(daily);
  repository.close();
  process.exit(0);
};
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    server.close(stop);
    setTimeout(stop, 4_000).unref();
  });
}
