/**
 * Checks an OpenAI key before it is stored.
 *
 * There is no public endpoint for "how much prepaid credit is left": the legacy
 * `/dashboard/billing/credit_grants` route only answers to a dashboard session key, and the
 * Admin API's cost endpoints need an `sk-admin-…` key with org-wide rights — far too much
 * authority to ask a learner to paste into a browser app, and it reports spend rather than
 * remaining balance anyway.
 *
 * So we probe with the smallest possible real completion instead. Unlike `GET /v1/models`,
 * which authenticates but never touches billing, a completion makes OpenAI check quota — which
 * is what separates "key is wrong" from "key is fine but the prepaid balance ran out". At a few
 * tokens on the cheap model the probe costs a small fraction of a cent.
 */

import { DEFAULT_OPENAI_MODEL } from './openAiChat';

const OPENAI_CHAT_URL = 'https://api.openai.com/v1/chat/completions';

export type KeyValidation =
    /** Authenticated and billable — the key is ready to use. */
    | { status: 'ok' }
    /** Authenticated, but the prepaid balance is exhausted. Worth storing; nothing will run. */
    | { status: 'noCredit'; message: string }
    /** Rejected outright: wrong, revoked, or malformed. */
    | { status: 'invalid'; message: string }
    /** Rate limit, outage, offline. Says nothing about the key either way. */
    | { status: 'unknown'; message: string };

export async function validateOpenAiKey(apiKey: string): Promise<KeyValidation> {
    let response: Response;
    try {
        response = await fetch(OPENAI_CHAT_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model: DEFAULT_OPENAI_MODEL,
                reasoning_effort: 'none',
                max_completion_tokens: 16, // with only one the model refuses
                messages: [{ role: 'user', content: 'hi' }],
            }),
        });
    } catch (e: any) {
        // fetch only rejects on network-level failure; an HTTP error still resolves.
        return { status: 'unknown', message: e?.message ?? 'Network error' };
    }

    if (response.ok) return { status: 'ok' };

    let error: any = null;
    try {
        error = (await response.json())?.error ?? null;
    } catch { /* some failures have no JSON body; fall back to the status code */ }
    const message = error?.message || `HTTP ${response.status}`;

    // `insufficient_quota` also arrives as 429, so the code — not the status — decides.
    if (error?.code === 'insufficient_quota' || error?.type === 'insufficient_quota') {
        return { status: 'noCredit', message };
    }
    if (response.status === 401) return { status: 'invalid', message };

    return { status: 'unknown', message };
}
