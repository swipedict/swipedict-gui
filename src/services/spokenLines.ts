/**
 * What the listening mode says about a word, and in which order. No access to the store or the
 * network, so it can be tested on its own; audioReviewService.ts fetches and plays.
 */
import type { WordDetail } from '@/types';

/** How many examples are read without being asked for. Two is enough context without stalling the queue. */
const EXAMPLES_READ = 2;

export interface Clip {
    text: string;
    /** Simple language code ('ro', 'de') — converted to BCP 47 only when speaking. */
    lang: string;
    /** Root-relative path to a recorded file, if there is one. */
    audioUrl?: string;
}

/** The word itself or one of its examples, in both languages. */
export interface SpokenPair {
    /** In the language being learned. */
    original?: Clip;
    /** In the learner's own language. */
    translation?: Clip;
}

export interface Line {
    /** Index in `pairs`. */
    pair: number;
    side: 'original' | 'translation';
}

/** All examples of a word, each once, those with a recording first. */
export function collectExamples(detail: Pick<WordDetail, 'examples' | 'senses' | 'media'>, sourceLang: string, targetLang: string): SpokenPair[] {
    const recordings = new Map(detail.media?.audio?.map(item => [item.path, item.url]));
    // Authors put examples at the top level, inside senses, or both.
    const examples = [
        ...(detail.examples ?? []).map((example, i) => ({ example, path: `examples.${i}` })),
        ...(detail.senses ?? []).flatMap((sense, s) => (sense.examples ?? []).map((example, i) => ({ example, path: `senses.${s}.examples.${i}` }))),
    ];
    const pairs = examples.filter(({ example }) => example?.targetText).map(({ example, path }): SpokenPair => ({
        original: { text: example.targetText, lang: targetLang, audioUrl: recordings.get(`${path}.targetText`) },
        translation: example.sourceText ? { text: example.sourceText, lang: sourceLang, audioUrl: recordings.get(`${path}.sourceText`) } : undefined,
    }));
    const isRecorded = (pair: SpokenPair) => !!pair.original?.audioUrl;
    const sorted = [...pairs.filter(isRecorded), ...pairs.filter(pair => !isRecorded(pair))];
    const texts = sorted.map(pair => pair.original?.text);
    return sorted.filter((_, i) => texts.indexOf(texts[i]) === i);
}

/** The word and its first examples, each followed by its translation. */
export function linesToRead(pairs: SpokenPair[]): Line[] {
    return pairs.slice(0, 1 + EXAMPLES_READ).flatMap((spoken, pair) =>
        (['original', 'translation'] as const).filter(side => spoken[side]).map(side => ({ pair, side })));
}

/** Where reading goes on after a line was asked for: with the one that follows it. */
export function lineAfter(lines: Line[], { pair, side }: Line): number {
    const next = lines.findIndex(line => line.pair > pair || (line.pair === pair && side === 'original' && line.side === 'translation'));
    return next < 0 ? lines.length : next;
}
