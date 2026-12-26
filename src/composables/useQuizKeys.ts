import { watch, type Ref } from 'vue';
import { usePageKeys } from '@/composables/usePageKeys';
import { padLetters } from '@/services/gamepadService';

/**
 * Keyboard and gamepad control for a multiple-choice exercise.
 *
 *   Keyboard                                    Gamepad
 *   1–4        answer directly                  X, Y, A, B  answer directly, by their place on the pad
 *   ↑ ↓ ← →    move the highlight
 *   Enter      answer the highlighted, go on    A, →        go on
 *   p          play again                       Select, ↑   play again
 *   ⌫, Delete  "don't know"                     ↓           "don't know"
 *   o          the word's details               R           the word's details (sent as "o")
 */
export interface QuizKeyHandlers {
    optionCount: () => number;
    isAnswered: () => boolean;
    /** The results screen: "go on" starts again, and the arrows reach its links and buttons. */
    isFinished: () => boolean;
    highlight: Ref<number | null>;
    choose: (index: number) => void;
    next: () => void;
    replay?: () => void;
    giveUp?: () => void;
    openDetails?: () => void;
    /** False while loading or when there is nothing to answer. */
    isActive?: () => boolean;
}

/** A question that came by itself must not be answered by the A that was meant to fetch it. */
const NEW_QUESTION_MS = 350;

export function useQuizKeys(handlers: QuizKeyHandlers) {
    let askedAt = 0;
    watch(handlers.isAnswered, answered => { if (!answered) askedAt = performance.now(); });

    function move(step: number) {
        const count = handlers.optionCount();
        if (!count) return;
        const current = handlers.highlight.value;
        handlers.highlight.value = current === null
            ? (step > 0 ? 0 : count - 1)
            : (current + step + count) % count;
    }

    /** Uses every button, so that none falls back to a key meaning something else here. */
    function onPadButton(name: string) {
        const answered = handlers.isAnswered();
        const option = padLetters.value.findIndex(letter => name === `Pad${letter.toUpperCase()}`);
        if (name === 'PadSelect' || name === 'PadUp') handlers.replay?.();
        else if (answered) { if (name === 'PadA' || name === 'PadRight') handlers.next(); }
        else if (performance.now() - askedAt < NEW_QUESTION_MS) return;
        else if (name === 'PadDown') handlers.giveUp?.();
        else if (option >= 0 && option < handlers.optionCount()) handlers.choose(option);
    }

    function onKeydown(event: KeyboardEvent) {
        if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
        const target = event.target as HTMLElement | null;
        if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)) return;
        if (handlers.isActive && !handlers.isActive()) return;

        const key = event.key;
        if (handlers.isFinished()) {
            // Enter goes on, unless a link or button was chosen with Tab or the gamepad.
            const chosen = target?.closest<HTMLElement>('a, button');
            if ((key !== 'Enter' && key !== ' ') || event.repeat || (chosen && (event.isTrusted || chosen.dataset.padFocus !== undefined))) return;
            event.preventDefault();
            handlers.next();
            return;
        }
        if (key.startsWith('Pad')) {
            event.preventDefault();
            if (!event.repeat) onPadButton(key);
            return;
        }

        const answered = handlers.isAnswered();
        let handled = true;
        if (/^[1-9]$/.test(key)) {
            const index = Number(key) - 1;
            if (index < handlers.optionCount() && !answered) handlers.choose(index);
            else handled = false;
        } else if (key === 'ArrowDown' || key === 'ArrowRight') {
            if (!answered) move(1);
        } else if (key === 'ArrowUp' || key === 'ArrowLeft') {
            if (!answered) move(-1);
        } else if (key === 'Enter' || key === ' ' || key === 'Spacebar') {
            // Also stops a focused button from turning the same press into a click.
            if (answered) handlers.next();
            else if (handlers.highlight.value !== null) handlers.choose(handlers.highlight.value);
            else move(1);
        } else if ((key === 'p' || key === 'P') && handlers.replay) {
            handlers.replay();
        } else if ((key === 'o' || key === 'O') && handlers.openDetails) {
            handlers.openDetails();
        } else if ((key === 'Delete' || key === 'Backspace') && handlers.giveUp && !answered) {
            handlers.giveUp();
        } else {
            handled = false;
        }
        if (handled) event.preventDefault();
    }

    usePageKeys(onKeydown);
}
