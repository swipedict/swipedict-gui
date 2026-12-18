/**
 * Stories made at home from a "makeStory" mail.
 *
 * The app never writes them: it opens a prefilled mail to the dictionary's mailbox, the
 * owner's PC answers it (swipedict-prv-infra stories/make-stories.js) and uploads the story to
 * /stories/<id>/ on this server. The reply mail links to /story/<id>, which StoryView renders.
 * The id is random and unlisted, so a story is only reachable through its link.
 */
import { MAX_PRACTICE_WORDS } from '@/services/ai/practiceTextUtils';

export interface StoryLine {
    /** Sentence in the language being learned; practised words wrapped in [[double brackets]]. */
    text: string;
    translation: string;
    /** File name of this sentence's clip, next to story.json. */
    audio: string;
}

export interface Story {
    id: string;
    createdAt: string;
    dictionaryPath: string;
    sourceLanguage: string;
    targetLanguage: string;
    title: string;
    titleTranslation?: string;
    /** The words the mail asked for. */
    words: string[];
    lines: StoryLine[];
}

/** What the learning summary lists, so a story stays reachable without its mail. */
export interface SavedStory {
    id: string;
    title: string;
    titleTranslation?: string;
    createdAt: string;
    dictionaryPath: string;
}

/** Same-origin on the server; the dev server proxies /stories/ to app.swipedict.com. */
const storyBase = (id: string) => `/stories/${encodeURIComponent(id)}/`;

export const storyAudioUrl = (id: string, file: string) => storyBase(id) + encodeURIComponent(file);

export class StoryNotFoundError extends Error {}

export async function fetchStory(id: string): Promise<Story> {
    const response = await fetch(storyBase(id) + 'story.json', { cache: 'no-cache' });
    // A missing file falls through to the app's index.html, so "not JSON" means "not there".
    const isJson = response.headers.get('content-type')?.includes('json');
    if (response.status === 404 || (response.ok && !isJson)) throw new StoryNotFoundError(id);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const story = await response.json() as Story;
    if (!Array.isArray(story?.lines) || story.lines.length === 0) throw new Error('story.json has no lines');
    return story;
}

// --- Stories opened on this device ---
const SAVED_KEY = 'swipedict-stories';
const MAX_SAVED = 30;

export function listSavedStories(dictionaryPath?: string): SavedStory[] {
    try {
        const all = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]') as SavedStory[];
        return dictionaryPath ? all.filter(s => s.dictionaryPath === dictionaryPath) : all;
    } catch {
        return [];
    }
}

export function rememberStory(story: Story): void {
    const entry: SavedStory = {
        id: story.id,
        title: story.title,
        titleTranslation: story.titleTranslation,
        createdAt: story.createdAt,
        dictionaryPath: story.dictionaryPath,
    };
    const rest = listSavedStories().filter(s => s.id !== story.id);
    const next = [entry, ...rest]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, MAX_SAVED);
    localStorage.setItem(SAVED_KEY, JSON.stringify(next));
}

/** One mailbox for every dictionary; the owner's PC answers it (swipedict-prv-infra/stories). */
export const STORY_MAIL_ADDRESS = 'story@swipedict.com';

/**
 * The request mail: subject "makeStory <dictionary>", one word per line and nothing else — the
 * PC reads every line up to a signature as a word. The dictionary in the subject decides the
 * language of the translation and of the reply.
 */
export function buildStoryMailto(dictionaryPath: string, words: string[]): string {
    const subject = encodeURIComponent(`makeStory ${dictionaryPath}`);
    const body = words.slice(0, MAX_PRACTICE_WORDS).join('\r\n');
    return `mailto:${STORY_MAIL_ADDRESS}?subject=${subject}&body=${encodeURIComponent(body)}`;
}
