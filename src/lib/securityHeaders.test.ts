import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const csp = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/)?.[1] ?? '';

describe('index.html content security policy', () => {
  it('is present', () => expect(csp).not.toBe(''));
  it.each(["default-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'"])(
    'sets %s',
    (d) => expect(csp).toContain(d),
  );
  it('does not allow arbitrary script origins', () => {
    const script = csp.split(';').find((d) => d.trim().startsWith('script-src')) ?? '';
    expect(script).not.toMatch(/https?:|\*/);
  });
});
