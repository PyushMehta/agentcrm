export type NodeEnv = 'development' | 'test' | 'production';

export type AiProviderName = 'openai' | 'claude' | 'gemini' | 'local';

export interface EnvironmentVariables {
  NODE_ENV: NodeEnv;
  PORT: number;
  DATABASE_URL: string;
  WEB_ORIGIN: string;
  JWT_PRIVATE_KEY: string;
  JWT_PUBLIC_KEY: string;
  JWT_ACCESS_TTL: string;
  JWT_REFRESH_TTL_DAYS: number;
  BCRYPT_SALT_ROUNDS: number;

  // --- AI layer (see src/ai — Sprint 6 AI Foundation) ---
  // Every field below is optional with a sensible default: the AI layer
  // must be fully configurable via environment variables, but a fresh
  // clone with no AI_* vars set at all still boots cleanly, since no
  // AI feature actually calls a provider yet.
  AI_PROVIDER: AiProviderName;
  AI_MODEL: string;
  AI_TEMPERATURE: number;
  AI_MAX_TOKENS: number;
  AI_TIMEOUT_MS: number;
  AI_RETRY_COUNT: number;
  AI_STREAMING_ENABLED: boolean;
  AI_EMBEDDING_MODEL: string;
  // Presence, not value, is what the app ever inspects (see
  // AiConfigService.isProviderConfigured) — never logged, never returned
  // over the wire.
  OPENAI_API_KEY: string | undefined;
  ANTHROPIC_API_KEY: string | undefined;
  GEMINI_API_KEY: string | undefined;
  // Base URL of a locally-running Ollama server — the only provider with
  // a real implementation as of Sprint 7 (AI Summaries). No credential:
  // "configured" for `local` means "a server is expected to be reachable
  // here," not "a key is present" — see AiConfigService.isProviderConfigured.
  OLLAMA_BASE_URL: string;

  // --- Email layer (see src/email — Sprint 13 Email Integration) ---
  // AES-256-GCM key used to encrypt SMTP/IMAP passwords at rest (see
  // EmailCredentialCipher) — required, unlike the AI_* keys above, since
  // the Email module has no "unconfigured, degrade gracefully" mode: a
  // connected mailbox's password must always be encryptable.
  EMAIL_ENCRYPTION_KEY: string;
}

const VALID_NODE_ENVS: NodeEnv[] = ['development', 'test', 'production'];
const VALID_AI_PROVIDERS: AiProviderName[] = [
  'openai',
  'claude',
  'gemini',
  'local',
];

// Per-provider default model. `local` is the one Sprint 7 actually calls
// (see LocalModelProvider) — qwen3:4b was chosen specifically because it
// runs comfortably on an 8GB-RAM machine via Ollama while still following
// JSON-formatting instructions reliably enough for structured summaries.
// The other three remain unimplemented (NotImplementedException) — their
// defaults are still just a starting point, overridable via AI_MODEL.
const DEFAULT_AI_MODELS: Record<AiProviderName, string> = {
  openai: 'gpt-4o',
  claude: 'claude-sonnet-5',
  gemini: 'gemini-2.0-flash',
  local: 'qwen3:4b',
};

/**
 * PEM keys are stored in .env as a single line with literal `\n` sequences
 * (the standard way to fit a multi-line PEM block into an env var) and
 * restored to real newlines here, once, at startup.
 */
function readPem(value: string | undefined, name: string): string {
  if (!value) {
    throw new Error(`${name} is required. See apps/api/.env.example.`);
  }
  const pem = value.includes('\\n') ? value.replace(/\\n/g, '\n') : value;
  if (!pem.includes('BEGIN') || !pem.includes('KEY-----')) {
    throw new Error(`${name} does not look like a PEM-encoded key.`);
  }
  return pem;
}

/**
 * A 32-byte AES-256 key, stored in .env as 64 hex characters (the standard
 * encoding for a raw symmetric key in an env var — unambiguous, no
 * base64 padding/charset surprises). Same "must look right or throw"
 * discipline as readPem() above.
 */
