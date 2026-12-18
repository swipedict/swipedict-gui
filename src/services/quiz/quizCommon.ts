/**
 * Shared by the multiple-choice exercises (listening quiz, story cloze). Free of runtime imports
 * so their rules can be checked with plain Node, without a browser.
 */

/** Answers offered per question: the right one and three others. */
export const OPTIONS_PER_QUESTION = 4;

/** Fisher–Yates on a copy. `random` is injectable so a check can pin the order. */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
    const result = items.slice();
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}

/** The right answer placed among the wrong ones at a random position. */
export function placeAnswer(answer: string, wrong: string[], random: () => number = Math.random): { options: string[]; correctIndex: number } {
    const options = shuffle([answer, ...wrong], random);
    return { options, correctIndex: options.indexOf(answer) };
}
