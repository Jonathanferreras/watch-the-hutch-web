/**
 * Demo device states, the same ones `wth-edge art live` renders on the Pi (`DEMOS` in
 * `live.py`), so the dashboard can show every look without a device in that state.
 */
import { type ScreenState, type ScreenStatus } from "./live-scene";

export type ScreenDemo = {
  id: string;
  label: string;
  state: ScreenState;
  status: ScreenStatus;
  ageS: number;
  quietHours: boolean;
  /** Start with the bridge already up, as the Pi's demo GIFs do. */
  raised?: boolean;
};

const base = (): ScreenState => ({
  status: "ok",
  camera: { ok: true, fps: 14.9 },
  telemetry: { cpu_temp_c: 52.0, input_voltage_v: 5.08, throttled: { under_voltage_now: false } },
  bridge: { position: "closed" },
  traffic: { northbound: { level: "moderate" }, southbound: { level: "light" } },
  boat: { present: false, direction: null },
  recording: { recording: false },
  weather: { ok: true, kind: "rain", precipitation_mm: 0.6, visibility_m: 9000 },
});

const demo = (over: Partial<ScreenState>): ScreenState => {
  const st = base() as Record<string, unknown>;
  for (const [k, v] of Object.entries(over)) {
    const cur = st[k];
    st[k] =
      cur && typeof cur === "object" && v && typeof v === "object" && !Array.isArray(v)
        ? { ...(cur as object), ...(v as object) }
        : v;
  }
  return st as ScreenState;
};

const clear = { kind: "clear", precipitation_mm: 0.0, visibility_m: 20000 };

export const SCREEN_DEMOS: ScreenDemo[] = [
  { id: "live-ok", label: "All good", state: demo({}), status: "ok", ageS: 1, quietHours: false },
  {
    id: "live-boat",
    label: "Bridge open, boat passing",
    state: demo({
      bridge: { position: "open" },
      opening: { position: "open", wait: { remainingMinutes: 3.6 } },
      boat: { present: true, direction: "w2e" },
      recording: { recording: true },
    }),
    status: "ok",
    ageS: 1,
    quietHours: false,
    raised: true,
  },
  {
    id: "live-heavy-traffic",
    label: "Heavy traffic",
    state: demo({ traffic: { northbound: { level: "heavy" }, southbound: { level: "heavy" } } }),
    status: "ok",
    ageS: 1,
    quietHours: false,
  },
  {
    id: "live-hot-lowpower",
    label: "Hot and low power",
    state: demo({
      status: "degraded",
      telemetry: { cpu_temp_c: 82.0, input_voltage_v: 4.71, throttled: { under_voltage_now: true } },
    }),
    status: "degraded",
    ageS: 1,
    quietHours: false,
  },
  {
    id: "live-camera-down",
    label: "Camera down",
    state: demo({ status: "degraded", camera: { ok: false, fps: 0 } }),
    status: "degraded",
    ageS: 1,
    quietHours: false,
  },
  {
    id: "live-fog",
    label: "Fog",
    state: demo({ weather: { kind: "fog", precipitation_mm: 0.0, visibility_m: 600 } }),
    status: "ok",
    ageS: 1,
    quietHours: false,
  },
  {
    id: "live-downpour",
    label: "Downpour",
    state: demo({ weather: { kind: "heavy_rain", precipitation_mm: 7.0, visibility_m: 3000 } }),
    status: "ok",
    ageS: 1,
    quietHours: false,
  },
  {
    id: "live-snow",
    label: "Snow",
    state: demo({ weather: { kind: "snow", precipitation_mm: 1.0, visibility_m: 5000 } }),
    status: "ok",
    ageS: 1,
    quietHours: false,
  },
  {
    id: "live-storm",
    label: "Storm",
    state: demo({ weather: { kind: "thunderstorm", precipitation_mm: 5.0, visibility_m: 2500 } }),
    status: "ok",
    ageS: 1,
    quietHours: false,
  },
  { id: "live-night", label: "Night", state: demo({ weather: clear }), status: "ok", ageS: 1, quietHours: true },
  { id: "live-offline", label: "Offline", state: demo({}), status: "offline", ageS: 95, quietHours: false },
];
