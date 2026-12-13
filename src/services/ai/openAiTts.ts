/**
 * Spoken audio for AI-generated text, via OpenAI's speech endpoint.
 *
 * This exists for the dialogue generator specifically. Dictionary headwords already ship with
 * 8500 real recordings, which beat any synthesis; generated dialogue lines have none, and the
 * Web Speech fallback in `tts.ts` is close to useless for Romanian — Windows usually has no
 * Romanian voice installed at all, so `findBestVoice` returns null and the line gets read out
 * in a German accent.
 *
 * Billing is per character, so every synthesised clip is cached in IndexedDB keyed by exactly
 * what determined it: model, voice and the text itself. Replaying a dialogue, reopening it, or
 * hitting "play all" after playing single lines all cost nothing the second time. Without that
 * cache a learner who replays a dialogue five times pays for it five times.
 */

import { db, type TtsCacheEntry } from '@/services/db';

const OPENAI_SPEECH_URL = 'https://api.openai.com/v1/audio/speech';

/** Cheapest of the speech models and more than good enough for practice material. */
export const DEFAULT_TTS_MODEL = 'tts-1';
export const DEFAULT_TTS_VOICE = 'alloy';

/** Beyond this the text is almost certainly not a dialogue line, and the bill scales with length. */
const MAX_TTS_CHARS = 800;

export interface TtsOptions {
    model?: string;
    voice?: string;
}

/**
 * Cache key. Plain rather than hashed: the text is short, and a readable key makes the cache
 * inspectable in devtools when a clip sounds wrong.
 */
function cacheKey(text: string, model: string, voice: string): string {
    return `${model}:${voice}:${text}`;
}

async function synthesize(apiKey: string, text: string, model: string, voice: string): Promise<Blob> {
    const response = await fetch(OPENAI_SPEECH_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model, voice, input: text, response_format: 'mp3' }),
    });

    if (!response.ok) {
        // Unlike the chat endpoint this one returns audio on success, so a JSON body means failure.
        let detail = `HTTP ${response.status}`;
        try {
            detail = (await response.json())?.error?.message || detail;
        } catch { /* keep the status-code fallback */ }
        throw new Error(detail);
    }

    const blob = await response.blob();
    if (blob.size === 0) throw new Error('OpenAI returned empty audio.');
    return blob;
}

/**
 * Returns spoken audio for `text`, synthesising it only if this exact text has not been spoken
 * by this model and voice before.
 *
 * @throws on an empty or over-long text, and on any network or API failure.
 */
export async function getSpokenAudio(apiKey: string, text: string, options: TtsOptions = {}): Promise<Blob> {
    const trimmed = text.trim();
    if (!trimmed) throw new Error('Nothing to speak.');
    if (trimmed.length > MAX_TTS_CHARS) throw new Error(`Text is too long to speak (${trimmed.length} characters).`);

    const model = options.model ?? DEFAULT_TTS_MODEL;
    const voice = options.voice ?? DEFAULT_TTS_VOICE;
    const id = cacheKey(trimmed, model, voice);

    const cached = await db.ttsCache.get(id);
    if (cached) return cached.audio;

    const audio = await synthesize(apiKey, trimmed, model, voice);
    const entry: TtsCacheEntry = { id, audio, bytes: audio.size, createdAt: Date.now() };
    // A failed write only costs a re-synthesis later, so it must not break playback.
    await db.ttsCache.put(entry).catch(err => console.warn('TTS cache write failed:', err));
    return audio;
}

/** True when this text is already paid for — lets the UI avoid warning about cost needlessly. */
export async function isSpokenAudioCached(text: string, options: TtsOptions = {}): Promise<boolean> {
    const id = cacheKey(text.trim(), options.model ?? DEFAULT_TTS_MODEL, options.voice ?? DEFAULT_TTS_VOICE);
    return (await db.ttsCache.get(id)) !== undefined;
}

export async function clearTtsCache(): Promise<void> {
    await db.ttsCache.clear();
}
