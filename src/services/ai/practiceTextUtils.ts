/**
 * Pure helpers behind the AI practice texts (dialogue and story): which words go in, and how
 * the marked-up reply is shown and spoken.
 *
 * Kept free of runtime imports so the logic can be checked without a browser or an API key.
 */

/** Upper bound on words per text. Past roughly this many the model starts stuffing them in
 *  and the result reads like a word list wearing a costume, which defeats the purpose. */
export const MAX_PRACTICE_WORDS = 10;

/**
 * Most words of one part of speech a single text may take, while others are waiting.
 *
 * Without it the selection mirrors whatever is hardest, and that clusters: a learner stuck on
 * conjunctions got ten conjunctions and nothing for them to connect — a grammar drill, not a
 * story. Three still puts the hard category front and centre.
 */
export const MAX_PER_PART_OF_SPEECH = 3;

export interface PracticeWordCandidate {
    /** Headword in the language being learned. */
    headword: string;
    /** From the dictionary index. Missing or empty means unknown, which is never capped. */
    partOfSpeech?: string;
}

/**
 * Normalises a headword for comparison: case, Unicode form, and the Romanian cedilla letters
 * (ş ţ) that older text — and language models — still use in place of the comma-below ones
 * (ș ț). Without the last step "aşa" and "așa" count as two different words.
 */
export function normalizeHeadword(headword: string): string {
    return headword
        .normalize('NFC')
        .replace(/ş/g, 'ș').replace(/Ş/g, 'Ș')
        .replace(/ţ/g, 'ț').replace(/Ţ/g, 'Ț')
        .trim()
        .toLowerCase();
}

/**
 * Picks the words a practice text is built around.
 *
 * @param candidates Hardest first. Several dictionary entries often share one headword in the
 *        learned language (German "da" and "dass" are both Romanian "că"); for the text that is
 *        one word, so only its first — hardest — occurrence counts.
 * @returns Up to `max` distinct headwords, in candidate order. Each part of speech gets at most
 *          `maxPerPartOfSpeech` of them on the first pass; if that leaves slots empty because
 *          the hard words are all of one kind, the skipped ones fill them, hardest first.
 */
export function pickPracticeWords(
    candidates: PracticeWordCandidate[],
    max: number = MAX_PRACTICE_WORDS,
    maxPerPartOfSpeech: number = MAX_PER_PART_OF_SPEECH,
): string[] {
    const seen = new Set<string>();
    const distinct: PracticeWordCandidate[] = [];
    for (const candidate of candidates) {
        const key = normalizeHeadword(candidate.headword ?? '');
        if (!key || seen.has(key)) continue;
        seen.add(key);
        distinct.push(candidate);
    }

    const chosen = new Set<number>();
    const perPartOfSpeech = new Map<string, number>();
    for (let i = 0; i < distinct.length && chosen.size < max; i++) {
        const pos = distinct[i].partOfSpeech?.trim().toLowerCase();
        if (pos) {
            const count = perPartOfSpeech.get(pos) ?? 0;
            if (count >= maxPerPartOfSpeech) continue;
            perPartOfSpeech.set(pos, count + 1);
        }
        chosen.add(i);
    }
    for (let i = 0; i < distinct.length && chosen.size < max; i++) {
        chosen.add(i);
    }

    return [...chosen].sort((a, b) => a - b).map(i => distinct[i].headword.trim());
}

/**
 * The dictionary hands over codes ("ro", "de"), and "write a story in ro" is a weaker
 * instruction than "write a story in Romanian". Falls back to the code if it is not one.
 */
export function languageName(code: string): string {
    try {
        return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code;
    } catch {
        return code;
    }
}

/** One run of a marked-up line: either ordinary text or a use of a practised word. */
export interface MarkedSegment {
    text: string;
    isPracticeWord: boolean;
}

const MARKED_WORD = /\[\[(.+?)\]\]/g;
const STRAY_BRACKETS = /\[\[|\]\]/g;

/**
 * Splits a line the model marked up — practised words wrapped in [[double brackets]] — into
 * segments for rendering. Rendered as text nodes, never as HTML: the content comes from a model.
 * Brackets the model left unpaired are dropped rather than shown.
 */
export function splitMarkedText(text: string): MarkedSegment[] {
    const segments: MarkedSegment[] = [];
    let last = 0;
    for (const match of text.matchAll(MARKED_WORD)) {
        const index = match.index ?? 0;
        if (index > last) segments.push({ text: text.slice(last, index).replace(STRAY_BRACKETS, ''), isPracticeWord: false });
        segments.push({ text: match[1], isPracticeWord: true });
        last = index + match[0].length;
    }
    if (last < text.length) segments.push({ text: text.slice(last).replace(STRAY_BRACKETS, ''), isPracticeWord: false });
    return segments.filter(segment => segment.text.length > 0);
}

/**
 * The line as it should be read aloud. Speech synthesis is billed and cached by exact text, so
 * markers left in would be both spoken and part of the cache key.
 */
export function stripMarkers(text: string): string {
    return text.replace(STRAY_BRACKETS, '');
}
