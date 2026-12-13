/**
 * A live voice connection to OpenAI's Realtime API, straight from the browser over WebRTC.
 *
 * The learner's own OpenAI key never travels with the call itself. It is used once to mint a
 * short-lived client secret ("ek_…", valid 10 minutes for connecting) that carries the whole
 * session configuration, and only that secret is sent with the audio offer. The key is already
 * held in the browser for the app's other AI features, so this adds no new exposure; both
 * endpoints answer browser requests (CORS allows any origin, checked 2026-12-06).
 *
 * WebRTC rather than a WebSocket because the browser then does the audio work: echo
 * cancellation, jitter buffering and playback, with no PCM shuffling in JavaScript.
 */

const CLIENT_SECRETS_URL = 'https://api.openai.com/v1/realtime/client_secrets';
const CALLS_URL = 'https://api.openai.com/v1/realtime/calls';
/** Only needs to cover the time to connect; a running session is not cut off when it expires. */
const CLIENT_SECRET_TTL_SECONDS = 600;
const CHANNEL_OPEN_TIMEOUT_MS = 15000;

export interface RealtimeConnection {
    /** Sends a client event on the data channel. False if the channel is no longer open. */
    send(event: object): boolean;
    /** Ends the call. Idempotent. Does not stop the microphone — its owner does that. */
    close(): void;
}

export interface ConnectOptions {
    apiKey: string;
    /** The session object, as built by buildRealtimeSession. */
    session: object;
    microphone: MediaStream;
    /** Where the tutor's voice plays. Create it in the click handler so autoplay is allowed. */
    audioElement: HTMLAudioElement;
    onEvent: (event: any) => void;
    /** The call dropped by itself (network, server hang-up) — not called after close(). */
    onDisconnect: () => void;
}

/** OpenAI's own message where there is one: "Incorrect API key provided" beats a status code. */
async function openAiError(response: Response): Promise<Error> {
    let detail = `HTTP ${response.status}`;
    try {
        const body = await response.json();
        detail = body?.error?.message || detail;
    } catch { /* keep the status-code fallback */ }
    return new Error(detail);
}

async function mintClientSecret(apiKey: string, session: object): Promise<string> {
    const response = await fetch(CLIENT_SECRETS_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ expires_after: { anchor: 'created_at', seconds: CLIENT_SECRET_TTL_SECONDS }, session }),
    });
    if (!response.ok) throw await openAiError(response);
    const body = await response.json();
    if (typeof body?.value !== 'string' || !body.value) throw new Error('OpenAI returned no session key.');
    return body.value;
}

function waitForOpen(channel: RTCDataChannel): Promise<void> {
    if (channel.readyState === 'open') return Promise.resolve();
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('The voice connection did not open in time.')), CHANNEL_OPEN_TIMEOUT_MS);
        channel.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
        channel.addEventListener('close', () => { clearTimeout(timer); reject(new Error('The voice connection closed while opening.')); }, { once: true });
    });
}

/**
 * Opens the call and resolves once events can be sent.
 * @throws with OpenAI's message on a rejected key or session, or a connection error.
 */
export async function connectRealtime(options: ConnectOptions): Promise<RealtimeConnection> {
    const clientSecret = await mintClientSecret(options.apiKey, options.session);

    const peer = new RTCPeerConnection();
    let closed = false;

    const close = () => {
        if (closed) return;
        closed = true;
        try { channel.close(); } catch { /* already closed */ }
        try { peer.close(); } catch { /* already closed */ }
        options.audioElement.pause();
        options.audioElement.srcObject = null;
    };

    peer.ontrack = (event) => {
        options.audioElement.srcObject = event.streams[0];
        options.audioElement.play().catch(() => { /* autoplay refused: the element was not created in a gesture */ });
    };
    for (const track of options.microphone.getAudioTracks()) peer.addTrack(track, options.microphone);

    const channel = peer.createDataChannel('oai-events');
    channel.onmessage = (message) => {
        let event: unknown;
        try { event = JSON.parse(message.data); } catch { return; }
        options.onEvent(event);
    };

    const dropped = () => {
        if (closed) return;
        close();
        options.onDisconnect();
    };

    try {
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);

        const response = await fetch(CALLS_URL, {
            method: 'POST',
            headers: { Authorization: `Bearer ${clientSecret}`, 'Content-Type': 'application/sdp' },
            body: offer.sdp,
        });
        if (!response.ok) throw await openAiError(response);
        await peer.setRemoteDescription({ type: 'answer', sdp: await response.text() });
        await waitForOpen(channel);
    } catch (error) {
        close();
        throw error;
    }

    // Only now: a failure while connecting is reported by the throw above, not as a drop.
    channel.onclose = dropped;
    peer.onconnectionstatechange = () => {
        if (peer.connectionState === 'failed' || peer.connectionState === 'closed') dropped();
    };

    return {
        send(event: object) {
            if (closed || channel.readyState !== 'open') return false;
            channel.send(JSON.stringify(event));
            return true;
        },
        close,
    };
}
