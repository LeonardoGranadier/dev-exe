import { describe, expect, it } from 'vitest';
import {
  canGoBack,
  canGoForward,
  createHistory,
  currentUrl,
  goBack,
  goForward,
  navigate,
} from './history';
import { findPage, normalizeUrl, HOME_URL } from './sites';

describe('history', () => {
  it('starts at the given page with nothing to go back or forward to', () => {
    const h = createHistory('a');
    expect(currentUrl(h)).toBe('a');
    expect(canGoBack(h)).toBe(false);
    expect(canGoForward(h)).toBe(false);
  });

  it('navigates forward and lets the user go back and forward again', () => {
    let h = createHistory('a');
    h = navigate(h, 'b');
    h = navigate(h, 'c');
    expect(currentUrl(h)).toBe('c');
    h = goBack(h);
    expect(currentUrl(h)).toBe('b');
    h = goForward(h);
    expect(currentUrl(h)).toBe('c');
  });

  it('drops the forward entries when navigating after going back', () => {
    let h = createHistory('a');
    h = navigate(h, 'b');
    h = navigate(h, 'c');
    h = goBack(goBack(h));
    h = navigate(h, 'd');
    expect(h.entries).toEqual(['a', 'd']);
    expect(canGoForward(h)).toBe(false);
  });

  it('ignores back and forward when there is no entry in that direction', () => {
    const h = createHistory('a');
    expect(goBack(h)).toBe(h);
    expect(goForward(h)).toBe(h);
  });
});

describe('sites', () => {
  it('normalizes typed addresses to the key used by the page table', () => {
    expect(normalizeUrl('  HTTPS://DevExe.local/docs/git/ ')).toBe('devexe.local/docs/git');
    expect(normalizeUrl('devexe.local')).toBe('devexe.local');
  });

  it('uses the home page for an empty address', () => {
    expect(normalizeUrl('   ')).toBe(HOME_URL);
  });

  it('finds every link that the home page offers', () => {
    const home = findPage(HOME_URL);
    expect(home).toBeDefined();
    for (const link of home!.links) {
      expect(findPage(link.url), link.url).toBeDefined();
    }
  });

  it('has no page for an unknown address', () => {
    expect(findPage('devexe.local/nao-existe')).toBeUndefined();
  });
});
