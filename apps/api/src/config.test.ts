import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './config';

describe('loadConfig', () => {
  it('uses safe defaults when nothing is set', () => {
    const config = loadConfig({});
    expect(config.PORT).toBe(8788);
    expect(config.HOST).toBe('127.0.0.1');
    expect(config.ANTHROPIC_API_KEY).toBeUndefined();
    expect(config.ANTHROPIC_MODEL).toBe('claude-haiku-5-5');
    expect(config.DAILY_SPEND_CAP_USD).toBe(1);
  });

  it('reads numbers from strings and splits the CORS allowlist', () => {
    const config = loadConfig({
      PORT: '9000',
      CORS_ORIGINS: 'https://a.example, https://b.example',
      RATE_LIMIT_PER_MINUTE: '5',
    });
    expect(config.PORT).toBe(9000);
    expect(config.CORS_ORIGINS).toEqual(['https://a.example', 'https://b.example']);
    expect(config.RATE_LIMIT_PER_MINUTE).toBe(5);
  });

  it('names every invalid setting in one readable message', () => {
    const attempt = () => loadConfig({ ANTHROPIC_MODEL: 'gpt-9', PORT: 'eighty' });
    expect(attempt).toThrow(ConfigError);
    expect(attempt).toThrow(/ANTHROPIC_MODEL/);
    expect(attempt).toThrow(/PORT/);
  });

  it('accepts only the three priced models', () => {
    expect(() => loadConfig({ ANTHROPIC_MODEL: 'claude-opus-5-5' })).not.toThrow();
    expect(() => loadConfig({ ANTHROPIC_MODEL: 'claude-opus-4-1' })).toThrow(ConfigError);
  });
});
