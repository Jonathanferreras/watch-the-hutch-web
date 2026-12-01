import { DeviceBoat, DeviceScreenWeather, DeviceSnapshot } from "./device-screen.types";

/** `devices/{id}` as the edge device writes it (`telemetry.snapshot()` plus `telemetry.screen`). */
export type StoredDevice = {
    deviceId?: string;
    telemetry?: {
        cpu_temp_c?: number | null;
        input_voltage_v?: number | null;
        throttled?: { under_voltage_now?: boolean | null } | null;
        camera?: { ok?: boolean | null; fps?: number | null } | null;
        screen?: {
            status?: string | null;
            recording?: boolean | null;
            weather?: {
                ok?: boolean | null;
                kind?: string | null;
                precipitation_mm?: number | null;
                visibility_m?: number | null;
                lowvis_below_m?: number | null;
            } | null;
            quiet_hours?: boolean | null;
            temperature_unit?: string | null;
        } | null;
    } | null;
};

/** A `deviceEvents` document, as far as the boat goes. */
export type StoredDeviceEvent = {
    type?: string;
    direction?: string | null;
    at: Date | null;
};

// A crossing takes minutes. A start with no end this old means the device went away mid-crossing.
const BOAT_GIVE_UP_MINUTES = 30;

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);

/** Whether a boat is crossing now: the newest boat event, if it is a recent start. */
export const boatFromEvents = (events: StoredDeviceEvent[], now: number): DeviceBoat => {
    const latest = events
        .filter((event) => event.type === "boat_started" || event.type === "boat_ended")
        .sort((a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0))[0];

    if (!latest || latest.type !== "boat_started" || !latest.at) {
        return { present: false, direction: null };
    }

    if (now - latest.at.getTime() > BOAT_GIVE_UP_MINUTES * 60000) {
        return { present: false, direction: null };
    }

    return { present: true, direction: latest.direction ?? null };
};

const normalizeWeather = (weather: NonNullable<NonNullable<StoredDevice["telemetry"]>["screen"]>["weather"]): DeviceScreenWeather | null => {
    if (!weather) return null;

    return {
        ok: weather.ok ?? true,
        kind: weather.kind ?? null,
        precipitationMm: num(weather.precipitation_mm),
        visibilityM: num(weather.visibility_m),
        lowVisibilityBelowM: num(weather.lowvis_below_m),
    };
};

export const normalizeDeviceSnapshot = (
    id: string,
    data: StoredDevice,
    lastSeenAt: Date | null,
    boat: DeviceBoat
): DeviceSnapshot => {
    const telemetry = data.telemetry ?? {};
    const screen = telemetry.screen ?? {};

    return {
        deviceId: data.deviceId ?? id,
        lastSeenAt,
        cpuTempC: num(telemetry.cpu_temp_c),
        inputVoltageV: num(telemetry.input_voltage_v),
        underVoltageNow: Boolean(telemetry.throttled?.under_voltage_now),
        cameraOk: Boolean(telemetry.camera?.ok),
        cameraFps: num(telemetry.camera?.fps),
        status: screen.status ?? null,
        recording: Boolean(screen.recording),
        weather: normalizeWeather(screen.weather),
        quietHours: Boolean(screen.quiet_hours),
        temperatureUnit: String(screen.temperature_unit ?? "F").toUpperCase() === "C" ? "C" : "F",
        boat,
    };
};
