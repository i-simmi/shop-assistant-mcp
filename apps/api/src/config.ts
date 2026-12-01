// The only place environment variables are read: every other module receives a parsed Config.
import { z } from 'zod';

export const MODEL_IDS = ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'] as const;

const positiveInt = (fallback: number, min = 1, max = Number.MAX_SAFE_INTEGER) =>
  z.coerce.number().int().min(min).max(max).default(fallback);

const envSchema = z.object({
  PORT: positiveInt(8788, 1, 65535),
  HOST: z.string().min(1).default('127.0.0.1'),
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  ANTHROPIC_MODEL: z.enum(MODEL_IDS).default('claude-haiku-5-5'),
  MODEL_TIMEOUT_MS: positiveInt(30_000, 1_000, 300_000),
  DATABASE_PATH: z.string().min(1).default('./data/shop.sqlite'),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  RATE_LIMIT_PER_MINUTE: positiveInt(60, 1),
  DAILY_SPEND_CAP_USD: z.coerce.number().min(0).default(1),
  MAX_BODY_BYTES: positiveInt(16_384, 1_024),
  MAX_MESSAGE_CHARS: positiveInt(500, 1, 4_000),
  MAX_TOOL_TURNS: positiveInt(6, 1, 20),
  MAX_HISTORY_TURNS: positiveInt(20, 1, 200),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  WEB_DIST: z.string().min(1).default('../web/dist'),
});

export type Config = z.output<typeof envSchema>;

export class ConfigError extends Error {}

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`);
    throw new ConfigError(`Invalid configuration:\n${problems.join('\n')}`);
  }
  return parsed.data;
}
