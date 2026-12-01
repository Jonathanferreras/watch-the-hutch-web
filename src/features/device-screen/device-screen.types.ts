/**
 * What the edge device reports about itself, read from `devices/{id}` (telemetry, including the
 * screen fields the Pi sends for this dashboard) and `deviceEvents` (boat crossings). Together
 * with `bridgeState/current` it is everything the Pi's round screen draws.
 */

export type DeviceScreenWeather = {
    ok: boolean;
    kind: string | null;
    precipitationMm: number | null;
    visibilityM: number | null;
    lowVisibilityBelowM: number | null;
};

export type DeviceBoat = {
    present: boolean;
    /** "w2e" or "e2w" when the detector saw which way it went. */
    direction: string | null;
};

export type DeviceSnapshot = {
    deviceId: string;
    /** Server time of the device's last telemetry write. */
    lastSeenAt: Date | null;

    cpuTempC: number | null;
    inputVoltageV: number | null;
    underVoltageNow: boolean;
    cameraOk: boolean;
    cameraFps: number | null;

    /** "ok", "degraded" or "starting" as the device sees itself; null from older firmware. */
    status: string | null;
    recording: boolean;
    weather: DeviceScreenWeather | null;
    /** Inside the device's night hours, when the ducks sleep unless something is happening. */
    quietHours: boolean;
    temperatureUnit: "F" | "C";

    boat: DeviceBoat;
};
