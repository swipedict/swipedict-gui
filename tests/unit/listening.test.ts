import { afterEach, expect, it, vi } from 'vitest';
import { collectExamples, lineAfter, linesToRead, type SpokenPair } from '@/services/spokenLines';
import { loadListeningSettings, saveListeningSettings } from '@/services/listeningSettings';
import { lettersByPosition } from '@/services/controllerLayout';
import type { WordDetail } from '@/types';

const example = (n: number) => ({ targetText: `ro ${n}`, sourceText: `de ${n}` });
const audio = (path: string) => ({ type: 'example' as const, lang: 'ro', path, url: `/media/${path}` });

it('offers every example once, those with a recording first', () => {
  const detail: Pick<WordDetail, 'examples' | 'senses' | 'media'> = {
    examples: [example(1), example(2)],
    senses: [{ gloss: '', explanation: example(0), examples: [example(2), example(3)] }],
    media: { audio: [audio('examples.1.targetText'), audio('senses.0.examples.1.targetText'), audio('target.headword')] },
  };
  expect(collectExamples(detail, 'de', 'ro').map(({ original }) => [original?.text, original?.audioUrl])).toEqual([
    ['ro 2', '/media/examples.1.targetText'], ['ro 3', '/media/senses.0.examples.1.targetText'], ['ro 1', undefined],
  ]);
  expect(collectExamples({}, 'de', 'ro')).toEqual([]);
});

it('reads the word and as many examples as chosen, and goes on after a line asked for', () => {
  const clip = (text: string) => ({ text, lang: 'ro' });
  const pairs: SpokenPair[] = Array.from({ length: 5 }, (_, i) => ({ original: clip(`o${i}`), translation: i === 1 ? undefined : clip(`t${i}`) }));
  const lines = linesToRead(pairs, 2);
  expect(lines.map(({ pair, side }) => `${side[0]}${pair}`)).toEqual(['o0', 't0', 'o1', 'o2', 't2']);
  expect([0, 1, 5, 'all' as const].map(count => linesToRead(pairs, count).length)).toEqual([2, 3, 9, 9]);
  expect(lineAfter(lines, { pair: 0, side: 'original' })).toBe(1);
  expect(lineAfter(lines, { pair: 1, side: 'original' })).toBe(3);
  expect(lineAfter(lines, { pair: 2, side: 'translation' })).toBe(5); // the next word
  expect(lineAfter(lines, { pair: 4, side: 'original' })).toBe(5);
});

afterEach(() => { vi.unstubAllGlobals(); });
it('remembers how it reads, and takes over the pause chosen earlier', () => {
  const stored = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) });
  expect(loadListeningSettings()).toEqual({ pause: 2, examples: 2, words: 'hard' });
  expect(loadListeningSettings('key')).toEqual({ pause: 'key', examples: 2, words: 'hard' });
  saveListeningSettings({ pause: 0.5, examples: 0, words: 'recent' });
  expect(loadListeningSettings('key')).toEqual({ pause: 0.5, examples: 0, words: 'recent' });
  for (const broken of ['{', 'null', '{"pause":3,"examples":"many","words":1}']) {
    stored.forEach((_, key) => stored.set(key, broken));
    expect(loadListeningSettings()).toEqual({ pause: 2, examples: 2, words: 'hard' });
  }
});

it('knows where the letters lie', () => {
  expect(lettersByPosition(true)).toEqual(['x', 'y', 'a', 'b']);
  expect(lettersByPosition(false)).toEqual(['y', 'x', 'b', 'a']);
});
