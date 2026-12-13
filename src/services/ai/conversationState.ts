/**
 * Turns the Realtime API's server events into what the conversation screen shows: an ordered
 * transcript and a status ("listening", "tutor speaking", ...).
 *
 * Pure and import-free so it can be fed recorded real events in a test.
 *
 * Ordering matters more than it looks. The learner's transcript is produced asynchronously
 * and in practice arrives *after* the tutor has started answering, so turns are placed when
 * they begin (speech_started / item added) and filled in by item id as their text arrives.
 * Placing them on arrival of the text would print every answer below the reply to it.
 */

export type ConversationStatus =
    | 'idle' | 'connecting' | 'listening' | 'learnerSpeaking' | 'thinking' | 'tutorSpeaking' | 'ended' | 'error';

export interface ConversationTurn {
    /** The Realtime conversation item id. */
    id: string;
    role: 'tutor' | 'learner';
    text: string;
    /** No more text will arrive for this turn. */
    final: boolean;
    /** Transcription of the learner's speech failed; the tutor still heard the audio. */
    failed?: boolean;
}

export interface ConversationState {
    status: ConversationStatus;
    turns: ConversationTurn[];
    /** The latest error the API reported. Most are not fatal; the session carries on. */
    error: string | null;
    /** WebRTC only: the tutor's audio is still sounding even after its response is complete. */
    audioPlaying: boolean;
    /** Running estimate from the usage each reply reports. The learner pays with their own key. */
    estimatedCostUsd: number;
}

/** USD per 1M tokens, plus per minute of transcribed learner speech. */
export interface RealtimePricing {
    audioIn: number;
    audioInCached: number;
    audioOut: number;
    textIn: number;
    textInCached: number;
    textOut: number;
    transcriptionPerMinute: number;
}

export function createConversationState(): ConversationState {
    return { status: 'idle', turns: [], error: null, audioPlaying: false, estimatedCostUsd: 0 };
}

/** The cost of one response from its reported usage. Cached input is billed at its own rate. */
export function responseCostUsd(usage: any, pricing: RealtimePricing): number {
    if (!usage) return 0;
    const input = usage.input_token_details ?? {};
    const cached = input.cached_tokens_details ?? {};
    const output = usage.output_token_details ?? {};
    const audioCached = cached.audio_tokens ?? 0;
    const textCached = cached.text_tokens ?? 0;
    const perMillion =
        Math.max(0, (input.audio_tokens ?? 0) - audioCached) * pricing.audioIn
        + audioCached * pricing.audioInCached
        + Math.max(0, (input.text_tokens ?? 0) - textCached) * pricing.textIn
        + textCached * pricing.textInCached
        + (output.audio_tokens ?? 0) * pricing.audioOut
        + (output.text_tokens ?? 0) * pricing.textOut;
    return perMillion / 1_000_000;
}

function turnFor(state: ConversationState, id: string | undefined, role: ConversationTurn['role']): ConversationTurn | null {
    if (!id) return null;
    let turn = state.turns.find(t => t.id === id);
    if (!turn) {
        turn = { id, role, text: '', final: false };
        state.turns.push(turn);
        // Return the reactive element, not the plain object, so later writes are seen.
        turn = state.turns[state.turns.length - 1];
    }
    return turn;
}

/** After the tutor finishes, the floor is the learner's — unless they already took it. */
function settleAfterTutor(state: ConversationState) {
    if (state.status === 'tutorSpeaking' || state.status === 'thinking') state.status = 'listening';
}

/**
 * Applies one server event. Unknown event types are ignored.
 * @param pricing When given, usage reported by the API is added to `estimatedCostUsd`.
 */
export function applyRealtimeEvent(state: ConversationState, event: any, pricing?: RealtimePricing): void {
    if (!event || typeof event.type !== 'string') return;
    if (state.status === 'ended') return;

    switch (event.type) {
        case 'input_audio_buffer.speech_started':
            turnFor(state, event.item_id, 'learner');
            state.status = 'learnerSpeaking';
            break;

        case 'input_audio_buffer.speech_stopped':
            state.status = 'thinking';
            break;

        case 'conversation.item.added': {
            const item = event.item;
            if (item?.type !== 'message') break;
            if (item.role === 'user') turnFor(state, item.id, 'learner');
            else if (item.role === 'assistant') turnFor(state, item.id, 'tutor');
            break;
        }

        case 'conversation.item.input_audio_transcription.delta': {
            const turn = turnFor(state, event.item_id, 'learner');
            if (turn && !turn.final) turn.text += event.delta ?? '';
            break;
        }

        case 'conversation.item.input_audio_transcription.completed': {
            const turn = turnFor(state, event.item_id, 'learner');
            if (turn) { turn.text = String(event.transcript ?? turn.text).trim(); turn.final = true; }
            // Transcription is billed by duration and reported per item.
            if (pricing && event.usage?.type === 'duration') {
                state.estimatedCostUsd += (Number(event.usage.seconds) || 0) / 60 * pricing.transcriptionPerMinute;
            }
            break;
        }

        case 'conversation.item.input_audio_transcription.failed': {
            const turn = turnFor(state, event.item_id, 'learner');
            if (turn) { turn.final = true; turn.failed = true; }
            break;
        }

        case 'response.output_audio_transcript.delta': {
            const turn = turnFor(state, event.item_id, 'tutor');
            if (turn && !turn.final) turn.text += event.delta ?? '';
            if (state.status !== 'learnerSpeaking') state.status = 'tutorSpeaking';
            break;
        }

        case 'response.output_audio_transcript.done': {
            const turn = turnFor(state, event.item_id, 'tutor');
            if (turn) { turn.text = String(event.transcript ?? turn.text).trim(); turn.final = true; }
            break;
        }

        // WebRTC plays the audio itself and reports when it starts and stops sounding.
        case 'output_audio_buffer.started':
            state.audioPlaying = true;
            if (state.status !== 'learnerSpeaking') state.status = 'tutorSpeaking';
            break;

        case 'output_audio_buffer.stopped':
        case 'output_audio_buffer.cleared':
            state.audioPlaying = false;
            settleAfterTutor(state);
            break;

        case 'response.done': {
            const response = event.response;
            if (pricing) state.estimatedCostUsd += responseCostUsd(response?.usage, pricing);
            if (response?.status === 'failed') {
                state.error = response.status_details?.error?.message ?? 'The response failed.';
            }
            // A response is complete long before its audio has finished playing over WebRTC.
            if (!state.audioPlaying) settleAfterTutor(state);
            // An interrupted reply never sends transcript.done; close it with what was said.
            for (const turn of state.turns) if (turn.role === 'tutor' && !turn.final && response?.output?.some((o: any) => o.id === turn.id)) turn.final = true;
            break;
        }

        case 'error':
            state.error = event.error?.message ?? 'Unknown error from the conversation service.';
            break;
    }
}
