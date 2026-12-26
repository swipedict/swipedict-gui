import type { Router } from 'vue-router';

const FRAME_ONLY_MS = 300;

/** One page back inside the app; a page opened directly leads home. */
export function goBack(router: Router) {
    // vue-router keeps the previous page of this app in history.state.
    if (!router.options.history.state.back) {
        router.push({ name: 'welcome' });
        return;
    }
    // Links followed inside an embedded page (web search) are part of the same history. Going back
    // then only moves that page, without a popstate here: try again until the app itself moves.
    if (document.querySelector('iframe')) {
        const retry = setTimeout(() => { window.removeEventListener('popstate', moved); goBack(router); }, FRAME_ONLY_MS);
        const moved = () => clearTimeout(retry);
        window.addEventListener('popstate', moved, { once: true });
    }
    router.back();
}
