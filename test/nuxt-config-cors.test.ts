import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

describe('nuxt.config.ts CORS configuration', () => {
  const configContent = readFileSync(resolve(__dirname, '../nuxt.config.ts'), 'utf-8');

  it('does not enable cross-origin access in any environment', () => {
    expect(configContent).not.toMatch(/\bcors\s*:/i);
    expect(configContent).not.toMatch(/access-control-allow-origin/i);
  });
});
