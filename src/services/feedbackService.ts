import { useAppStore } from '@/stores/appStore';
import { API_ENDPOINT } from '@/config';
import emitter from '@/services/emitter';
import i18n from '@/i18n';
import { feedbackMail, type FeedbackPayload } from '@/services/feedbackText';

/**
 * Mails a correction, a proposed word or a reported AI answer to the owner, by way of the server
 * (swipedict-prv-infra/netcup/api.php). That one reads form fields, not JSON.
 * @returns A promise that resolves to an object indicating success and a message.
 */
export async function submitFeedback(payload: FeedbackPayload): Promise<{ success: boolean; message: string }> {
    const appStore = useAppStore();

    // A story opens from a link, without a user of this app.
    if (!appStore.isUserRegistered && payload.type !== 'aiReport') {
        return { success: false, message: 'User is not registered.' };
    }

    const { subject, text } = feedbackMail(payload);

    try {
        const response = await fetch(API_ENDPOINT, {
            method: 'POST',
            body: new URLSearchParams({
                action: 'submit_feedback',
                dictionaryPath: payload.dictionaryPath,
                wordId: subject,
                username: appStore.userName || 'anonymous',
                feedbackText: text,
            }),
        });

        let result;
        try {
            result = await response.json();
        } catch {
            throw new Error(`Server returned invalid JSON (HTTP ${response.status}).`);
        }

        if (!response.ok || result.status !== 'success') {
            throw new Error(response.status === 429 ? i18n.global.t('app.feedbackTooSoon') : result.message || 'Server returned an error.');
        }
        
        emitter.emit('show-notification', { message: i18n.global.t(payload.type === 'aiReport' ? 'aiReport.sent' : 'app.notificationFeedbackSuccess'), type: 'success' });
        return { success: true, message: result.message };

    } catch (error: any) {
        console.error("FeedbackService Error:", error);
        emitter.emit('show-notification', { message: i18n.global.t('app.feedbackSendError', { error: error.message }), type: 'error' });
        return { success: false, message: error.message };
    }
}