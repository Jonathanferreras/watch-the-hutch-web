import { getBridgeDataSource } from "../bridge-state/bridge-state.store";
import { DeviceSnapshot } from "./device-screen.types";
import { firebaseDeviceScreenRepository } from "./repositories/firebase-device-screen.repository";
import { localStorageDeviceScreenRepository } from "./repositories/localStorage-device-screen.repository";

export interface DeviceScreenRepository {
    /** The most recently seen device, or null when no device has reported yet. */
    subscribeToDeviceSnapshot(
        callback: (snapshot: DeviceSnapshot | null) => void,
        onError?: (error: Error) => void
    ): () => void;
}

export function getDeviceScreenRepository(): DeviceScreenRepository {
    if (getBridgeDataSource() === "local") {
        return localStorageDeviceScreenRepository;
    }

    return firebaseDeviceScreenRepository;
}
