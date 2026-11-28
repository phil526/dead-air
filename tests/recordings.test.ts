// The recorded sounds: every file is in the book that says how loud it plays, and the other way round.
import { describe, expect, it } from 'vitest';
import book from '../src/audio/recordings.json';
import script from '../tools/audio/voice.json';

const found = import.meta.glob('../assets/audio/*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const files = Object.keys(found).map(p => p.slice(p.lastIndexOf('/') + 1, -4)).sort();
const entries = book as Record<string, { seconds: number; level: number; loop?: number }>;

describe('recorded sounds', () => {
  it('has a book entry for every file, and a file for every entry', () => {
    expect(Object.keys(entries).sort()).toEqual(files);
  });
  it('plays every recording at a sensible level', () => {
    for (const name of files) { expect(entries[name].level, name).toBeGreaterThan(0.03); expect(entries[name].level, name).toBeLessThanOrEqual(1.6); }
  });
  it('keeps effects short and music loops inside their files', () => {
    for (const name of files) {
      const e = entries[name];
      if (name.startsWith('music_')) { expect(e.loop, name).toBeGreaterThan(10); expect(e.loop!, name).toBeLessThan(e.seconds); }
      else expect(e.seconds, name).toBeLessThanOrEqual(name.startsWith('vo_') ? 5 : 4);
    }
  });
  it('has the Host\'s voice: a recording for every line of the script, in 19 groups', () => {
    const lines = Object.keys(script.lines);
    const spoken = files.filter(f => f.startsWith('vo_'));
    expect(spoken.length).toBe(lines.length);
    expect(spoken.map(f => (entries[f] as { line?: string }).line).sort()).toEqual([...lines].sort());
    const groups = new Set(spoken.map(f => f.replace(/_\d+$/, '')));
    for (const g of ['intro', 'round', 'combo', 'up', 'down', 'hit', 'die', 'prize', 'toy', 'power', 'energy', 'hazard', 'win', 'break', 'boss', 'stage', 'defeat', 'victory', 'over']) expect(groups, g).toContain('vo_' + g);
    expect(groups.size).toBe(19);
  });
  it('has the gunshot, the energy bolt and the round-win crowd', () => {
    for (const name of ['rifle', 'energy', 'showgun', 'crowd_win']) expect(files, name).toContain(name);
  });
  it('has all four pieces of music', () => {
    for (const mode of ['menu', 'show', 'boss', 'break']) expect(files, mode).toContain('music_' + mode);
  });
});
