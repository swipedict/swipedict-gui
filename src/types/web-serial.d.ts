// Web Serial (WICG) — not part of TypeScript's lib.dom. Only what zeemoteService.ts uses.
// https://wicg.github.io/serial/

interface SerialPortInfo {
    usbVendorId?: number;
    usbProductId?: number;
    /** Set for Bluetooth RFCOMM ports: the service class UUID (string) or its 16-bit alias. */
    bluetoothServiceClassId?: string | number;
}

interface SerialPortFilter {
    usbVendorId?: number;
    usbProductId?: number;
    bluetoothServiceClassId?: string | number;
}

interface SerialPortRequestOptions {
    filters?: SerialPortFilter[];
    /** Bluetooth services beyond the standard Serial Port Profile that the chooser may list. */
    allowedBluetoothServiceClassIds?: Array<string | number>;
}

interface SerialOptions {
    baudRate: number;
}

interface SerialPort extends EventTarget {
    readonly readable: ReadableStream<Uint8Array> | null;
    readonly writable: WritableStream<Uint8Array> | null;
    open(options: SerialOptions): Promise<void>;
    close(): Promise<void>;
    getInfo(): SerialPortInfo;
}

interface Serial extends EventTarget {
    requestPort(options?: SerialPortRequestOptions): Promise<SerialPort>;
    getPorts(): Promise<SerialPort[]>;
}

interface Navigator {
    readonly serial?: Serial;
}
