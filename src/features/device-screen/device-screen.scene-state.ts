import { getDisplayedBridgeState } from "../bridge-state/bridge-state.freshness";
import { BRIDGE_POSITION, CurrentBridgeState } from "../bridge-state/bridge-state.types";
import { DeviceSnapshot } from "./device-screen.types";
import { type ScreenState, type ScreenStatus } from "./screen-art/live-scene";

/**
 * The device writes telemetry every few minutes (300 s in the Pi profiles). Three missed
 * writes and the dashboard's screen goes dark, as the Pi's own screen does when its app stops.
 */
export const DEVICE_OFFLINE_AFTER_MINUTES = 15;

export type ScreenInput = {
    state: ScreenState | null;
    status: ScreenStatus;
    ageS: number | null;
    quietHours: boolean;
    temperatureUnit: "F" | "C";
};

const WAITING_POSITIONS: string[] = [BRIDGE_POSITION.OPENING, BRIDGE_POSITION.OPEN, BRIDGE_POSITION.CLOSING];

const remainingMinutes = (bridge: CurrentBridgeState, now: number): number | null => {
    const wait = bridge.estimatedWaitTime;

    if (!wait || !WAITING_POSITIONS.includes(bridge.position)) return null;
    if (wait.displayedRemainingMinutes !== undefined) return wait.displayedRemainingMinutes;
    if (!wait.estimatedTotalMinutes) return null;

    // the localStorage repository keeps startedAt as an ISO string, so read it either way
    return Math.max(0, wait.estimatedTotalMinutes - (now - new Date(wait.startedAt).getTime()) / 60000);
};

/**
 * The Pi's `state.json`, rebuilt from what reaches Firestore: the bridge from
 * `bridgeState/current` (shown the way the public page shows it, so a stale device state reads
 * as unknown), the rest from the device's telemetry and boat events.
 */
export const toScreenInput = (
    device: DeviceSnapshot | null,
    bridge: CurrentBridgeState | null,
    now: number
): ScreenInput => {
    if (!device) {
        return { state: null, status: "waiting", ageS: null, quietHours: false, temperatureUnit: "F" };
    }

    const ageS = device.lastSeenAt ? Math.max(0, (now - device.lastSeenAt.getTime()) / 1000) : null;
    const offline = ageS === null || ageS > DEVICE_OFFLINE_AFTER_MINUTES * 60;
    const shown = bridge ? getDisplayedBridgeState(bridge, now).state : null;
    const position = shown?.position ?? BRIDGE_POSITION.UNKNOWN;
    const status = device.status ?? (device.cameraOk && !device.underVoltageNow ? "ok" : "degraded");
    const weather = device.weather;

    const state: ScreenState = {
        status,
        camera: { ok: device.cameraOk, fps: device.cameraFps ?? 0 },
        telemetry: {
            cpu_temp_c: device.cpuTempC,
            input_voltage_v: device.inputVoltageV,
            throttled: { under_voltage_now: device.underVoltageNow },
        },
        bridge: { position },
        opening: { position, wait: { remainingMinutes: shown ? remainingMinutes(shown, now) : null } },
        traffic: {
            northbound: { level: shown?.northBoundTraffic ?? "unknown" },
            southbound: { level: shown?.southBoundTraffic ?? "unknown" },
        },
        boat: device.boat,
        recording: { recording: device.recording },
        weather: weather
            ? {
                  ok: weather.ok,
                  kind: weather.kind,
                  precipitation_mm: weather.precipitationMm,
                  visibility_m: weather.visibilityM,
                  lowvis_below_m: weather.lowVisibilityBelowM,
              }
            : null,
    };

    return {
        state,
        status: offline ? "offline" : status,
        ageS,
        quietHours: device.quietHours,
        temperatureUnit: device.temperatureUnit,
    };
};
