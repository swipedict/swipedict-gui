import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { generateBuildInfo } from './scripts/pre-build.js'

// Custom Vite plugin to generate build info. Once per build (and per dev-server start): it
// writes public/cicd.json and bakes the same version into the bundle as __APP_VERSION__, so a
// running copy can tell when the server ships a newer one. (It used to run in buildStart, not
// awaited, after the pre-build script had already written a different id.)
const generateBuildInfoPlugin = () => {
  return {
    name: 'generate-build-info',
    async config() {
      const info = await generateBuildInfo();
      return { define: { __APP_VERSION__: JSON.stringify(info?.appVersion ?? 'dev') } };
    },
    handleHotUpdate({ file, server }) {
      if (file.endsWith('package.json')) {
        console.log('package.json changed, regenerating build info...');
        generateBuildInfo();
        server.hot.send({ type: 'full-reload', path: '*' });
      }
    },
  }
}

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
    generateBuildInfoPlugin(),
    tailwindcss(),
    vue(),
    // --- PWA CONFIGURATION ---
    VitePWA({
      registerType: 'autoUpdate',
      // Registered from src/services/appUpdate.ts, which also checks for updates on resume.
      injectRegister: false,
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
      manifest: {
        name: 'SwipeDict',
        short_name: 'SwipeDict',
        description: 'The swipe-based dictionary learning app.',
        theme_color: '#ffffff',
        background_color: '#ffffff',
        display: 'standalone',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      },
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