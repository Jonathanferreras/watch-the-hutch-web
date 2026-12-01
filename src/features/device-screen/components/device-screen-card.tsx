"use client";

import { useState } from "react";

import { useBridgeState } from "../../bridge-state/hooks/use-bridge-state";
import { useNow } from "../../bridge-state/hooks/use-now";
import { useDeviceSnapshot } from "../hooks/use-device-snapshot";
import { type ScreenInput, toScreenInput } from "../device-screen.scene-state";
import { SCREEN_DEMOS } from "../screen-art/demos";
import { DeviceScreenCanvas } from "./device-screen-canvas";
import { usePrefersReducedMotion } from "@/src/lib/hooks/use-prefers-reduced-motion";

const LIVE = "live";

/**
 * The same animation as the round screen on the edge device, drawn from what the device
 * publishes. The picker also plays each of the screen's demo states.
 */
export function DeviceScreenCard() {
    const { data: device, loading, error } = useDeviceSnapshot();
    const { data: bridge } = useBridgeState();
    const now = useNow(1000);
    const reduceMotion = usePrefersReducedMotion();
    const [view, setView] = useState(LIVE);

    const demo = SCREEN_DEMOS.find((d) => d.id === view);
    const input: ScreenInput = demo
        ? { state: demo.state, status: demo.status, ageS: demo.ageS, quietHours: demo.quietHours, temperatureUnit: "F" }
        : toScreenInput(device, bridge, now);

    return (
        <div className="rounded-xl border p-2 overflow-hidden">
            <h2>Device Screen</h2>
            <p className="text-sm text-zinc-500">
                The same animation the edge device shows on its round screen.
            </p>

            <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:items-start sm:gap-6">
                <DeviceScreenCanvas
                    key={view}
                    input={input}
                    reduceMotion={reduceMotion}
                    raised={demo?.raised ?? false}
                />
                <p className="sr-only" role="status">
                    {describeScreen(input)}
                </p>

                <div className="flex w-full flex-col gap-2 text-sm sm:w-auto">
                    <label className="flex flex-col gap-1">
                        <span className="font-medium">Show</span>
                        <select
                            className="rounded border px-2 py-1"
                            value={view}
                            onChange={(event) => setView(event.target.value)}
                        >
                            <option value={LIVE}>Live device</option>
                            {SCREEN_DEMOS.map((d) => (
                                <option key={d.id} value={d.id}>
                                    Demo: {d.label}
                                </option>
                            ))}
                        </select>
                    </label>

                    {demo ? (
                        <p className="text-zinc-500">Demo state, not the device.</p>
                    ) : loading ? (
                        <p role="status">Loading device...</p>
                    ) : error ? (
                        <p className="text-red-600" role="alert">Failed to load the device.</p>
                    ) : !device ? (
                        <p>No device has reported yet.</p>
                    ) : (
                        <>
                            <p>Device: {device.deviceId}</p>
                            <p>Status: {input.status}</p>
                            <p>
                                Last report:{" "}
                                {device.lastSeenAt ? device.lastSeenAt.toLocaleString() : "never"}
                            </p>
                            {bridge && !bridge.acceptsDeviceUpdates ? (
                                <p className="text-amber-600">
                                    The bridge shown is the admin override, not what the camera sees.
                                </p>
                            ) : null}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

function describeScreen({ state, status }: ScreenInput) {
    if (status === "waiting" || !state) {
        return "Device screen: waiting for the device.";
    }

    if (status === "offline") {
        return "Device screen: the device is offline.";
    }

    const parts = [
        `status ${status}`,
        `bridge ${state.bridge?.position ?? "unknown"}`,
        state.camera?.ok ? null : "camera down",
        state.boat?.present ? "a boat is crossing" : null,
        state.recording?.recording ? "recording" : null,
        state.weather?.kind ? `weather ${state.weather.kind.replace("_", " ")}` : null,
    ].filter(Boolean);

    return `Device screen: ${parts.join(", ")}.`;
}
