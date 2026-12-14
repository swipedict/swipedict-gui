/**
 * Zeemote JS1 — a 2008 Bluetooth thumb controller (stick + buttons A–D) — as a keyboard.
 *
 * Chrome's Web Serial API can open the RFCOMM channel of a paired Bluetooth device (desktop
 * Chrome 117+; Chrome for Android only in recent versions). The Zeemote talks a tiny binary
 * protocol on it, documented by the archived BlueZ IME Android app
 * (github.com/kenkendk/android-bluez-ime, ZeemoteReader): no handshake, frames of
 *
 *     [length, 0xA1, type, ...payload]      length = bytes after the length byte
 *     type 0x07  buttons: payload = indices of the pressed buttons (0=A 1=B 2=C 3=D), 0xFE = none
 *     type 0x08  stick:   payload = [0x00, x, y], signed bytes, + is right / down
 *
 * Each event becomes the key the app already understands, so every keyboard shortcut works
 * from the controller too:
 *
 *     stick → arrow keys (repeating while held)     A → Enter (keep)    B → Delete (ignore)
 *     C → p (play)                                  D → o (open details)
 *
 * Views without keyboard support (SRS review) therefore have no controller support either.
 */
import { ref } from 'vue';
import emitter from './emitter';
import i18n from '@/i18n';

/** The Zeemote's own RFCOMM service (BlueZ IME connects to it when channel 1 fails). */
export const ZEEMOTE_SERVICE_CLASS_ID = '8e1f0cf7-508f-4875-b62c-fbb67fd34812';
/** Standard Serial Port Profile, in case a unit advertises that instead. */
const SERIAL_PORT_PROFILE = '00001101-0000-1000-8000-00805f9b34fb';

/** Stick deflection (of ±127) that counts as a direction; BlueZ IME uses the same. */
const STICK_THRESHOLD = 63;
const REPEAT_DELAY_MS = 450;
const REPEAT_INTERVAL_MS = 150;
/** Keys sent for buttons A, B, C, D. */
const BUTTON_KEYS = ['Enter', 'Delete', 'p', 'o'] as const;
/** Set after a successful manual connection, cleared by "disconnect": reconnect on app start. */
const AUTO_CONNECT_KEY = 'swipedict-zeemote-auto';

export type ZeemoteEvent =
    | { kind: 'buttons'; pressed: number[] }
    | { kind: 'stick'; x: number; y: number };

export type ZeemoteStatus = 'unsupported' | 'disconnected' | 'connecting' | 'connected';

export const isZeemoteSupported = typeof navigator !== 'undefined' && !!navigator.serial;
export const zeemoteStatus = ref<ZeemoteStatus>(isZeemoteSupported ? 'disconnected' : 'unsupported');
export const zeemoteError = ref<string | null>(null);

const toSigned = (byte: number) => (byte > 127 ? byte - 256 : byte);

/**
 * Turns the byte stream into events. Bytes arrive in arbitrary chunks, so a frame may be split
 * across reads; anything that is not a frame start is skipped until the stream lines up again.
 */
export function createFrameParser(onEvent: (event: ZeemoteEvent) => void): (chunk: Uint8Array) => void {
    let buffer: number[] = [];
    return chunk => {
        buffer.push(...chunk);
        while (buffer.length > 0) {
            const length = buffer[0];
            if (length < 2 || length > 64) { buffer.shift(); continue; }
            if (buffer.length < length + 1) return;
            if (buffer[1] !== 0xa1) { buffer.shift(); continue; }
            const frame = buffer.slice(1, length + 1);
            buffer = buffer.slice(length + 1);
            const type = frame[1];
            const payload = frame.slice(2);
            if (type === 0x07) {
                onEvent({ kind: 'buttons', pressed: payload.filter(b => b <= 3) });
            } else if (type === 0x08 && payload.length >= 3) {
                onEvent({ kind: 'stick', x: toSigned(payload[1]), y: toSigned(payload[2]) });
            }
            // Other types (battery, version) carry nothing a learner needs.
        }
    };
}

// --- Events → keys ---

/**
 * Sent to the focused element so it bubbles through every listener a real key would reach.
 * The app's handlers ignore keys aimed at text fields, so typing is never disturbed.
 */
function sendKey(key: string) {
    const target = (document.activeElement as HTMLElement | null) ?? document.body;
    const init: KeyboardEventInit = { key, bubbles: true, cancelable: true };
    target.dispatchEvent(new KeyboardEvent('keydown', init));
    target.dispatchEvent(new KeyboardEvent('keyup', init));
}

let pressedButtons = new Set<number>();
let heldDirection: string | null = null;
let repeatTimer: ReturnType<typeof setTimeout> | null = null;

