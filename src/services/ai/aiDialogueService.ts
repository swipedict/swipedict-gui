import { requestJson } from './openAiChat';
import { languageName } from './practiceTextUtils';

/**
 * Generates a short practice text — a dialogue or a story — that works the learner's problem
 * words into natural context.
 *
 * The point is retrieval in context: a word met inside a conversation or a story you can follow
 * sticks better than the same word drilled in isolation. Feeds off the same "struggling" set as
 * the practice queue, so it targets exactly what is being forgotten.
 *
 * Opt-in like every AI feature here — nothing runs without a stored OpenAI key.
 */

export type PracticeTextMode = 'dialogue' | 'story';

export interface PracticeTextLine {
    /** Who says it. Dialogue only: a story line is narration and has none. */
    speaker?: string;
    /**
     * The line in the language being learned. Uses of the requested words are wrapped in
     * [[double brackets]]: render it with splitMarkedText, speak it with stripMarkers.
     */
    text: string;
    /** The same line in the learner's own language. */
    translation: string;
}

export interface AiPracticeText {
    mode: PracticeTextMode;
    title: string;
    /** One sentence of scene-setting, so a conversation has somewhere to happen. Empty for a story. */
    setting: string;
    lines: PracticeTextLine[];
    /** Which of the requested words the model actually managed to use. */
    wordsUsed: string[];
}

export interface AiPracticeTextRequest {
    mode: PracticeTextMode;
    /** Headwords in the language being learned, already picked by pickPracticeWords. */
    words: string[];
    sourceLanguage: string;
    targetLanguage: string;
    model?: string;
    /** Varied between regenerations so a second press does not return the same scene. */
    seedHint?: string;
}

/** Rules both kinds of text share: how to use the words, and how to mark them. */
function sharedRules(req: AiPracticeTextRequest): string {
    return `- Use as many of the listed words as you can without forcing them. Inflect them normally; they do not have to appear in dictionary form.
- Keep sentences short enough for a learner to parse.
- In "text", wrap every use of a listed word in double square brackets, exactly as it appears in the sentence, inflected form included — for example [[word]]. Mark nothing else, and never mark the translation.${req.seedHint ? `\n- Make this one different from the usual; try: ${req.seedHint}.` : ''}`;
}

function buildDialoguePrompt(req: AiPracticeTextRequest): string {
    return `Write a short dialogue in ${req.targetLanguage} for someone whose own language is ${req.sourceLanguage}.

Work these words into it naturally: ${req.words.join(', ')}

Rules:
- 6 to 10 exchanges, two speakers with ordinary names.
- Everyday situation, natural spoken register — not a textbook drill.
${sharedRules(req)}

Reply with JSON only:
{
  "title": "a few words naming the scene",
  "setting": "one sentence of context, in ${req.sourceLanguage}",
  "lines": [{"speaker": "name", "text": "the line in ${req.targetLanguage}", "translation": "that line in ${req.sourceLanguage}"}],
  "wordsUsed": ["which of the requested words you actually used, in the form listed above"]
}`;
}

function buildStoryPrompt(req: AiPracticeTextRequest): string {
    return `Write a short story in ${req.targetLanguage} for someone whose own language is ${req.sourceLanguage}.

Build it around these words: ${req.words.join(', ')}

Rules:
- 8 to 12 sentences with a real plot: a situation, something that goes wrong or changes, and an ending.
- One or two characters with ordinary names. Plain narrative language — a story, not a list of example sentences.
- One sentence per line.
${sharedRules(req)}

Reply with JSON only:
{
  "title": "a short title for the story, in ${req.targetLanguage}",
  "lines": [{"text": "one sentence in ${req.targetLanguage}", "translation": "that sentence in ${req.sourceLanguage}"}],
  "wordsUsed": ["which of the requested words you actually used, in the form listed above"]
}`;
}

const SYSTEM_PROMPTS: Record<PracticeTextMode, string> = {
    dialogue: 'You are a language teacher who writes natural dialogue. You reply with JSON only.',
    story: 'You are a language teacher who writes short, simple stories for learners. You reply with JSON only.',
};

/**
 * Asks OpenAI for a dialogue or a story built around the given words.
 * @throws on network failure, auth failure, or a response that is not usable JSON.
 */
export async function generatePracticeText(apiKey: string, req: AiPracticeTextRequest): Promise<AiPracticeText> {
    const named: AiPracticeTextRequest = {
        ...req,
        sourceLanguage: languageName(req.sourceLanguage),
        targetLanguage: languageName(req.targetLanguage),
    };
    const parsed = await requestJson({
        apiKey,
        model: req.model,
        // High: a text should differ between regenerations, unlike a dictionary entry.
        temperature: 0.9,
        systemPrompt: SYSTEM_PROMPTS[req.mode],
        userPrompt: req.mode === 'story' ? buildStoryPrompt(named) : buildDialoguePrompt(named),
    });

    const lines: PracticeTextLine[] = Array.isArray(parsed.lines)
        ? parsed.lines
            .filter((l: any) => l && (l.text || l.translation))
            .map((l: any) => ({
                speaker: req.mode === 'dialogue' ? String(l.speaker ?? '') : undefined,
                text: String(l.text ?? ''),
                translation: String(l.translation ?? ''),
            }))
        : [];

    if (lines.length === 0) throw new Error(`OpenAI returned a ${req.mode} with no lines.`);

    return {
        mode: req.mode,
        title: String(parsed.title ?? ''),
        setting: req.mode === 'dialogue' ? String(parsed.setting ?? '') : '',
        lines,
        wordsUsed: Array.isArray(parsed.wordsUsed) ? parsed.wordsUsed.map((w: any) => String(w)) : [],
    };
}
