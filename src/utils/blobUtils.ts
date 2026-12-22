/** First bytes of the formats the app stores: pictures, drawings and recordings. */
const SIGNATURES: ReadonlyArray<[offset: number, bytes: string, mimeType: string]> = [
    [0, '\x89PNG', 'image/png'],
    [0, '\xff\xd8\xff', 'image/jpeg'],
    [0, 'GIF8', 'image/gif'],
    [8, 'WEBP', 'image/webp'],
    [8, 'WAVE', 'audio/wav'],
    [0, 'OggS', 'audio/ogg'],
    [0, '\x1aE\xdf\xa3', 'audio/webm'],
    [4, 'ftyp', 'audio/mp4'],
    [0, 'ID3', 'audio/mpeg'],
    [0, '\xff\xfb', 'audio/mpeg'],
    [0, '<svg', 'image/svg+xml'],
];

/** The type a file's content shows, or null. A zip keeps names but no types. */
export function detectMimeType(bytes: Uint8Array): string | null {
    const start = String.fromCharCode(...bytes.subarray(0, 16));
    return SIGNATURES.find(([offset, signature]) => start.startsWith(signature, offset))?.[2] ?? null;
}

/**
 * Converts a Data URL string into a Blob object and extracts the file extension.
 *
 * @param dataUrl The Data URL string (e.g., "data:image/png;base64,...").
 * @returns An object containing the Blob and the inferred file extension, or null if conversion fails.
 */
export function dataUrlToBlob(dataUrl: string): { blob: Blob; extension: string; mimeType: string } | null {
    try {
        const parts = dataUrl.split(',');
        if (parts.length !== 2) {
            console.error("Invalid Data URL format (missing comma).");
            return null;
        }

        const metaPart = parts[0];
        const base64Data = parts[1];

        const metaMatch = metaPart.match(/^data:(.+?)(;base64)?$/);
        if (!metaMatch || !metaMatch[1]) {
            console.error("Invalid Data URL format (could not parse meta).");
            return null;
        }

        const byteCharacters = atob(base64Data);
        const byteArray = Uint8Array.from(byteCharacters, character => character.charCodeAt(0));

        let mimeType = metaMatch[1].toLowerCase(); // Standardize to lowercase
        // Media restored from a backup before 2026-12-22 was stored without its type.
        if (mimeType === 'application/octet-stream') mimeType = detectMimeType(byteArray) ?? mimeType;
        let extension = 'bin';

        // Prioritize Opus detection
        if (mimeType === 'audio/opus' || mimeType.includes('opus')) { // Broader check for opus in codecs
            extension = 'opus';
        } else {
            const mimeParts = mimeType.split('/');
            if (mimeParts.length === 2) {
                const subType = mimeParts[1]; // Already lowercase from mimeType
                if (subType === 'webm') { // WebM can contain Opus, but if not explicitly opus, use webm
                    extension = 'webm';
                } else if (subType === 'ogg') { // Ogg can contain Opus, but if not explicitly opus, use ogg
                    extension = 'ogg';
                } else if (subType === 'mpeg') {
                    extension = 'mp3';
                } else if (subType === 'wav' || subType === 'wave' || subType === 'x-wav') {
                    extension = 'wav';
                } else if (subType === 'aac') {
                    extension = 'aac';
                } else if (subType === 'mp4' || subType === 'x-m4a') { // m4a is audio/mp4 or audio/x-m4a
                    extension = 'm4a';
                } else if (subType === 'flac') {
                    extension = 'flac';
                } else if (subType === 'png') {
                    extension = 'png';
                } else if (subType === 'jpeg' || subType === 'jpg') {
                    extension = 'jpg';
                } else if (subType === 'gif') {
                    extension = 'gif';
                } else if (subType === 'svg+xml') {
                    extension = 'svg';
                } else {
                    // General fallback, try to extract from subtype before any parameters
                    extension = subType.split(';')[0].split('+')[0].replace('x-', '');
                }
            }
        }

        const blob = new Blob([byteArray], { type: mimeType });

        return { blob, extension, mimeType };

    } catch (error) {
        console.error("Error converting Data URL to Blob:", error);
        return null;
    }
}