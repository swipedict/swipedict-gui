import { requestJson } from './openAiChat';

/**
 * Translates one short line for the learner, on demand.
 *
 * Used by the voice conversation: the tutor speaks, and only a line the learner did not catch
 * needs translating — so it is a tap away rather than paid for on every turn.
 *
 * @param from Language names ("Romanian"), not codes.
 * @throws on network, auth or a reply without a translation.
 */
export async function translateLine(apiKey: string, text: string, from: string, to: string): Promise<string> {
    const parsed = await requestJson({
        apiKey,
        // Low: a translation should be the same each time it is asked for.
        temperature: 0.2,
        systemPrompt: 'You translate short spoken lines for a language learner. You reply with JSON only.',
        userPrompt: `Translate this ${from} line into natural, everyday ${to}. Reply as {"translation": "..."}.\n\n${text}`,
    });
    const translation = String(parsed?.translation ?? '').trim();
    if (!translation) throw new Error('OpenAI returned no translation.');
    return translation;
}
