import type { IAiImageService } from './types';

const IMAGES_URL = 'https://api.openai.com/v1/images/generations';

export class OpenAiService implements IAiImageService {
  readonly providerName = 'openai';
  readonly displayName = 'OpenAI';
  // OpenAI retires image models within a year or two: https://developers.openai.com/api/docs/deprecations
  readonly imageModel = 'gpt-image-2.6-flare';

  async generateImage(apiKey: string, prompt: string): Promise<string> {
    const response = await fetch(IMAGES_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: this.imageModel,
        prompt,
        size: '1280x720', // what the image editor cuts out; it saves 512 pixels of width
        quality: 'low', // about 1.3 US cents; "medium" costs twice as much and looks the same on a card
        output_format: 'webp',
      }),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.error?.message || `HTTP ${response.status}`);
    const image = data?.data?.[0]?.b64_json;
    if (!image) throw new Error('OpenAI sent no picture.');
    return `data:image/webp;base64,${image}`;
  }
}
