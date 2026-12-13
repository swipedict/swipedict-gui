/**
 * Builds and plays the spoken material for hands-free review of the words giving you trouble.
 *
 * The point is a session you can run with the screen in your pocket: it reads a word, its
 * translation and a couple of examples, then moves on, and the only interaction needed is four
 * large buttons. So every clip must resolve when it has actually finished sounding — the
 * fire-and-forget player in `useAudioPlayer` cannot say, which is why this keeps its own
 * element rather than reusing it.
 *
 * Audio sources, in order: the dictionary's own recording where one exists (headwords only —
 * 8500 of them, and a real voice beats any synthesis), then OpenAI speech when a key is stored,
 * then the browser's built-in voice. The last of those is free but frequently absent for
 * Romanian, which is what makes the middle one worth paying for.
 */

import { MEDIA_BASE_URL } from '@/config';
import { useDictionaryStore } from '@/stores/dictionaryStore';
import { fetchWordDetail } from './wordDetailService';
import { getSpokenAudio } from './ai/openAiTts';
import { speakTextAsync, cancelSpeech } from './tts';
import { getLanguageCode } from '@/utils/languageUtils';
import type { Example } from '@/types';

/** How many examples to read per word. Two is enough context without stalling the queue. */
export const EXAMPLES_PER_WORD = 2;

/** Ceiling for a clip that never reports its length — longer than any real recording here. */
const STALLED_CLIP_MS = 20000;

export type ClipRole = 'headword' | 'translation' | 'example' | 'exampleTranslation';

export interface Clip {
    role: ClipRole;
    text: string;
    /** Simple language code ('ro', 'de') — converted to BCP 47 only when speaking. */
    lang: string;
    /** Root-relative path to a recorded file. Headwords only; examples are always synthesised. */
    audioUrl?: string;
}

export interface WordAudioItem {
    wordId: string;
    /** In the language being learned. */
    headword: string;
    /** In the learner's own language. */
    translation: string;
    clips: Clip[];
}

function collectExamples(detail: { examples?: Example[]; senses?: { examples: Example[] }[] }): Example[] {
    // Authors put examples either at the top level or inside senses; take whichever exists.
    const fromSenses = detail.senses?.flatMap(s => s.examples ?? []) ?? [];
    return [...(detail.examples ?? []), ...fromSenses].filter(e => e?.targetText || e?.sourceText);
}

/**
 * Assembles everything to be said for one word.
 *
 * Examples need the detail record, which is a separate request. If that fails the word is still
 * returned with its headword and translation — a missing example is worth far less than
 * stalling a hands-free session on one bad fetch.
 */
export async function buildWordAudio(
    dictionaryPath: string,
    wordId: string,
    signal?: AbortSignal,
): Promise<WordAudioItem | null> {
    const store = useDictionaryStore();
    const entry = store.masterList.find(w => w.id === wordId);
    if (!entry) return null;

    const [sourceLang, targetLang] = [
        entry.sourceLanguage ?? 'de',
        entry.targetLanguage ?? 'ro',
    ];

    const clips: Clip[] = [];
    if (entry.target?.headword) {
        clips.push({ role: 'headword', text: entry.target.headword, lang: targetLang, audioUrl: entry.target.audioUrl });
    }
    if (entry.source?.headword) {
        clips.push({ role: 'translation', text: entry.source.headword, lang: sourceLang });
    }

    try {
        const { detail } = await fetchWordDetail(dictionaryPath, wordId, signal);
        for (const example of collectExamples(detail).slice(0, EXAMPLES_PER_WORD)) {
            if (example.targetText) clips.push({ role: 'example', text: example.targetText, lang: targetLang });
            if (example.sourceText) clips.push({ role: 'exampleTranslation', text: example.sourceText, lang: sourceLang });
        }
    } catch (e: any) {
        if (e?.name !== 'AbortError') console.warn(`AudioReview: no examples for ${wordId}:`, e?.message);
    }

    return {
        wordId,
        headword: entry.target?.headword ?? wordId,
        translation: entry.source?.headword ?? '',
        clips,
    };
}

export interface ClipPlayer {
    /** Plays one clip. Resolves false when a stop or a newer play superseded it. */
    play(clip: Clip, apiKey?: string): Promise<boolean>;
    /** Silences whatever is sounding and invalidates any play still in flight. */
    stop(): void;
}

export function createClipPlayer(): ClipPlayer {
    let audioEl: HTMLAudioElement | null = null;
    let token = 0;

    function stop() {
        token++;
        cancelSpeech();
        if (audioEl) {
            audioEl.pause();
            if (audioEl.src.startsWith('blob:')) URL.revokeObjectURL(audioEl.src);
            audioEl = null;
        }
    }

    /** Resolves when the element stops sounding. Rejects only so the caller can try the next source. */
    function playElement(url: string, revokeWhenDone: boolean): Promise<void> {
        return new Promise<void>((resolve, reject) => {
            const el = new Audio(url);
            audioEl = el;
            let settled = false;
            let watchdog = 0;

            const done = (ok: boolean) => {
                if (settled) return;
                settled = true;
                clearTimeout(watchdog);
                if (audioEl === el) {
                    if (revokeWhenDone) URL.revokeObjectURL(url);
                    audioEl = null;
                }
                ok ? resolve() : reject(new Error('playback failed'));
            };

            el.addEventListener('ended', () => done(true), { once: true });
            el.addEventListener('error', () => done(false), { once: true });
            // A stalled stream fires neither, and this queue is meant to run unattended. Once the
            // real length is known the cap tightens to it; until then a flat ceiling applies.
            el.addEventListener('loadedmetadata', () => {
                if (settled || !isFinite(el.duration)) return;
                clearTimeout(watchdog);
                watchdog = window.setTimeout(() => done(true), (el.duration + 2) * 1000);
            }, { once: true });
            watchdog = window.setTimeout(() => done(false), STALLED_CLIP_MS);

            el.play().catch(() => done(false));
        });
    }

    async function play(clip: Clip, apiKey?: string): Promise<boolean> {
        stop();
        const mine = token;
        const superseded = () => mine !== token;

        if (clip.audioUrl) {
            try {
                await playElement(`${MEDIA_BASE_URL}${clip.audioUrl}`, false);
                return !superseded();
            } catch {
                if (superseded()) return false;
                // Fall through: a missing recording is common enough to be routine.
            }
        }

        if (apiKey) {
            try {
                const blob = await getSpokenAudio(apiKey, clip.text);
                if (superseded()) return false;
                await playElement(URL.createObjectURL(blob), true);
                return !superseded();
            } catch (e: any) {
                if (superseded()) return false;
                console.warn(`AudioReview: OpenAI speech failed, using the browser voice:`, e?.message);
            }
        }

        await speakTextAsync(clip.text, getLanguageCode(clip.lang) || clip.lang);
        return !superseded();
    }

    return { play, stop };
}