function readHexKey(value: string | undefined, name: string): string {
  if (!value) {
    throw new Error(`${name} is required. See apps/api/.env.example.`);
  }
  if (!/^[0-9a-fA-F]{64}$/.test(value)) {
    throw new Error(
      `${name} must be exactly 64 hex characters (32 bytes for AES-256). Generate one with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`,
    );
  }
  return value;
}

/**
 * Validates and normalizes raw process.env values once, at application
 * bootstrap. NestJS calls this synchronously when ConfigModule is
 * initialized — a missing or malformed variable throws here, so the app
 * fails to start with a clear error instead of failing confusingly the
 * first time a feature tries to use it.
 */
export function validateEnv(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const nodeEnv = (config.NODE_ENV as string | undefined) ?? 'development';
  if (!VALID_NODE_ENVS.includes(nodeEnv as NodeEnv)) {
    throw new Error(
      `Invalid NODE_ENV "${nodeEnv}". Expected one of: ${VALID_NODE_ENVS.join(', ')}`,
    );
  }

  const databaseUrl = config.DATABASE_URL as string | undefined;
  if (!databaseUrl) {
    throw new Error(
      'DATABASE_URL is required. Copy .env.example to .env and set it.',
    );
  }

  const rawPort = config.PORT as string | undefined;
  const port = Number(rawPort ?? 4000);
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error(`PORT must be a positive integer, got "${rawPort}"`);
  }

  const jwtPrivateKey = readPem(
    config.JWT_PRIVATE_KEY as string | undefined,
    'JWT_PRIVATE_KEY',
  );
  const jwtPublicKey = readPem(
    config.JWT_PUBLIC_KEY as string | undefined,
    'JWT_PUBLIC_KEY',
  );

  const jwtAccessTtl = (config.JWT_ACCESS_TTL as string | undefined) ?? '15m';

  const rawRefreshTtlDays = config.JWT_REFRESH_TTL_DAYS as string | undefined;
  const jwtRefreshTtlDays = Number(rawRefreshTtlDays ?? 30);
  if (!Number.isInteger(jwtRefreshTtlDays) || jwtRefreshTtlDays <= 0) {
    throw new Error(
      `JWT_REFRESH_TTL_DAYS must be a positive integer, got "${rawRefreshTtlDays}"`,
    );
  }

  const rawSaltRounds = config.BCRYPT_SALT_ROUNDS as string | undefined;
  const bcryptSaltRounds = Number(rawSaltRounds ?? 12);
  if (
    !Number.isInteger(bcryptSaltRounds) ||
    bcryptSaltRounds < 10 ||
    bcryptSaltRounds > 15
  ) {
    // Below 10 is weak; above 15 makes every login noticeably slow. See
    // docs/AUTHENTICATION.md §6 — cost factor is tuned to a target
    // verification time, not left unbounded.
    throw new Error(
      `BCRYPT_SALT_ROUNDS must be an integer between 10 and 15, got "${rawSaltRounds}"`,
    );
  }

  const rawAiProvider = config.AI_PROVIDER as string | undefined;
  // Defaults to 'local' (Ollama) — the only provider Sprint 7 actually
  // implements. openai/claude/gemini remain selectable (and remain
  // NotImplementedException stubs) for when a real key/SDK integration
  // lands for one of them.
  const aiProvider = (rawAiProvider ?? 'local') as AiProviderName;
  if (!VALID_AI_PROVIDERS.includes(aiProvider)) {
    throw new Error(
      `Invalid AI_PROVIDER "${rawAiProvider}". Expected one of: ${VALID_AI_PROVIDERS.join(', ')}`,
    );
  }

  const aiModel =
    (config.AI_MODEL as string | undefined) ?? DEFAULT_AI_MODELS[aiProvider];

  const rawAiTemperature = config.AI_TEMPERATURE as string | undefined;
  const aiTemperature = Number(rawAiTemperature ?? 0.7);
  if (Number.isNaN(aiTemperature) || aiTemperature < 0 || aiTemperature > 2) {
    throw new Error(
      `AI_TEMPERATURE must be a number between 0 and 2, got "${rawAiTemperature}"`,
    );
  }

  const rawAiMaxTokens = config.AI_MAX_TOKENS as string | undefined;
  const aiMaxTokens = Number(rawAiMaxTokens ?? 1024);
  if (!Number.isInteger(aiMaxTokens) || aiMaxTokens <= 0) {
    throw new Error(
      `AI_MAX_TOKENS must be a positive integer, got "${rawAiMaxTokens}"`,
    );
  }

  const rawAiTimeoutMs = config.AI_TIMEOUT_MS as string | undefined;
  const aiTimeoutMs = Number(rawAiTimeoutMs ?? 45000);
  if (!Number.isInteger(aiTimeoutMs) || aiTimeoutMs <= 0) {
    throw new Error(
      `AI_TIMEOUT_MS must be a positive integer, got "${rawAiTimeoutMs}"`,
    );
  }

  const rawAiRetryCount = config.AI_RETRY_COUNT as string | undefined;
  const aiRetryCount = Number(rawAiRetryCount ?? 2);
  if (!Number.isInteger(aiRetryCount) || aiRetryCount < 0 || aiRetryCount > 5) {
    throw new Error(
      `AI_RETRY_COUNT must be an integer between 0 and 5, got "${rawAiRetryCount}"`,
    );
  }

  const rawAiStreamingEnabled = config.AI_STREAMING_ENABLED as
    string | undefined;
  const aiStreamingEnabled =
    (rawAiStreamingEnabled ?? 'false').toLowerCase() === 'true';

  // Sprint 6 reserved this for "the future RAG/embeddings pipeline";
  // Sprint 9 is that pipeline. `all-minilm` (45MB via Ollama, 384-dim
  // vectors) was picked for the same reason `qwen3:4b` was in Sprint 7 —
  // it runs comfortably on an 8GB-RAM machine. See LocalModelProvider.embed().
  const aiEmbeddingModel =
    (config.AI_EMBEDDING_MODEL as string | undefined) ?? 'all-minilm';

  const ollamaBaseUrl =
    (config.OLLAMA_BASE_URL as string | undefined) ?? 'http://localhost:11434';

  const emailEncryptionKey = readHexKey(
    config.EMAIL_ENCRYPTION_KEY as string | undefined,
    'EMAIL_ENCRYPTION_KEY',
  );

  return {
    NODE_ENV: nodeEnv as NodeEnv,
    PORT: port,
    DATABASE_URL: databaseUrl,
    WEB_ORIGIN:
      (config.WEB_ORIGIN as string | undefined) ?? 'http://localhost:3000',
    JWT_PRIVATE_KEY: jwtPrivateKey,
    JWT_PUBLIC_KEY: jwtPublicKey,
    JWT_ACCESS_TTL: jwtAccessTtl,
    JWT_REFRESH_TTL_DAYS: jwtRefreshTtlDays,
    BCRYPT_SALT_ROUNDS: bcryptSaltRounds,
    AI_PROVIDER: aiProvider,
    AI_MODEL: aiModel,
    AI_TEMPERATURE: aiTemperature,
    AI_MAX_TOKENS: aiMaxTokens,
    AI_TIMEOUT_MS: aiTimeoutMs,
    AI_RETRY_COUNT: aiRetryCount,
    AI_STREAMING_ENABLED: aiStreamingEnabled,
    AI_EMBEDDING_MODEL: aiEmbeddingModel,
    OPENAI_API_KEY: config.OPENAI_API_KEY as string | undefined,
    ANTHROPIC_API_KEY: config.ANTHROPIC_API_KEY as string | undefined,
    GEMINI_API_KEY: config.GEMINI_API_KEY as string | undefined,
    OLLAMA_BASE_URL: ollamaBaseUrl,
    EMAIL_ENCRYPTION_KEY: emailEncryptionKey,
  };
}
