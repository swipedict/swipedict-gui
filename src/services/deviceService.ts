/**
 * The name this device pushes under, so a backup can say where it came from
 * ("newest changes are on Galaxy Pad").
 *
 * Deliberately in localStorage and NOT in AppSettings: settings travel inside the backup and a
 * pull overwrites them wholesale (see importStateFromZip), so a synced device name would arrive
 * from the other device and every device would end up calling itself the same thing.
 */

const DEVICE_NAME_KEY = 'swipedict_deviceName';

/**
 * Best guess from the user agent — "Chrome (Android)". Only a starting point: two Chrome/Windows
 * machines derive the same string, which is exactly why the name is editable in sync settings.
 */
function deriveDeviceName(): string {
    const ua = navigator.userAgent;

    let platform = 'Unknown device';
    if (/iPad/i.test(ua)) platform = 'iPad';
    else if (/iPhone/i.test(ua)) platform = 'iPhone';
    else if (/Android/i.test(ua)) platform = /Mobile/i.test(ua) ? 'Android phone' : 'Android tablet';
    else if (/Windows/i.test(ua)) platform = 'Windows';
    else if (/Macintosh|Mac OS X/i.test(ua)) platform = 'Mac';
    else if (/Linux/i.test(ua)) platform = 'Linux';

    // Order matters: Edge and Opera both carry "Chrome" in their UA, Chrome carries "Safari".
    let browser = '';
    if (/Edg\//i.test(ua)) browser = 'Edge';
    else if (/OPR\//i.test(ua)) browser = 'Opera';
    else if (/Firefox\//i.test(ua)) browser = 'Firefox';
    else if (/Chrome\//i.test(ua)) browser = 'Chrome';
    else if (/Safari\//i.test(ua)) browser = 'Safari';

    return browser ? `${browser} (${platform})` : platform;
}

/** Reading a name must never throw — Safari private mode denies localStorage access outright. */
export function getDeviceName(): string {
    try {
        const stored = localStorage.getItem(DEVICE_NAME_KEY);
        if (stored && stored.trim()) return stored.trim();
    } catch {
        return deriveDeviceName();
    }

    const derived = deriveDeviceName();
    try {
        // Pin the derived name on first use, so it stays stable if the browser updates its UA.
        localStorage.setItem(DEVICE_NAME_KEY, derived);
    } catch {
        // Not persistable; the derived name is still correct for this session.
    }
    return derived;
}

/** Empty input clears the override, so the next read falls back to the derived name. */
export function setDeviceName(name: string): void {
    const trimmed = name.trim().slice(0, 60);
    try {
        if (trimmed) {
            localStorage.setItem(DEVICE_NAME_KEY, trimmed);
        } else {
            localStorage.removeItem(DEVICE_NAME_KEY);
        }
    } catch {
        console.warn('Device name could not be stored; it will reset on reload.');
    }
}
