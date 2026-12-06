/** The Ask Dot server's settings, all from environment variables (see .env.example). */
export interface ApiConfig {
  readonly port: number;
  /** "groq" only when asked for AND a key is set; otherwise the canned demo answers. */
  readonly provider: 'demo' | 'groq';
  readonly groqApiKey: string | undefined;
  readonly groqModel: string;
  /** Requests per client per minute and per day, and for everyone per day (protects the free tier). */
  readonly perMinute: number;
  readonly perDay: number;
  readonly dailyCap: number;
  /** The only browser origin allowed to call the API (CORS). */
  readonly allowedOrigin: string;
  /**
   * The header the host's proxy puts the caller's address in (`Fly-Client-IP` on Fly.io, ADR 0019).
   * Unset (locally): the connection's address. Never set it where clients can reach the server directly.
   */
  readonly clientIpHeader: string | undefined;
  /** Resume-code sync (ADR 0018): the SQLite file, and its limits per client and for everyone per day. */
  readonly progressDbPath: string;
  readonly syncLookups: Limits;
  readonly syncSaves: Limits;
  /** New codes: strict, so nobody can use up the codes (about 92,000). */
  readonly syncClaims: Limits;
}

export interface Limits {
  readonly perMinute: number;
  readonly perDay: number;
  readonly dailyCap: number;
}

const DEFAULTS = {
  port: 3333,
  groqModel: 'openai/gpt-oss-20b',
  perMinute: 5,
  perDay: 30,
  dailyCap: 500,
  allowedOrigin: 'http://localhost:4200',
  progressDbPath: 'apps/api/data/progress.db',
  syncLookups: { perMinute: 5, perDay: 30, dailyCap: 2_000 },
  syncSaves: { perMinute: 30, perDay: 1_000, dailyCap: 50_000 },
  syncClaims: { perMinute: 3, perDay: 20, dailyCap: 500 },
};

function count(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function readConfig(env: Record<string, string | undefined>): ApiConfig {
  const key = env['GROQ_API_KEY']?.trim() || undefined;
  return {
    port: count(env['PORT'], DEFAULTS.port),
    provider: env['CHAT_PROVIDER'] === 'groq' && key ? 'groq' : 'demo',
    groqApiKey: key,
    groqModel: env['GROQ_MODEL']?.trim() || DEFAULTS.groqModel,
    perMinute: count(env['CHAT_PER_MINUTE'], DEFAULTS.perMinute),
    perDay: count(env['CHAT_PER_DAY'], DEFAULTS.perDay),
    dailyCap: count(env['CHAT_DAILY_CAP'], DEFAULTS.dailyCap),
    allowedOrigin: env['CHAT_ALLOWED_ORIGIN']?.trim() || DEFAULTS.allowedOrigin,
    clientIpHeader: env['CLIENT_IP_HEADER']?.trim() || undefined,
    progressDbPath: env['PROGRESS_DB_PATH']?.trim() || DEFAULTS.progressDbPath,
    syncLookups: {
      perMinute: count(env['SYNC_LOOKUPS_PER_MINUTE'], DEFAULTS.syncLookups.perMinute),
      perDay: count(env['SYNC_LOOKUPS_PER_DAY'], DEFAULTS.syncLookups.perDay),
      dailyCap: DEFAULTS.syncLookups.dailyCap,
    },
    syncSaves: {
      perMinute: count(env['SYNC_SAVES_PER_MINUTE'], DEFAULTS.syncSaves.perMinute),
      perDay: count(env['SYNC_SAVES_PER_DAY'], DEFAULTS.syncSaves.perDay),
      dailyCap: DEFAULTS.syncSaves.dailyCap,
    },
    syncClaims: {
      perMinute: count(env['SYNC_CLAIMS_PER_MINUTE'], DEFAULTS.syncClaims.perMinute),
      perDay: count(env['SYNC_CLAIMS_PER_DAY'], DEFAULTS.syncClaims.perDay),
      dailyCap: DEFAULTS.syncClaims.dailyCap,
    },
  };
}
