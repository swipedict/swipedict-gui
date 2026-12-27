/**
 * Moves a highlight between the links and buttons of a page with the d-pad, for pages without
 * keyboard shortcuts of their own (home, topics, summary, stories, word details, dialogs).
 * The highlight is real focus plus a data attribute, which main.css outlines: browsers decide
 * for themselves when :focus-visible applies, and a gamepad does not count as a keyboard.
 */
const FOCUSABLE = 'a[href], button:not(:disabled), [role="button"][tabindex]:not([tabindex="-1"]), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled)';
/** Farther than this share of the page, scroll first: the text in between is there to be read. */
const SCROLL_STEP = 0.6;
const MARGIN_PX = 16;
/** Width plus offset of the outline in main.css. */
const OUTLINE_PX = 5;

export function openDialog(): HTMLElement | null {
    // The last one is on top. One that is just fading out no longer counts.
    return Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]:not(.dialog-leave-active)')).pop() ?? null;
}

function focusables(scope: Element | null): HTMLElement[] {
    if (!scope) return [];
    return Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(el => {
        const { width, height } = el.getBoundingClientRect();
        return width > 0 && height > 0 && el.checkVisibility({ visibilityProperty: true });
    });
}

/** What the gamepad has highlighted. Not the word cards: their list keeps that itself. */
export function highlighted(): HTMLElement | null {
    const el = document.activeElement as HTMLElement | null;
    return el?.dataset.padFocus !== undefined ? el : null;
}

function clipsOutline(el: HTMLElement): boolean {
    const rect = el.getBoundingClientRect();
    for (let node = el.parentElement; node; node = node.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(node);
        if (overflowX === 'visible' && overflowY === 'visible') continue;
        const box = node.getBoundingClientRect();
        if (Math.min(rect.left - box.left, box.right - rect.right, rect.top - box.top, box.bottom - rect.bottom) < OUTLINE_PX) return true;
    }
    return false;
}

export function clearHighlight() {
    for (const old of document.querySelectorAll<HTMLElement>('[data-pad-focus]')) {
        delete old.dataset.padFocus;
        old.blur();
    }
}

function highlight(el: HTMLElement) {
    for (const old of document.querySelectorAll<HTMLElement>('[data-pad-focus]')) delete old.dataset.padFocus;
    el.dataset.padFocus = clipsOutline(el) ? 'inside' : '';
    el.focus({ preventScroll: true });
}

/** Within this one, like the loudspeaker in a search result. */
function encloses(outer: DOMRect, inner: DOMRect): boolean {
    return outer.left <= inner.left && outer.right >= inner.right && outer.top <= inner.top && outer.bottom >= inner.bottom;
}

/** How far `to` is from `from` in that direction; null if it lies elsewhere. */
function distance(from: DOMRect, to: DOMRect, key: string): { along: number; across: number } | null {
    const vertical = key === 'ArrowDown' || key === 'ArrowUp';
    const forward = key === 'ArrowDown' || key === 'ArrowRight';
    const [fromStart, fromEnd, toStart, toEnd] = vertical
        ? [from.top, from.bottom, to.top, to.bottom] : [from.left, from.right, to.left, to.right];
    const [crossFromStart, crossFromEnd, crossToStart, crossToEnd] = vertical
        ? [from.left, from.right, to.left, to.right] : [from.top, from.bottom, to.top, to.bottom];

    // A button within an entry lies to the side its middle is on, and the entry on the other.
    const isNested = !vertical && (encloses(from, to) || encloses(to, from));
    if (isNested) return (toStart + toEnd > fromStart + fromEnd) === forward ? { along: 0, across: 0 } : null;

    const along = forward ? toStart - fromEnd : fromStart - toEnd;
    // Overlapping by up to half still counts as next to each other, more is the same row.
    if (along < -Math.min(fromEnd - fromStart, toEnd - toStart) / 2) return null;
    const across = Math.max(0, crossToStart - crossFromEnd, crossFromStart - crossToEnd);
    if (!vertical && across > 0) return null; // left and right stay in the row
    return { along: Math.max(0, along), across: across + Math.abs(crossToStart - crossFromStart) * 0.01 };
}

