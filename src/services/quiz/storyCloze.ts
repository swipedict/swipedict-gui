/**
 * Lückentext from a story: every sentence with a practised word becomes a gap to fill, and the
 * choices are the other practised words of the same story. The story already marks those words
 * with [[double brackets]], in the form the sentence uses ("cinei", not "cina"), so the gaps are
 * exact without any lookup.
 *
 * Free of runtime imports beyond other pure helpers, so it can be checked with plain Node.
 */
import { normalizeHeadword, splitMarkedText } from '../ai/practiceTextUtils';
import { OPTIONS_PER_QUESTION, placeAnswer, shuffle } from './quizCommon';

export interface ClozePart {
    text: string;
    /** `gap` is the asked word; `word` another practised word, shown as in the story. */
    kind: 'text' | 'word' | 'gap';
}

export interface ClozeQuestion {
    /** Which line of the story, for its translation and its audio. */
    lineIndex: number;
    parts: ClozePart[];
    answer: string;
    options: string[];
    correctIndex: number;
}

/**
 * One question per practised word per sentence, in story order. A word used twice in one
 * sentence is one question with both uses blanked, since showing either would give it away.
 *
 * Choices are shown in lower case: a word at the start of a sentence is capitalised, and it
 * would be the only capitalised choice. Fewer than two practised words make no quiz.
 */
export function buildClozeQuestions(lines: readonly { text: string }[], random: () => number = Math.random): ClozeQuestion[] {
    const parsed = lines.map(line => splitMarkedText(line.text));

    const bank = new Set<string>();
    for (const segments of parsed) {
        for (const segment of segments) {
            if (segment.isPracticeWord) {
                const key = normalizeHeadword(segment.text);
                if (key) bank.add(key);
            }
        }
    }
    if (bank.size < 2) return [];

    const questions: ClozeQuestion[] = [];
    parsed.forEach((segments, lineIndex) => {
        const asked = new Set<string>();
        for (const segment of segments) {
            if (!segment.isPracticeWord) continue;
            const answer = normalizeHeadword(segment.text);
            if (!answer || asked.has(answer)) continue;
            asked.add(answer);

            const parts: ClozePart[] = segments.map(s => ({
                text: s.text,
                kind: !s.isPracticeWord ? 'text' : normalizeHeadword(s.text) === answer ? 'gap' : 'word',
            }));
            const wrong = shuffle([...bank].filter(key => key !== answer), random).slice(0, OPTIONS_PER_QUESTION - 1);
            questions.push({ lineIndex, parts, answer, ...placeAnswer(answer, wrong, random) });
        }
    });
    return questions;
}
