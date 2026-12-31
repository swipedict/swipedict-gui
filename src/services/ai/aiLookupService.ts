import { requestJson } from './openAiChat';
import { languageName } from './practiceTextUtils';

/**
 * Optional AI enrichment for the quick-lookup screen.
 *
 * Strictly opt-in: nothing here runs unless the user has stored an OpenAI key, and even then it
 * fires only on an explicit button press. Lookup is keystroke-driven, so firing per input event
 * would mean a paid request per character typed.
 *
 * The key travels straight from the browser to api.openai.com. That is acceptable for a personal,
 * self-hosted app, but it does mean the key is present in the client and should be one the user
 * can revoke cheaply.
 */

export interface AiLookupExample {
    text: string;
    translation: string;
}

export interface AiLookupResult {
    headword: string;
    partOfSpeech?: string;
    /** Grammatical gender, when the word is a noun in a language that marks it. */
    genus?: string;
    translation: string;
    meaning: string;
    examples: AiLookupExample[];
    /** False friends, register, irregular forms — whatever is worth flagging to a learner. */
    notes?: string;
}

export interface AiLookupRequest {
    term: string;
    /** ISO-ish language codes from the dictionary metadata, e.g. 'de' and 'ro'. */
    sourceLanguage: string;
    targetLanguage: string;
    /** Sentence the word was met in, when the user supplied one. Disambiguates homonyms. */
    context?: string;
    model?: string;
}

function buildPrompt(req: AiLookupRequest): string {
    const learner = languageName(req.sourceLanguage);
    const contextLine = req.context?.trim()
        ? `\nThe learner met it in this context, use it to pick the right sense: "${req.context.trim()}"`
        : '';

    return `You are helping someone learning ${languageName(req.targetLanguage)} who speaks ${learner}.
Explain the word or phrase: "${req.term}"${contextLine}

It may be an inflected form — identify the dictionary form. It may be in either language; work out which and translate into the other. Write "meaning" and "notes" in ${learner}.

Reply with JSON only, matching exactly:
{
  "headword": "the dictionary form",
  "partOfSpeech": "noun | verb | adjective | adverb | phrase | ...",
  "genus": "masculine | feminine | neuter, or omit if not a noun",
  "translation": "the equivalent in the other language",
  "meaning": "one plain sentence explaining what it means",
  "examples": [{"text": "a short natural sentence using the word", "translation": "that sentence translated"}],
  "notes": "irregular forms, false friends, register — omit if there is nothing worth saying"
}

Give two examples. Keep everything short enough to read on a phone.`;
}

/**
 * Asks OpenAI to explain a single word or phrase.
 * @throws on network failure, auth failure, or a response that is not usable JSON.
 */
export async function lookupWordWithAi(apiKey: string, req: AiLookupRequest): Promise<AiLookupResult> {
    const parsed = await requestJson({
        apiKey,
        model: req.model,
        // Low: a dictionary entry should read the same every time it is asked for.
        temperature: 0.3,
        systemPrompt: 'You are a precise bilingual dictionary. You reply with JSON only.',
        userPrompt: buildPrompt(req),
    });

    // JSON mode guarantees the reply parses, not that it has the fields we asked for.
    return {
        headword: String(parsed.headword ?? req.term),
        partOfSpeech: parsed.partOfSpeech ? String(parsed.partOfSpeech) : undefined,
        genus: parsed.genus ? String(parsed.genus) : undefined,
        translation: String(parsed.translation ?? ''),
        meaning: String(parsed.meaning ?? ''),
        examples: Array.isArray(parsed.examples)
            ? parsed.examples
                .filter((e: any) => e && (e.text || e.translation))
                .map((e: any) => ({ text: String(e.text ?? ''), translation: String(e.translation ?? '') }))
            : [],
        notes: parsed.notes ? String(parsed.notes) : undefined,
    };
}
