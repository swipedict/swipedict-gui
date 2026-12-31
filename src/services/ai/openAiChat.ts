/**
 * Shared transport for the OpenAI chat-completions calls this app makes.
 *
 * The lookup and dialogue services differ only in prompt and temperature; everything around
 * that — endpoint, auth header, JSON mode, error unwrapping, parse guarding — was duplicated
 * line for line. Keeping one copy means a fix to error handling or a model default lands in
 * both, and a third feature costs a prompt rather than another round of boilerplate.
 */

const OPENAI_CHAT_URL = 'https://api.openai.com/v1/chat/completions';

/** Cheap and fast enough for short, structured replies. Overridable per call. */
export const DEFAULT_OPENAI_MODEL = 'gpt-6-luna';

export interface OpenAiJsonRequest {
    apiKey: string;
    systemPrompt: string;
    userPrompt: string;
    /** Higher for generative output, lower where the answer should be stable. */
    temperature: number;
    model?: string;
}

/**
 * Runs a chat completion in JSON mode and returns the parsed object.
 *
 * Callers must still validate the shape: `response_format: json_object` guarantees the reply
 * parses, not that it contains the fields the prompt asked for.
 *
 * @throws with OpenAI's own message where there is one — "Incorrect API key provided" is far
 *         more actionable than a bare status code.
 */
export async function requestJson(req: OpenAiJsonRequest): Promise<any> {
    const response = await fetch(OPENAI_CHAT_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${req.apiKey}`,
        },
        body: JSON.stringify({
            model: req.model || DEFAULT_OPENAI_MODEL,
            response_format: { type: 'json_object' },
            reasoning_effort: 'none', // faster, and the model takes a temperature only without reasoning
            temperature: req.temperature,
            messages: [
                { role: 'system', content: req.systemPrompt },
                { role: 'user', content: req.userPrompt },
            ],
        }),
    });

    if (!response.ok) {
        let detail = `HTTP ${response.status}`;
        try {
            const errorBody = await response.json();
            detail = errorBody?.error?.message || detail;
        } catch { /* keep the status-code fallback */ }
        throw new Error(detail);
    }

    const payload = await response.json();
    const content = payload?.choices?.[0]?.message?.content;
    if (!content) throw new Error('Empty response from OpenAI.');

    try {
        return JSON.parse(content);
    } catch {
        throw new Error('OpenAI returned a response that could not be read.');
    }
}