/** Up and down go to the next row, never past one, and there to what lies closest. */
function nearest(from: DOMRect, candidates: HTMLElement[], key: string): HTMLElement | null {
    const found = candidates.flatMap(el => {
        const rect = el.getBoundingClientRect();
        const way = distance(from, rect, key);
        return way ? [{ el, rect, ...way }] : [];
    });
    if (!found.length) return null;
    const first = found.reduce((a, b) => (b.along < a.along ? b : a));
    const isUpOrDown = key === 'ArrowDown' || key === 'ArrowUp';
    const row = found.filter(({ rect, along }) => {
        if (!isUpOrDown) return along === first.along;
        const middle = (rect.top + rect.bottom) / 2;
        const firstMiddle = (first.rect.top + first.rect.bottom) / 2;
        return (middle >= first.rect.top && middle <= first.rect.bottom) || (firstMiddle >= rect.top && firstMiddle <= rect.bottom);
    });
    return row.reduce((a, b) => (b.across < a.across ? b : a)).el;
}

function scrollerOf(el: Element): Element {
    for (let node: Element | null = el; node; node = node.parentElement) {
        if (node.scrollHeight > node.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(node).overflowY)) return node;
    }
    return document.querySelector('.app-main-content') ?? document.documentElement;
}

/** Fallback for an arrow key no view used. */
export function moveHighlight(key: string): boolean {
    const main = openDialog() ?? document.querySelector('.app-main-content');
    if (!main) return false;
    const header = openDialog() ? null : document.querySelector('.app-container > header');
    const current = highlighted();
    const inMain = focusables(main);

    if (!current || !(main.contains(current) || header?.contains(current))) {
        const view = main.getBoundingClientRect();
        const first = inMain.find(el => el.getBoundingClientRect().top >= view.top - 1) ?? inMain[0];
        if (first) reveal(first, key);
        else scrollStep(main, key);
        return true;
    }

    const from = current.getBoundingClientRect();
    const inHeader = header?.contains(current) ?? false;
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
    const others = (inHeader && horizontal ? focusables(header) : inMain).filter(el => el !== current);
    const next = nearest(from, others, key);
    if (next) {
        reveal(next, key);
    } else if (!horizontal && !inHeader) {
        // Nothing further to select: show the rest of the page, then reach up into the top bar.
        const scroller = scrollerOf(current);
        if (key === 'ArrowUp' && scroller.scrollTop <= 0 && header) {
            const target = nearest(from, focusables(header), key);
            if (target) highlight(target);
        } else {
            scrollStep(scroller, key);
        }
    }
    return true;
}

/** The same among the controls of one part of the page only. False if there is nothing further. */
export function moveHighlightWithin(scope: Element, key: string): boolean {
    const current = highlighted();
    const next = current && nearest(current.getBoundingClientRect(), focusables(scope).filter(el => el !== current), key);
    if (next) reveal(next, key);
    return !!next;
}

function scrollStep(scroller: Element, key: string) {
    const step = scroller.clientHeight * SCROLL_STEP;
    scroller.scrollBy({ top: key === 'ArrowUp' ? -step : step, behavior: 'smooth' });
}

function reveal(el: HTMLElement, key: string) {
    const scroller = scrollerOf(el.parentElement ?? el);
    const view = scroller.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    const below = rect.bottom + MARGIN_PX - view.bottom;
    const above = view.top - (rect.top - MARGIN_PX);
    // A target taller than the page is aligned to its top.
    const by = above > 0 ? -above : below > 0 ? Math.min(below, rect.top - MARGIN_PX - view.top) : 0;
    if (Math.abs(by) > scroller.clientHeight * SCROLL_STEP) {
        scrollStep(scroller, key);
        return;
    }
    if (by) scroller.scrollBy({ top: by });
    highlight(el);
}

/** Fallback for Enter: presses the highlighted link or button, or takes the next option of a dropdown. */
export function pressHighlighted(): boolean {
    const el = highlighted();
    if (!el) return false;
    if (el instanceof HTMLSelectElement) chooseNextOption(el);
    else el.click();
    return true;
}

/** The list a browser opens for a dropdown does not listen to a gamepad. */
function chooseNextOption(select: HTMLSelectElement) {
    const options = Array.from(select.options);
    const next = [...options.slice(select.selectedIndex + 1), ...options].find(option => !option.disabled);
    if (!next) return;
    select.selectedIndex = next.index;
    for (const type of ['input', 'change']) select.dispatchEvent(new Event(type, { bubbles: true }));
}
