/**
 * Builds and plays the spoken material for hands-free review of the words giving you trouble.
 *
 * The point is a session you can run with the screen in your pocket: it reads a word, its
 * translation and a couple of examples, then moves on, and the only interaction needed is a few
 * large buttons. So every clip must resolve when it has actually finished sounding — the
 * fire-and-forget player in `useAudioPlayer` cannot say, which is why this keeps its own
 * element rather than reusing it.
 *
 * Audio sources, in order: the dictionary's own recording where one exists (it beats any
 * browser voice), then the browser's built-in voice. Most words have recordings of one or two of
 * their examples, so those are read first. OpenAI speech used to sit in between for
 * users with a key; its model (tts-1) shuts down on 2027-01-06 and its replacement has no speech
 * endpoint, so it was removed on 2026-12-18. Android and Windows (Microsoft Andrei) both ship a
 * Romanian voice; where none is installed the line is read with the nearest one.
 */

import { MEDIA_BASE_URL } from '@/config';
import { useDictionaryStore } from '@/stores/dictionaryStore';
import { fetchWordDetail } from './wordDetailService';
import { speakTextAsync, cancelSpeech } from './tts';
import { getLanguageCode } from '@/utils/languageUtils';
import { collectExamples, linesToRead, type Clip, type Line, type SpokenPair } from './spokenLines';

/** Ceiling for a clip that never reports its length — longer than any real recording here. */
const STALLED_CLIP_MS = 20000;

export interface WordAudioItem {
    wordId: string;
    /** In the language being learned. */
    headword: string;
    /** In the learner's own language. */
    translation: string;
    /** The word, then all its examples. */
    pairs: SpokenPair[];
    /** What is read without being asked for, in order. */
    lines: Line[];
}

/** One word as the dictionary index knows it, at once: its examples come with `withExamples`. */
export function spokenWord(wordId: string): WordAudioItem | null {
    const entry = useDictionaryStore().masterList.find(w => w.id === wordId);
    if (!entry) return null;

    const sourceLang = entry.sourceLanguage ?? 'de';
    const targetLang = entry.targetLanguage ?? 'ro';
    const pairs: SpokenPair[] = [{
        original: entry.target?.headword ? { text: entry.target.headword, lang: targetLang, audioUrl: entry.target.audioUrl } : undefined,
        translation: entry.source?.headword ? { text: entry.source.headword, lang: sourceLang, audioUrl: entry.source.audioUrl } : undefined,
    }];
    return {
        wordId,
        headword: entry.target?.headword ?? wordId,
        translation: entry.source?.headword ?? '',
        pairs,
        lines: linesToRead(pairs),
    };
}

/**
 * The same word with its examples, which need the detail record: a separate request. If that
 * fails the word stays as it is — a missing example is worth far less than stalling a hands-free
 * session on one bad fetch.
 */
export async function withExamples(word: WordAudioItem, dictionaryPath: string): Promise<WordAudioItem> {
    try {
        const { detail } = await fetchWordDetail(dictionaryPath, word.wordId);
        const pairs = [word.pairs[0], ...collectExamples(detail, detail.sourceLanguage ?? 'de', detail.targetLanguage ?? 'ro')];
        return { ...word, pairs, lines: linesToRead(pairs) };
    } catch (e: any) {
        console.warn(`AudioReview: no examples for ${word.wordId}:`, e?.message);
        return word;
    }
}

export interface ClipPlayer {
    /** Plays one clip. Resolves false when a stop or a newer play superseded it. */
    play(clip: Clip): Promise<boolean>;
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

    async function play(clip: Clip): Promise<boolean> {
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

        await speakTextAsync(clip.text, getLanguageCode(clip.lang) || clip.lang);
        return !superseded();
    }

    return { play, stop };
}
