import { describe, expect, it } from 'vitest';
import {
  PRACTICE_APPS,
  TOTAL_SUITE_EXERCISES,
  TOTAL_SUITE_ROUTINES,
  getAppById,
  isSameOriginLaunch,
  resolveAppUrl,
} from './apps';

describe('practice app registry', () => {
  it('registers all four studios with unique storage keys summing to 108 routines / 432 exercises', () => {
    expect(PRACTICE_APPS).toHaveLength(4);
    expect(TOTAL_SUITE_ROUTINES).toBe(108);
    expect(TOTAL_SUITE_EXERCISES).toBe(432);

    const storageKeys = new Set(PRACTICE_APPS.map((a) => a.storageKey));
    expect(storageKeys.size).toBe(4);
    expect(PRACTICE_APPS.map((a) => a.id)).toEqual([
      'thumbforge',
      'funkpocket',
      'flatpickforge',
      'pentatonictarget',
    ]);
  });

  it('resolves auto URLs to mounted paths on localhost and GitHub Pages live', () => {
    const tf = getAppById('thumbforge');
    expect(resolveAppUrl(tf, 'auto', 'localhost')).toBe('/apps/thumbforge/');
    expect(resolveAppUrl(tf, 'auto', '127.0.0.1')).toBe('/apps/thumbforge/');
    expect(resolveAppUrl(tf, 'auto', 'jamesrichardson493.github.io')).toBe(
      'https://jamesrichardson493.github.io/ThumbForge/'
    );
  });

  it('respects explicit github-pages and local-dev launch modes', () => {
    const fp = getAppById('funkpocket');
    expect(resolveAppUrl(fp, 'github-pages', 'localhost')).toBe(
      'https://jamesrichardson493.github.io/FunkPocket/'
    );
    expect(resolveAppUrl(fp, 'local-dev', 'jamesrichardson493.github.io')).toBe(
      'http://localhost:5176'
    );
  });

  it('accurately detects same-origin launch mode', () => {
    expect(isSameOriginLaunch('auto', 'localhost')).toBe(true);
    expect(isSameOriginLaunch('auto', 'jamesrichardson493.github.io')).toBe(true);
    expect(isSameOriginLaunch('github-pages', 'jamesrichardson493.github.io')).toBe(true);
    expect(isSameOriginLaunch('github-pages', 'localhost')).toBe(false);
    expect(isSameOriginLaunch('local-dev', 'localhost')).toBe(false);
  });
});
