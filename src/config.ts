/**
 * Global application configuration settings.
 */

// The base URL for the backend API (feedback, etc.) — stays on Netcup
export const API_ENDPOINT = import.meta.env.DEV 
  ? '/api-proxy/api.php' 
  : 'https://app.swipedict.com/api.php';

// The base URL for dictionary JSON files (index, word details).
// app.swipedict.com (Netcup) is the only host: dictionaries sit at its httpdocs/ root,
// next to the app, so production uses no prefix. GitHub Pages hosting was retired 2026-12-14.
export const BASE_SERVER_URL = import.meta.env.DEV
  ? '/api-proxy/dist'
  : '';

// The base URL for media files (audio). Absolute so a production build served from
// anywhere else (e.g. `vite preview` on localhost) still plays audio; the server sends CORS.
export const MEDIA_BASE_URL = import.meta.env.DEV
  ? '/api-proxy/dist'
  : 'https://app.swipedict.com';

export const COOKIE_NAME = 'swipedict_consent_given';

// You can add other global constants here later, e.g.:
// export const DEFAULT_CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours in ms
// export const GLOBAL_INDEX_FILENAME = 'dictionaries.json';