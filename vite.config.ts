import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { generateBuildInfo } from './scripts/pre-build.js'

// Stamps the build. A build writes public/cicd.json and bakes the same version into the bundle as
// __APP_VERSION__, so a running copy can tell when the server ships a newer one. The dev server
// only reads the file: it is tracked in git and belongs to the last release.
const buildInfoPlugin = (): Plugin => ({
  name: 'build-info',
  async config(_config, { command }) {
    const info = command === 'build'
      ? await generateBuildInfo()
      : JSON.parse(readFileSync(new URL('./public/cicd.json', import.meta.url), 'utf8'));
    return { define: { __APP_VERSION__: JSON.stringify(info?.appVersion ?? 'dev') } };
  },
})

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  // Strip chatty logging from production bundles. console.warn/error are kept on purpose —
  // real failures should still be visible in the field. Marking the calls pure removes only
  // those whose value is unused, which is all of ours. Not the minifier's `dropConsole`: that
  // takes every console.* method, warn and error included. `debugger;` needs no setting — the
  // Oxc minifier drops it by default. (Vite 8 no longer honours the old `esbuild.pure`.)
  build: mode === 'production'
    ? { rolldownOptions: { treeshake: { manualPureFunctions: ['console.log', 'console.debug', 'console.info'] } } }
    : undefined,
  plugins: [
    buildInfoPlugin(),
    tailwindcss(),
    vue(),
    // --- PWA CONFIGURATION ---
    VitePWA({
      registerType: 'autoUpdate',
      // Registered from src/services/appUpdate.ts, which also checks for updates on resume.
      injectRegister: false,
      // public/site.webmanifest, linked in index.html, is the manifest. The one generated here
      // was a second one that browsers ignored, and its icons did not exist.
      manifest: false,
      workbox: {
        // A new release must take over at once, or appUpdate.ts never sees it "activated" and
        // never reloads. The plugin sets these two itself for autoUpdate, but only while
        // injectRegister is "auto"; with false they have to be spelled out.
        skipWaiting: true,
        clientsClaim: true,
        // Cache these assets for offline use
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json,woff2}'],
        // Don't cache the API requests via service worker (we handle that with IndexedDB)
        navigateFallbackDenylist: [/^\/api/] 
      }
    })
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  server: {
    port: 5173,
    open: true,
    proxy: {
      '/api-proxy': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api-proxy/, ''),
      },
      // makeStory stories exist only on the live server (the home PC uploads them there), so
      // the dev app reads them from it. The trailing slash keeps the /story/:id route local.
      '/stories/': {
        target: 'https://app.swipedict.com',
        changeOrigin: true,
        secure: true,
      },
    }
  }
}))