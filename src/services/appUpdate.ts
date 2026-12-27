/**
 * Keeps an installed copy of the app on the current release.
 *
 * The service worker (vite-plugin-pwa, registerType "autoUpdate") swaps in a new release by
 * itself, but only once the browser looks for one — and an installed PWA that comes back from
 * the background never navigates, so it could keep running old JavaScript for days. So this
 * also asks on every return to the foreground and once an hour. When the new worker takes
 * over, the page is reloaded, and the new code runs. Not in the pocket: that would end the exercise
 * and let touches through.
 */
import { watch } from 'vue';
import { registerSW } from 'virtual:pwa-register';
import { isPocketModeOn } from './pocketMode';

/** The version of the code running right now (cicd.json on the server may already be newer). */
export const RUNNING_VERSION = __APP_VERSION__;

const CHECK_EVERY_MS = 60 * 60 * 1000;

export function startAppUpdates(): void {
    if (!('serviceWorker' in navigator)) return;
    registerSW({
        immediate: true,
        onNeedReload() {
            if (isPocketModeOn.value) watch(isPocketModeOn, () => window.location.reload(), { once: true });
            else window.location.reload();
        },
        onRegisteredSW(_url, registration) {
            if (!registration) return;
            const check = () => { if (navigator.onLine) registration.update().catch(() => { /* offline or server busy: next time */ }); };
            setInterval(check, CHECK_EVERY_MS);
            document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
        },
    });
}

/** The version the server ships now. cicd.json is never cached (?t= bypasses the precache too). */
export async function fetchServerVersion(): Promise<string | null> {
    try {
        const response = await fetch('/cicd.json?t=' + Date.now(), { cache: 'no-store' });
        if (!response.ok) return null;
        return (await response.json()).appVersion ?? null;
    } catch {
        return null;
    }
}

/**
 * The repair button: drops the service worker and its caches, then reloads from the server.
 * Only the program goes — learning data lives in IndexedDB and localStorage and stays.
 */
export async function reloadFreshApp(): Promise<void> {
    try {
        const registrations = await navigator.serviceWorker?.getRegistrations?.() ?? [];
        await Promise.all(registrations.map(r => r.unregister()));
        if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map(k => caches.delete(k)));
        }
    } finally {
        window.location.reload();
    }
}