function stopRepeat() {
    if (repeatTimer) clearTimeout(repeatTimer);
    repeatTimer = null;
    heldDirection = null;
}

function stickDirection(x: number, y: number): string | null {
    if (Math.abs(x) >= Math.abs(y)) {
        if (x >= STICK_THRESHOLD) return 'ArrowRight';
        if (x <= -STICK_THRESHOLD) return 'ArrowLeft';
    } else {
        if (y >= STICK_THRESHOLD) return 'ArrowDown';
        if (y <= -STICK_THRESHOLD) return 'ArrowUp';
    }
    return null;
}

export function handleZeemoteEvent(event: ZeemoteEvent) {
    if (event.kind === 'buttons') {
        const now = new Set(event.pressed);
        // Only a press fires: holding a button must not keep a word over and over.
        for (const button of now) if (!pressedButtons.has(button)) sendKey(BUTTON_KEYS[button]);
        pressedButtons = now;
        return;
    }
    const direction = stickDirection(event.x, event.y);
    if (direction === heldDirection) return;
    stopRepeat();
    if (!direction) return;
    heldDirection = direction;
    sendKey(direction);
    const repeat = () => { sendKey(direction); repeatTimer = setTimeout(repeat, REPEAT_INTERVAL_MS); };
    repeatTimer = setTimeout(repeat, REPEAT_DELAY_MS);
}

// --- Connection ---
let port: SerialPort | null = null;
let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;

function isZeemotePort(candidate: SerialPort): boolean {
    const id = String(candidate.getInfo().bluetoothServiceClassId ?? '').toLowerCase();
    return id === ZEEMOTE_SERVICE_CLASS_ID || id === SERIAL_PORT_PROFILE || id === '4353' /* 0x1101 */;
}

async function readLoop(openPort: SerialPort) {
    const parse = createFrameParser(handleZeemoteEvent);
    try {
        while (port === openPort && openPort.readable) {
            reader = openPort.readable.getReader();
            try {
                for (;;) {
                    const { value, done } = await reader.read();
                    if (done) break;
                    if (value) parse(value);
                }
            } finally {
                reader.releaseLock();
                reader = null;
            }
        }
    } catch (error: any) {
        // Switched off or out of range: the stream errors. Not worth an alarm.
        if (port === openPort) zeemoteError.value = error?.message ?? String(error);
    } finally {
        if (port === openPort) await closePort();
    }
}

async function openPort(candidate: SerialPort, { announce }: { announce: boolean }) {
    zeemoteStatus.value = 'connecting';
    zeemoteError.value = null;
    try {
        // RFCOMM ignores the baud rate, but the API requires one.
        await candidate.open({ baudRate: 115200 });
    } catch (error: any) {
        zeemoteStatus.value = 'disconnected';
        throw error;
    }
    port = candidate;
    zeemoteStatus.value = 'connected';
    if (announce) emitter.emit('show-notification', { message: i18n.global.t('controller.connectedToast'), type: 'success', duration: 2500 });
    void readLoop(candidate);
}

async function closePort() {
    const closing = port;
    port = null;
    stopRepeat();
    pressedButtons = new Set();
    try { await reader?.cancel(); } catch { /* already gone */ }
    try { await closing?.close(); } catch { /* already closed */ }
    zeemoteStatus.value = isZeemoteSupported ? 'disconnected' : 'unsupported';
}

/** Opens Chrome's device chooser. Must run from a click. */
export async function connectZeemote(): Promise<void> {
    if (!navigator.serial || zeemoteStatus.value === 'connected') return;
    zeemoteError.value = null;
    let picked: SerialPort;
    try {
        picked = await navigator.serial.requestPort({
            allowedBluetoothServiceClassIds: [ZEEMOTE_SERVICE_CLASS_ID, SERIAL_PORT_PROFILE],
        });
    } catch {
        return; // chooser closed without a pick
    }
    try {
        await openPort(picked, { announce: true });
        localStorage.setItem(AUTO_CONNECT_KEY, '1');
    } catch (error: any) {
        zeemoteError.value = error?.message ?? String(error);
    }
}

/** On app start: reopen the controller chosen before, if it is switched on. Silent on failure. */
export async function reconnectZeemote(): Promise<void> {
    if (!navigator.serial || localStorage.getItem(AUTO_CONNECT_KEY) !== '1' || port) return;
    try {
        const ports = await navigator.serial.getPorts();
        const known = ports.find(isZeemotePort) ?? ports[0];
        if (known) await openPort(known, { announce: true });
    } catch {
        zeemoteStatus.value = 'disconnected';
    }
}

export async function disconnectZeemote(): Promise<void> {
    localStorage.removeItem(AUTO_CONNECT_KEY);
    await closePort();
}
