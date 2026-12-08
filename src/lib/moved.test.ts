import { describe, expect, it } from 'vitest';
import { movedTarget } from './moved';
import { saveFileName } from './saveMedia';

describe('movedTarget', () => {
  const here = 'https://akchops.github.io';
  it('is null until an address is set', () => {
    expect(movedTarget(undefined, here)).toBeNull();
    expect(movedTarget('  ', here)).toBeNull();
  });
  it('gives the new address on the old site', () => {
    expect(movedTarget('https://matchday.you.workers.dev', here)).toBe('https://matchday.you.workers.dev/');
  });
  it('stays quiet on the new site itself', () => {
    expect(movedTarget('https://matchday.you.workers.dev/', 'https://matchday.you.workers.dev')).toBeNull();
  });
  it('refuses anything that is not a plain https address', () => {
    expect(movedTarget('http://matchday.you.workers.dev', here)).toBeNull();
    expect(movedTarget('javascript:alert(1)', here)).toBeNull();
    expect(movedTarget('matchday.you.workers.dev', here)).toBeNull();
  });
});

describe('saveFileName', () => {
  it('adds an extension from the type', () => {
    expect(saveFileName({ name: 'Save vs Vale', type: 'video/mp4', kind: 'video' })).toBe('Save vs Vale.mp4');
  });
  it('keeps one it has', () => {
    expect(saveFileName({ name: 'IMG_1.jpg', type: 'image/jpeg', kind: 'photo' })).toBe('IMG_1.jpg');
  });
  it('removes characters a file name cannot hold', () => {
    expect(saveFileName({ name: 'a/b:c', type: 'image/png', kind: 'photo' })).toBe('a-b-c.png');
  });
  it('names a file with no name', () => {
    expect(saveFileName({ name: '', type: 'video/webm', kind: 'video' })).toBe('clip.webm');
  });
});
