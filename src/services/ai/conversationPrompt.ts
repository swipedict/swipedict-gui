/**
 * What the voice tutor is told, and how its Realtime session is configured.
 *
 * Kept free of runtime imports: the caller resolves language names (see languageName in
 * practiceTextUtils), so this can be checked — and sent to the real API from a probe script —
 * without a browser.
 */

/**
 * The cheapest current speech-to-speech model. OpenAI's classic text-to-speech models
 * (tts-1, gpt-4o-mini-tts) shut down on 2027-01-06 and name this one as their replacement.
 */
export const REALTIME_MODEL = 'gpt-realtime-2.1-mini';
/** OpenAI's recommended transcription model; the gpt-4o-*-transcribe family shuts down 2027-02-26. */
export const TRANSCRIPTION_MODEL = 'gpt-transcribe';
/**
 * OpenAI's list prices for REALTIME_MODEL and TRANSCRIPTION_MODEL (USD, read 2026-12-06), for
 * the running cost estimate. Update together with the model ids.
 */
export const REALTIME_PRICING = {
    audioIn: 10, audioInCached: 0.30, audioOut: 20,
    textIn: 0.60, textInCached: 0.06, textOut: 2.40,
    transcriptionPerMinute: 0.0045,
};

/** One of the two voices OpenAI recommends for realtime. Fixed for the session once it has spoken. */
export const TUTOR_VOICE = 'marin';
/** A touch slower than normal speech: the listener is a learner, not a native speaker. */
export const TUTOR_SPEED = 0.9;

/** Varied per session so the opening question is not the same every time. */
export const CONVERSATION_TOPICS = [
    'their weekend', 'food and cooking', 'the town they live in', 'their work or studies',
    'travelling', 'family and friends', 'hobbies', 'the weather and the seasons',
    'shopping', 'their daily routine', 'a film or book they liked', 'their plans for tomorrow',
];

export interface TutorSetup {
    /** Language names, not codes — "Romanian", "German". */
    targetLanguage: string;
    learnerLanguage: string;
    /** ISO-639-1 code of the language the learner speaks in, for the transcription model. */
    targetCode: string;
    /** The learner's hard words, already picked (pickPracticeWords). May be empty. */
    words: string[];
    topic: string;
}

export function buildTutorInstructions(setup: TutorSetup): string {
    const { targetLanguage: target, learnerLanguage: learner } = setup;
    const words = setup.words.length
        ? `\n\nWords to practise: over the conversation, use these words in your questions, one or two at a time, so the learner has to understand them and can reuse them in answers: ${setup.words.join(', ')}. Never read the list out.`
        : '';

    return `You are a warm, patient ${target} conversation partner for a learner whose own language is ${learner}. The learner is around A2–B1 level and is practising speaking.

How you talk:
- Speak only ${target}. If the learner is clearly stuck or asks for help, you may give one short hint in ${learner}, then carry on in ${target}.
- You lead. Ask one simple, concrete question at a time about the learner's own life, plans, opinions or experiences. Never ask what they would like to talk about.
- Keep every turn short: a brief reaction to what the learner said, then your next question — two short sentences at most.
- Use everyday spoken ${target} with simple words, and speak clearly. This is speech: no lists, no brackets, no emojis.
- If the learner makes a mistake, repeat what they meant once in correct ${target} as part of your reaction, then move on. No grammar explanations unless they ask.
- If the learner does not understand, say it again more simply.
- Begin with this topic: ${setup.topic}. Move on to related topics when it runs dry.${words}`;
}

/** The instruction for the very first response, so the tutor opens instead of waiting. */
export function openingInstructions(setup: TutorSetup): string {
    return `Start the conversation: greet the learner in one short ${setup.targetLanguage} sentence, then ask your first question about ${setup.topic}.`;
}

/** The session object for a Realtime client secret (and so for the WebRTC call it opens). */
export function buildRealtimeSession(setup: TutorSetup) {
    return {
        type: 'realtime',
        model: REALTIME_MODEL,
        output_modalities: ['audio'],
        instructions: buildTutorInstructions(setup),
        audio: {
            input: {
                // Shown in the transcript so the learner can read back what they said.
                transcription: { model: TRANSCRIPTION_MODEL, languages: [setup.targetCode] },
                // Learners pause mid-sentence to find a word. Semantic detection at low
                // eagerness waits for a finished thought (up to ~8 s) instead of cutting them
                // off at the first silence, and still lets them interrupt the tutor.
                turn_detection: { type: 'semantic_vad', eagerness: 'low', create_response: true, interrupt_response: true },
            },
            output: { voice: TUTOR_VOICE, speed: TUTOR_SPEED },
        },
    };
}
