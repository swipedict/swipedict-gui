import { type IAiImageService } from './types';
import { OpenAiService } from './OpenAiService';

// To add another provider, import its service and add it to this map.
const services: Record<string, IAiImageService> = {
  openai: new OpenAiService(),
  // stability: new StabilityAiService(),
};

/**
 * Returns a list of all available AI image service providers.
 * @returns An array of available service providers.
 */
export function getAvailableProviders(): IAiImageService[] {
    return Object.values(services);
}