import { collection, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { db } from "@/src/lib/firebase/db";
import { DEVICE_EVENTS_COLLECTION, DEVICES_COLLECTION } from "@/src/lib/firebase/collections";
import { DeviceScreenRepository } from "../device-screen.repository";
import { boatFromEvents, normalizeDeviceSnapshot, StoredDevice, StoredDeviceEvent } from "../device-screen.normalize";
import { DeviceSnapshot } from "../device-screen.types";
import { logError, toError } from "@/src/lib/errors";

// Phase changes and boat crossings share the collection; a crossing's start and end are
// always among the last few dozen events.
const RECENT_EVENTS = 25;

const toDate = (value: { toDate?: () => Date } | Date | null | undefined) => {
    if (!value) return null;

    return value instanceof Date ? value : value.toDate?.() ?? null;
};

type Latest = { id: string; data: StoredDevice; lastSeenAt: Date | null } | null;

export const firebaseDeviceScreenRepository: DeviceScreenRepository = {
    subscribeToDeviceSnapshot(callback, onError) {
        let device: Latest | undefined;
        let events: StoredDeviceEvent[] = [];

        const emit = () => {
            if (device === undefined) return;

            const snapshot: DeviceSnapshot | null = device
                ? normalizeDeviceSnapshot(device.id, device.data, device.lastSeenAt, boatFromEvents(events, Date.now()))
                : null;

            callback(snapshot);
        };

        const fail = (message: string) => (error: unknown) => {
            logError("FirebaseDeviceScreenRepo", message, error);
            onError?.(toError(error, message));
        };

        const unsubscribeDevice = onSnapshot(
            query(collection(db, DEVICES_COLLECTION), orderBy("lastSeenAt", "desc"), limit(1)),
            (snap) => {
                const first = snap.docs[0];
                device = first
                    ? {
                          id: first.id,
                          data: first.data() as StoredDevice,
                          lastSeenAt: toDate(first.data().lastSeenAt),
                      }
                    : null;
                emit();
            },
            fail("Failed to subscribe to the device.")
        );

        const unsubscribeEvents = onSnapshot(
            query(collection(db, DEVICE_EVENTS_COLLECTION), orderBy("at", "desc"), limit(RECENT_EVENTS)),
            (snap) => {
                events = snap.docs.map((d) => {
                    const data = d.data();

                    return { type: data.type, direction: data.direction ?? null, at: toDate(data.at) };
                });
                emit();
            },
            fail("Failed to subscribe to device events.")
        );

        return () => {
            unsubscribeDevice();
            unsubscribeEvents();
        };
    },
};
