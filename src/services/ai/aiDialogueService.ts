import { requestJson } from './openAiChat';

/**
 * Generates a short dialogue that works the learner's problem words into natural context.
 *
 * The point is retrieval in context: a word met inside a conversation you can follow sticks
 * better than the same word drilled in isolation. Feeds off the same "struggling" set as the
 * practice queue, so it targets exactly what is being forgotten.
 *
 * Opt-in like every AI feature here — nothing runs without a stored OpenAI key.
 */

/**
 * Upper bound on words per dialogue. Past roughly this many the model starts stuffing them in
 * and the result reads like a word list wearing a costume, which defeats the purpose.
 */
export const MAX_DIALOGUE_WORDS = 10;

export interface DialogueLine {
    speaker: string;
    /** The line in the language being learned. */
    text: string;
    /** The same line in the learner's own language. */
    translation: string;
}

export interface AiDialogue {
    title: string;
    /** One sentence of scene-setting, so the conversation has somewhere to happen. */
    setting: string;
    lines: DialogueLine[];
    /** Which of the requested words the model actually managed to use. */
    wordsUsed: string[];
}

export interface AiDialogueRequest {
    /** Headwords in the language being learned. Trimmed to MAX_DIALOGUE_WORDS by the caller. */
    words: string[];
    sourceLanguage: string;
    targetLanguage: string;
    model?: string;
    /** Varied between regenerations so a second press does not return the same scene. */
    seedHint?: string;
}

function buildPrompt(req: AiDialogueRequest): string {
    const seedLine = req.seedHint ? `\nMake this one different from a typical scene; try: ${req.seedHint}.` : '';

    return `Write a short dialogue in ${req.targetLanguage} for someone whose own language is ${req.sourceLanguage}.

Work these words into it naturally: ${req.words.join(', ')}

Rules:
- 6 to 10 exchanges, two speakers with ordinary names.
- Everyday situation, natural spoken register — not a textbook drill.
- Use as many of the listed words as you can without forcing them. Inflect them normally; they do not have to appear in dictionary form.
- Keep sentences short enough for a learner to parse.${seedLine}

Reply with JSON only:
{
  "title": "a few words naming the scene",
  "setting": "one sentence of context, in ${req.sourceLanguage}",
  "lines": [{"speaker": "name", "text": "the line in ${req.targetLanguage}", "translation": "that line in ${req.sourceLanguage}"}],
  "wordsUsed": ["which of the requested words you actually used"]
}`;
}

/**
 * Asks OpenAI for a dialogue built around the given words.
 * @throws on network failure, auth failure, or a response that is not usable JSON.
 */
export async function generateDialogue(apiKey: string, req: AiDialogueRequest): Promise<AiDialogue> {
    const parsed = await requestJson({
        apiKey,
        model: req.model,
        // High: a dialogue should differ between regenerations, unlike a dictionary entry.
        temperature: 0.9,
        systemPrompt: 'You are a language teacher who writes natural dialogue. You reply with JSON only.',
        userPrompt: buildPrompt(req),
    });

    const lines: DialogueLine[] = Array.isArray(parsed.lines)
        ? parsed.lines
            .filter((l: any) => l && (l.text || l.translation))
            .map((l: any) => ({
                speaker: String(l.speaker ?? ''),
                text: String(l.text ?? ''),
                translation: String(l.translation ?? ''),
            }))
        : [];

    if (lines.length === 0) throw new Error('OpenAI returned a dialogue with no lines.');

    return {
        title: String(parsed.title ?? ''),
        setting: String(parsed.setting ?? ''),
        lines,
        wordsUsed: Array.isArray(parsed.wordsUsed) ? parsed.wordsUsed.map((w: any) => String(w)) : [],
    };
}
