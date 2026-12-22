import { expect, it } from 'vitest';
import { dataUrlToBlob, detectMimeType } from '@/utils/blobUtils';

const bytes = (text: string) => Uint8Array.from(text, character => character.charCodeAt(0));
const dataUrl = (type: string, content: string) => `data:${type};base64,${btoa(content)}`;

it('recognises pictures and recordings by their content', () => {
  expect(detectMimeType(bytes('\x89PNG\r\n\x1a\n'))).toBe('image/png');
  expect(detectMimeType(bytes('\xff\xd8\xff\xe0'))).toBe('image/jpeg');
  expect(detectMimeType(bytes('RIFF\0\0\0\0WAVEfmt '))).toBe('audio/wav');
  expect(detectMimeType(bytes('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp');
  expect(detectMimeType(bytes('\x1aE\xdf\xa3\x9f'))).toBe('audio/webm');
  expect(detectMimeType(bytes('hello'))).toBeNull();
  expect(detectMimeType(new Uint8Array())).toBeNull();
});

it('keeps type, content and a fitting file extension', async () => {
  const jpeg = dataUrlToBlob(dataUrl('image/jpeg', '\xff\xd8\xff\xe0abc'))!;
  expect([jpeg.mimeType, jpeg.extension, jpeg.blob.type, jpeg.blob.size]).toEqual(['image/jpeg', 'jpg', 'image/jpeg', 7]);
  expect(dataUrlToBlob(dataUrl('audio/webm;codecs=opus', '\x1aE\xdf\xa3'))!.extension).toBe('opus');
  expect(dataUrlToBlob('nonsense')).toBeNull();
});

it('repairs media that an old restore left without a type', () => {
  expect(dataUrlToBlob(dataUrl('application/octet-stream', '\x89PNG\r\n'))).toMatchObject({ mimeType: 'image/png', extension: 'png' });
});
