// --- Core Data Structures ---
export type GrammaticalGenus = 'masculine' | 'feminine' | 'neuter' | string;

export interface IndexEntry {
    id: string;
    filename: string;
    part_of_speech: string;
    contentVersion: number;
    tags: string[];
    /** Present on detail records; index entries fall back to the dictionary's `type`. */
    sourceLanguage?: string;
    targetLanguage?: string;
    source: {
        headword: string;
        pronunciation?: string;
        genus?: GrammaticalGenus;
        /** Root-relative audio path. Set where the pair package has its own recordings (ms-de-ro). */
        audioUrl?: string;
    };
    target: {
        headword: string;
        pronunciation?: string;
        genus?: GrammaticalGenus;
        headword_definite?: string;
        audioUrl?: string;
    };
}

export interface WordEntry extends IndexEntry {
    metadata: {
        state: 'NONE' | 'KEEP' | 'IGNORED';
        dictionaryPath?: string;
    };
    normalizedSearch?: string;
}

// --- Detail View & Dictionary Content Types ---
export interface WordSideContent {
    lang: string;
    headword: string;
    headword_definite?: string;
    genus?: GrammaticalGenus;
    definition?: string;
    pronunciation?: string;
    etymology?: { explanation: TextPair; source: string; };
    additional?: string;
}

export interface Sense {
    gloss: string;
    explanation: TextPair;
    examples: Example[];
}

export interface TextPair {
    sourceText: string;
    targetText: string;
    id?: string;
}

export interface Example extends TextPair {
    label?: string;
}

export interface LearningTip {
    lang: string;
    text: string;
}

export interface RelatedAntonym {
    whyRelated?: string;
    sourceText: string;
    targetText: string;
}

export interface AudioManifestItem {
    type: 'headword' | 'example' | 'related' | 'antonym' | 'etymology';
    lang: string;
    url: string;
    path?: string;
}

export interface WordDetail {
    id: string;
    metadata: { author?: string; source?: string; contentVersion?: number; schemaVersion?: string; };
    sourceLanguage: string;
    targetLanguage: string;
    tags?: string[];
    part_of_speech?: string;
    source: WordSideContent;
    target: WordSideContent;
    senses?: Sense[];
    relatedWords?: RelatedAntonym[];
    antonyms?: RelatedAntonym[];
    examples?: Example[];
    learningTips?: LearningTip[];
    media?: { images?: string[]; audio?: AudioManifestItem[]; };
}

// --- Global Index & Dictionary Metadata ---
export interface DictionaryMeta {
    dictId: string;
    author: string;
    message: string;
    type: string;
    path: string;
    version: string;
    buildVersion?: string;
    /** Changes with any word, text or clip; lastUpdate with every release. */
    contentHash?: string;
    lastUpdate: number;
    schemaVersion: string;
    feedback?: string;
    audioFiles?: number;
    origin?: { text: string; source?: string; };
}

export interface GlobalIndex {
    serverInfo?: string;
    generatedAt: number;
    dictionaries: DictionaryMeta[];
}
// --- Dictionary index file (index-<dictId>.json as published by the build pipeline) ---

/** The `metadata` block of a published dictionary index. */
export interface DictionaryIndexFileMetadata {
    dictId: string;
    path: string;
    message: string;
    contentHash?: string;
    lastUpdate: number;
    sourceLanguage: string;
    targetLanguage: string;
    author?: string;
    version?: string;
    schemaVersion?: string;
    feedback?: string;
    type?: string;
}

/** A whole dictionary index file: metadata plus every word's index entry. */
export interface DictionaryIndexContent {
    metadata: DictionaryIndexFileMetadata;
    entries: IndexEntry[];
}

/**
 * Tags split into `category:value` pairs (keyed by category) and bare tags.
 * Built from the master list; Maps/Sets because lookup is the only access pattern.
 */
export interface CategorizedTags {
    categories: Map<string, Set<string>>;
    simpleTags: Set<string>;
}

/** Browse-list filter for whether a word is already in the SRS deck. */
export type SrsFilterMode = 'all' | 'in_srs' | 'not_in_srs';

/**
 * A WordEntry decorated with the user's own media for that word. ManagedWordCard builds this
 * and passes it down to the card faces, which read `mediaData` — modelling it explicitly keeps
 * that contract checked instead of relying on the shape happening to be there at runtime.
 */
export interface WordEntryWithMedia extends WordEntry {
    mediaData?: Partial<import('./components').WordMediaData> | null;
}
