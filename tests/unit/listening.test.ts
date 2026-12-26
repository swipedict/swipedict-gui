import { expect, it } from 'vitest';
import { collectExamples, lineAfter, linesToRead, type SpokenPair } from '@/services/spokenLines';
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

it('reads the word and two examples, and goes on after a line asked for', () => {
  const clip = (text: string) => ({ text, lang: 'ro' });
  const pairs: SpokenPair[] = Array.from({ length: 5 }, (_, i) => ({ original: clip(`o${i}`), translation: i === 1 ? undefined : clip(`t${i}`) }));
  const lines = linesToRead(pairs);
  expect(lines.map(({ pair, side }) => `${side[0]}${pair}`)).toEqual(['o0', 't0', 'o1', 'o2', 't2']);
  expect(lineAfter(lines, { pair: 0, side: 'original' })).toBe(1);
  expect(lineAfter(lines, { pair: 1, side: 'original' })).toBe(3);
  expect(lineAfter(lines, { pair: 2, side: 'translation' })).toBe(5); // the next word
  expect(lineAfter(lines, { pair: 4, side: 'original' })).toBe(5);
});

it('knows where the letters lie', () => {
  expect(lettersByPosition(true)).toEqual(['x', 'y', 'a', 'b']);
  expect(lettersByPosition(false)).toEqual(['y', 'x', 'b', 'a']);
});
