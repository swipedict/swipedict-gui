export interface IAiImageService {
  /** A unique, lowercase identifier for the provider (e.g., 'openai') */
  readonly providerName: string;

  /** The user-friendly display name (e.g., 'OpenAI') */
  readonly displayName: string;

  /** The model that draws; named when a picture is reported. */
  readonly imageModel: string;

  /**
   * Draws a 16:9 picture.
   * @returns the picture as a base64 data URL.
   * @throws with the provider's own message where there is one.
   */
  generateImage(apiKey: string, prompt: string): Promise<string>;
}
