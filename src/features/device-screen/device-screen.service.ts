import { getDeviceScreenRepository } from "./device-screen.repository";
import { DeviceSnapshot } from "./device-screen.types";

const subscribeToDeviceSnapshot = (
    callback: (snapshot: DeviceSnapshot | null) => void,
    onError?: (error: Error) => void
) => {
    return getDeviceScreenRepository().subscribeToDeviceSnapshot(callback, onError);
};

export const deviceScreenService = {
    subscribeToDeviceSnapshot,
};
