/** What the mails to the owner say. Free of imports, for the tests. */

interface BasePayload {
    dictionaryPath: string;
    notes: string;
}

export interface CorrectionPayload extends BasePayload {
    type: 'correction';
    wordId: string;
    /** The changes as a diff. */
    correctionData: string | null;
}

export interface ProposalPayload extends BasePayload {
    type: 'proposal';
    sourceText: string;
    targetText: string;
}

/** Something an AI has made for the learner that is offensive or wrong. */
export interface AiReportPayload extends BasePayload {
    type: 'aiReport';
    source: 'conversation' | 'lookup' | 'image' | 'story';
    content: string;
}

export type FeedbackPayload = CorrectionPayload | ProposalPayload | AiReportPayload;

/** `subject` ends up in the subject of the mail; the server lets only letters, digits and ._- through. */
export function feedbackMail(payload: FeedbackPayload): { subject: string; text: string } {
    const notes = payload.notes.trim() && `Anmerkung: ${payload.notes.trim()}`;
    const [subject, ...parts] = payload.type === 'correction' ? [payload.wordId, 'Korrektur', notes, payload.correctionData]
        : payload.type === 'proposal' ? ['wortvorschlag', 'Wortvorschlag', `${payload.sourceText} = ${payload.targetText}`, notes]
        : [`ki-meldung-${payload.source}`, 'Gemeldete KI-Antwort', notes, payload.content];
    return { subject: subject as string, text: parts.filter(Boolean).join('\n\n') };
}
