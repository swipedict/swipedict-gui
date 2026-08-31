export interface WordMediaData {
    /** Primary key — the same globally-unique wordId the SRS record uses. */
    wordId: string;
    /** Descriptive only, never part of the identity. */
    dictionaryPath: string;
    drawingDataUrl?: string;
    imageDataUrl?: string;
    userAudioDataUrl?: string;
    userTextNote?: string;
    lastUpdated: number;
}

export interface ImageThumbnail {
    id: string;
    thumbnailDataUrl: string;
}

export type NotificationPayload = {
    message: string;
    type: 'success' | 'error' | 'info';
    duration?: number;
};

export type EventPayloads = {
    'show-notification': NotificationPayload;
};

export interface HandwritingCanvasInstance {
    exportDrawing: () => string;
    clearCanvas: () => void;
}

export interface AudioRecorderInstance {
    getAudioDataUrl: () => Promise<string | null>;
    clearRecording: () => void;
}
// --- Anki export ---

/** One row of the Anki deck. Media fields hold filenames inside the exported zip. */
export interface AnkiExportWord {
    wordId: string;
    sourceHeadword: string;
    targetHeadword: string;
    imageFilename?: string;
    drawingFilename?: string;
    audioFilename?: string;
    userTextNote?: string;
}

/** Everything generateAnkiZip needs: the rows, the media blobs, and any partial-failure note. */
export interface AnkiExportPayload {
    user: { userName: string | null; locale?: string };
    dictionary: import('./dictionary').DictionaryMeta;
    words: AnkiExportWord[];
    mediaFiles: Map<string, Blob>;
    error?: string;
}
