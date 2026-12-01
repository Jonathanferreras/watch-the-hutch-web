import { DeviceScreenRepository } from "../device-screen.repository";
import { boatFromEvents, normalizeDeviceSnapshot, StoredDevice } from "../device-screen.normalize";
import { DeviceSnapshot } from "../device-screen.types";

const STORAGE_KEY = "device-snapshot";

/**
 * Stored like the Firestore documents: the `devices/{id}` fields, `lastSeenAt` as an ISO
 * string, and the recent `deviceEvents` with ISO `at` times.
 */
type StoredLocalDevice = {
    id: string;
    device: StoredDevice;
    lastSeenAt: string | null;
    events?: { type?: string; direction?: string | null; at: string | null }[];
};

// With nothing stored, Local (Demo) shows a healthy device that reports every minute, so the
// screen follows the bridge state edited on the dashboard.
const DEMO_REPORT_MS = 60000;
const demoDevice = (): StoredLocalDevice => ({
    id: "demo-device",
    device: {
        deviceId: "demo-device",
        telemetry: {
            cpu_temp_c: 52.0,
            input_voltage_v: 5.08,
            throttled: { under_voltage_now: false },
            camera: { ok: true, fps: 14.9 },
            screen: {
                status: "ok",
                recording: false,
                weather: { ok: true, kind: "rain", precipitation_mm: 0.6, visibility_m: 9000, lowvis_below_m: 1000 },
                quiet_hours: false,
                temperature_unit: "F",
            },
        },
    },
    lastSeenAt: new Date().toISOString(),
    events: [],
});

function read(): DeviceSnapshot {
    const raw = localStorage.getItem(STORAGE_KEY);
    const stored: StoredLocalDevice = raw ? JSON.parse(raw) : demoDevice();
    const events = (stored.events ?? []).map((event) => ({
        type: event.type,
        direction: event.direction ?? null,
        at: event.at ? new Date(event.at) : null,
    }));

    return normalizeDeviceSnapshot(
        stored.id,
        stored.device,
        stored.lastSeenAt ? new Date(stored.lastSeenAt) : null,
        boatFromEvents(events, Date.now())
    );
}

export const localStorageDeviceScreenRepository: DeviceScreenRepository = {
    subscribeToDeviceSnapshot(callback) {
        const onStorage = (event: StorageEvent) => {
            if (event.key === STORAGE_KEY) callback(read());
        };

        window.addEventListener("storage", onStorage);
        const intervalId = window.setInterval(() => callback(read()), DEMO_REPORT_MS);
        callback(read());

        return () => {
            window.removeEventListener("storage", onStorage);
            window.clearInterval(intervalId);
        };
    },
};
