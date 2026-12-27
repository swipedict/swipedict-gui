/**
 * Hör-Quiz: the learner hears a word in the language being learned and picks its meaning from
 * four. These are the rules — which words a round asks, which wrong answers sit next to the
 * right one, and what an answer does to the card. The view only plays and shows.
 *
 * Free of runtime imports beyond other pure helpers, so it can be checked with plain Node.
 */
import type { SrsData, SrsRating } from '@/types';
import { hardestFirst } from '../srsCards';
import { normalizeHeadword } from '../ai/practiceTextUtils';
import { OPTIONS_PER_QUESTION, placeAnswer, shuffle } from './quizCommon';

export const QUESTIONS_PER_ROUND = 10;

export interface QuizEntry {
    id: string;
    /** What is played: the headword in the language being learned. */
    heard: string;
    /** What is picked: the headword in the learner's own language. */
    meaning: string;
    partOfSpeech?: string;
    tags?: string[];
}

export type QuizCard = Pick<SrsData, 'wordId' | 'state' | 'lapses' | 'easeFactor' | 'memory' | 'nextReviewDate'>;

/**
 * The cards one round asks, in the order it asks them.
 *
 * Priority: the words giving trouble (hardest first), then those due now, then the rest of the
 * reviewed words, then words kept but never reviewed. Cards already asked during this visit go
 * to the back, so "next round" brings new words until there are none left; a round that still
 * has room is topped up with asked ones, in the same priority order. Within the round the order
 * is shuffled, so the hardest word is not always the first.
 */
export function pickRoundCards<T extends QuizCard>(
    cards: readonly T[],
    options: {
        isStruggling: (card: T) => boolean;
        asked: ReadonlySet<string>;
        now: number;
        size?: number;
        random?: () => number;
    },
): T[] {
    const { isStruggling, asked, now, size = QUESTIONS_PER_ROUND, random = Math.random } = options;
    const struggling: T[] = [];
    const due: T[] = [];
    const reviewed: T[] = [];
    const unseen: T[] = [];
    for (const card of cards) {
        if (card.state === 'new') unseen.push(card);
        else if (isStruggling(card)) struggling.push(card);
        else if (card.nextReviewDate <= now) due.push(card);
        else reviewed.push(card);
    }
    struggling.sort(hardestFirst);
    const ordered = [...struggling, ...shuffle(due, random), ...shuffle(reviewed, random), ...shuffle(unseen, random)];

    const pick = ordered.filter(card => !asked.has(card.wordId)).slice(0, size);
    if (pick.length < size) {
        pick.push(...ordered.filter(card => asked.has(card.wordId)).slice(0, size - pick.length));
    }
    return shuffle(pick, random);
}

/**
 * Wrong answers for one question, as close to the right one as the dictionary allows: same part
 * of speech and a shared topic first, then the same part of speech, then anything. A verb among
 * three nouns would give itself away.
 *
 * Never offered: another meaning of a word that sounds the same. The learner only hears the
 * word, so if two entries share it (Romanian "că" is both "da" and "dass"), both are right.
 */
export function pickDistractors(
    word: QuizEntry,
    pool: readonly QuizEntry[],
    count: number = OPTIONS_PER_QUESTION - 1,
    random: () => number = Math.random,
): string[] {
    const heardKey = normalizeHeadword(word.heard);
    const rightMeanings = new Set([normalizeHeadword(word.meaning)]);
    for (const entry of pool) {
        if (normalizeHeadword(entry.heard) === heardKey) rightMeanings.add(normalizeHeadword(entry.meaning));
    }

    const topics = new Set((word.tags ?? []).filter(tag => tag.startsWith('topic:')));
    const tiers: QuizEntry[][] = [[], [], []];
    for (const entry of pool) {
        if (entry.id === word.id) continue;
        const meaningKey = normalizeHeadword(entry.meaning);
        if (!meaningKey || rightMeanings.has(meaningKey) || normalizeHeadword(entry.heard) === heardKey) continue;
        const samePartOfSpeech = !!word.partOfSpeech && entry.partOfSpeech === word.partOfSpeech;
        const sharesTopic = (entry.tags ?? []).some(tag => topics.has(tag));
        tiers[samePartOfSpeech && sharesTopic ? 0 : samePartOfSpeech ? 1 : 2].push(entry);
    }

    const chosen: string[] = [];
    const seen = new Set<string>();
    for (const tier of tiers) {
        for (const entry of shuffle(tier, random)) {
            if (chosen.length >= count) return chosen;
            const key = normalizeHeadword(entry.meaning);
            if (seen.has(key)) continue;
            seen.add(key);
            chosen.push(entry.meaning.trim());
        }
    }
    return chosen;
}

export function buildOptions(word: QuizEntry, pool: readonly QuizEntry[], random: () => number = Math.random) {
    return placeAnswer(word.meaning.trim(), pickDistractors(word, pool, OPTIONS_PER_QUESTION - 1, random), random);
}

/**
 * What an answer does to the card, or null for nothing.
 *
 * Wrong: "again", so the word comes back into review soon — not recognising a word by ear
 * means not knowing it yet. Right: counts as the review only when the card is due; otherwise
 * the quiz would push words out to long intervals ahead of schedule. Never-reviewed cards are
 * left alone: answering would spend the day's new-card quota on a word the learner has not met.
 */
export function ratingForAnswer(card: QuizCard, correct: boolean, now: number): SrsRating | null {
    if (card.state === 'new') return null;
    if (!correct) return 'again';
    return card.nextReviewDate <= now ? 'good' : null;
}
