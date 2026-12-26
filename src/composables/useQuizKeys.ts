import type { Ref } from 'vue';
import { usePageKeys } from '@/composables/usePageKeys';

/**
 * Keyboard and controller control for a multiple-choice exercise. Controllers send the same keys
 * (d-pad → arrows, A → Enter, B → Delete, X → p, R → o), so this is all they need.
 *
 *   1–4           answer directly
 *   ↑ ↓ ← →       move the highlight          Enter / Space  answer the highlighted one, or go on
 *   p             play again                  Delete / Backspace  "don't know"
 *   o             the word's details
 */
export interface QuizKeyHandlers {
    optionCount: () => number;
    /** Also true on a results screen, where Enter means "go on". */
    isAnswered: () => boolean;
    highlight: Ref<number | null>;
    choose: (index: number) => void;
    next: () => void;
    replay?: () => void;
    giveUp?: () => void;
    openDetails?: () => void;
    /** False while loading or when there is nothing to answer. */
    isActive?: () => boolean;
}

export function useQuizKeys(handlers: QuizKeyHandlers) {
    function move(step: number) {
        const count = handlers.optionCount();
        if (!count || handlers.isAnswered()) return;
        const current = handlers.highlight.value;
        handlers.highlight.value = current === null
            ? (step > 0 ? 0 : count - 1)
            : (current + step + count) % count;
    }

    function onKeydown(event: KeyboardEvent) {
        if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
        const target = event.target as HTMLElement | null;
        if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)) return;
        if (handlers.isActive && !handlers.isActive()) return;

        const key = event.key;
        let handled = true;
        if (/^[1-9]$/.test(key)) {
            const index = Number(key) - 1;
            if (index < handlers.optionCount() && !handlers.isAnswered()) handlers.choose(index);
            else handled = false;
        } else if (key === 'ArrowDown' || key === 'ArrowRight') {
            move(1);
        } else if (key === 'ArrowUp' || key === 'ArrowLeft') {
            move(-1);
        } else if (key === 'Enter' || key === ' ' || key === 'Spacebar') {
            // Also stops a focused button from turning the same press into a click.
            if (handlers.isAnswered()) handlers.next();
            else if (handlers.highlight.value !== null) handlers.choose(handlers.highlight.value);
            else move(1);
        } else if ((key === 'p' || key === 'P') && handlers.replay) {
            handlers.replay();
        } else if ((key === 'o' || key === 'O') && handlers.openDetails) {
            handlers.openDetails();
        } else if ((key === 'Delete' || key === 'Backspace') && handlers.giveUp && !handlers.isAnswered()) {
            handlers.giveUp();
        } else {
            handled = false;
        }
        if (handled) event.preventDefault();
    }

    usePageKeys(onKeydown);
}
