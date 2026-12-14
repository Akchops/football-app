import { describe, expect, it } from 'vitest';
import { CREST_IDS, crestLabel, isCrest } from '../components/Crest';

describe('team crests', () => {
  it('has sixteen distinct crests', () => {
    expect(CREST_IDS).toHaveLength(16);
    expect(new Set(CREST_IDS).size).toBe(16);
  });

  it('only accepts the drawn ids, so stored text can never become markup', () => {
    for (const id of CREST_IDS) expect(isCrest(id)).toBe(true);
    for (const bad of ['', undefined, null, 'shield', 'shield-stars', '<svg onload=x>', 'hex-band ']) {
      expect(isCrest(bad)).toBe(false);
    }
  });

  it('names a crest in plain words', () => {
    expect(crestLabel('kite-sash')).toBe('Kite, sash');
    expect(crestLabel('')).toBe('No crest');
  });
});
