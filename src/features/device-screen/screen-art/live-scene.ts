/**
 * The lofi canal drawn live from the device state, the same way the Pi's round screen draws it.
 * A port of `wth_edge/display/art/live.py` and the `rim`/`scanlines` steps of `scenes.py` from
 * wth-edge-device: keep the two in step.
 *
 * What each piece of telemetry looks like:
 *
 * - ring colour   overall status: cyan ok, amber degraded, red offline, lavender starting
 * - drawbridge    eases towards the bridge position; the warning lamp flashes while it is up
 * - wait time     the remaining minutes of an opening, printed above the bridge
 * - traffic       cars flow at the detector's density; they queue while the bridge is not closed
 * - boat          crosses the canal; Eugene shouts "!" while it does
 * - visor         static when the camera is down; a scanning bar when the weather hides the bridge
 * - weather       rain, downpour, fog, snow and lightning
 * - city          browns out on under-voltage; goes dark when offline
 * - red dot       recording
 * - caption       one reading at a time: temperature, voltage, camera fps, warnings
 * - night         both ducks sleep (unless something is happening) and the city dims
 */
import { type ColorKey, Img, LOFI_SIZE, c, finish, fdiv, packRgb, rgbOf, ring } from "./kit";
import { type Look, draw } from "./lofi";

/** The parts of the Pi's `state.json` the screen reads, in the Pi's own field names. */
export type ScreenState = {
  status?: string;
  camera?: { ok?: boolean; fps?: number | null };
  telemetry?: {
    cpu_temp_c?: number | null;
    input_voltage_v?: number | null;
    throttled?: { under_voltage_now?: boolean | null } | null;
  };
  bridge?: { position?: string };
  opening?: { position?: string; wait?: { remainingMinutes?: number | null } | null };
  traffic?: Record<string, { level?: string } | null>;
  boat?: { present?: boolean; direction?: string | null };
  recording?: { recording?: boolean };
  weather?: ScreenWeather | null;
};

export type ScreenWeather = {
  ok?: boolean;
  kind?: string | null;
  precipitation_mm?: number | null;
  visibility_m?: number | null;
  lowvis_below_m?: number | null;
};

/** `overall()` on the Pi: "ok", "degraded", "starting", "offline" or "waiting" (no state yet). */
export type ScreenStatus = string;

export const SCREEN_FPS = 8;
const STATUS_RING: Record<string, ColorKey> = { ok: "Q", degraded: "Y", offline: "R" };
const MOVING = ["opening", "closing"];
const TICKER_FRAMES = 12; // each reading stays up for 1.5 s at 8 fps
const COOL_C = 50.0;
const HOT_C = 80.0;
const DENSITY: Record<string, number> = { light: 0.25, moderate: 0.55, heavy: 0.9 };
const BOAT_W = 26;
const SCANLINE_DIM = 0.6;
const SCANLINE_EVERY = 4;

const heat = (tempC: number | null | undefined) =>
  tempC === null || tempC === undefined ? null : Math.max(0, Math.min(1, (tempC - COOL_C) / (HOT_C - COOL_C)));

/** Python's `round()`: halves go to the even neighbour. */
const roundHalfEven = (v: number) => {
  const f = Math.floor(v);
  const d = v - f;
  if (d > 0.5) return f + 1;
  if (d < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
};

const cToF = (c: number) => (c * 9) / 5 + 32;

/** (text, colour) readings for the caption strip, shown one at a time. */
export function tickerItems(
  state: ScreenState | null,
  status: ScreenStatus,
  ageS: number | null,
  tempUnit = "F",
): [string, ColorKey][] {
  if (status === "offline") {
    return [["OFFLINE", "R"], ...(ageS !== null ? [[`NO UPDATE ${Math.trunc(ageS)}S`, "x"] as [string, ColorKey]] : [])];
  }
  if (status === "waiting" || state === null) return [["STARTING", "m"]];
  const items: [string, ColorKey][] = [];
  const tel = state.telemetry ?? {};
  const unit = tempUnit.toUpperCase();
  if (tel.cpu_temp_c !== null && tel.cpu_temp_c !== undefined) {
    const val = unit === "F" ? cToF(tel.cpu_temp_c) : tel.cpu_temp_c;
    items.push([`${roundHalfEven(val)}${unit}`, (heat(tel.cpu_temp_c) ?? 0) >= 0.75 ? "R" : "o"]);
  }
  if (tel.input_voltage_v !== null && tel.input_voltage_v !== undefined) {
    items.push([`${tel.input_voltage_v.toFixed(2)}V`, "o"]);
  }
  const cam = state.camera ?? {};
  items.push(cam.ok ? [`${roundHalfEven(cam.fps ?? 0)}FPS`, "o"] : ["CAM DOWN", "R"]);
  if (tel.throttled?.under_voltage_now) items.push(["LOW PWR", "Y"]);
  const boat = state.boat ?? {};
  if (boat.present) {
    const d = (boat.direction ?? "").toUpperCase();
    items.push([d.length === 3 ? `BOAT ${d[0]}-${d[2]}` : "BOAT", "Y"]);
  }
  const pos = String(state.bridge?.position ?? "unknown").toLowerCase();
  const label: Record<string, string> = { closed: "BRIDGE DOWN", open: "BRIDGE OPEN", opening: "OPENING", closing: "CLOSING" };
  items.push([label[pos] ?? "BRIDGE ?", pos === "closed" ? "Q" : label[pos] === undefined ? "x" : "Y"]);
  const w = weatherText(state.weather);
  if (w !== null) items.push(w);
  if (state.recording?.recording) items.push(["REC", "R"]);
  return items;
}

/** One short weather reading, or null when there is nothing worth saying. */
export function weatherText(weather: ScreenWeather | null | undefined): [string, ColorKey] | null {
  if (!weather || !okOf(weather)) return null;
  const look = weatherLook(weather);
  if (look.lowvis) return [`VIS ${Math.trunc(weather.visibility_m ?? 0)}M`, "Y"];
  if (look.storm) return ["STORM", "Y"];
  if (look.snow) return ["SNOW", "i"];
  if (look.rain >= 2) return ["HEAVY RAIN", "i"];
  if (look.fog >= 0.5) return ["FOG", "i"];
  return null;
}

/** `weather.get("ok", True)`: a missing flag counts as ok. */
const okOf = (weather: ScreenWeather) => (weather.ok === undefined ? true : Boolean(weather.ok));

type WeatherLook = Pick<Look, "rain" | "fog" | "snow" | "storm" | "lowvis">;

/** Map a weather sample to the scene's rain, fog, snow, storm and lowvis. */
export function weatherLook(weather: ScreenWeather | null | undefined): WeatherLook {
  const look: WeatherLook = { rain: 1.0, fog: 0.0, snow: false, storm: false, lowvis: false };
  if (!weather || !okOf(weather)) return look;
  const kind = String(weather.kind ?? "");
  const mm = Number(weather.precipitation_mm ?? 0);
  look.rain = ["clear", "cloudy", "fog"].includes(kind) && mm < 0.1 ? 0.0 : kind === "heavy_rain" || mm >= 4 ? 2.0 : 1.0;
  look.snow = kind === "snow";
  look.storm = kind === "thunderstorm";
  if (weather.visibility_m !== null && weather.visibility_m !== undefined) {
    const vis = Number(weather.visibility_m);
    look.fog = Math.max(0, Math.min(1, (4000 - vis) / 3500)); // 4 km clear .. 500 m thick
    look.lowvis = vis < Number(weather.lowvis_below_m || 1000);
  } else if (kind === "fog") {
    look.fog = 0.8;
  }
  return look;
}

/** The scene's thin status ring, drawn on the 120 px canvas just inside the circle. */
export function rim(img: Img, color: ColorKey): void {
  ring(img, "a", 1);
  const size = img.width;
  const a = c("a");
  const rgb = c(color);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if ((x + y) % 2 === 0) continue;
      const dx = x + 0.5 - size / 2;
      const dy = y + 0.5 - size / 2;
      const d = (dx * dx + dy * dy) ** 0.5;
      if (size / 2 - 1.5 <= d && d <= size / 2 && img.get(x, y) === a) img.set(x, y, rgb);
    }
  }
}

/** Darken one screen row in four, like a CRT. Works on the 240x240 image. */
export function scanlines(img: Img): Img {
  for (let y = SCANLINE_EVERY - 1; y < img.height; y += SCANLINE_EVERY) {
    for (let x = 0; x < img.width; x++) {
      const [r, g, b] = rgbOf(img.get(x, y));
      img.set(x, y, packRgb(Math.trunc(r * SCANLINE_DIM), Math.trunc(g * SCANLINE_DIM), Math.trunc(b * SCANLINE_DIM)));
    }
  }
  return img;
}

/**
 * The scene's memory between frames: the animation tick, how far the bridge has lifted, where
 * the boat is and which caption is up. Call `frame` about `SCREEN_FPS` times a second.
 */
export class LiveScene {
  t = 0;
  lift = 0.0;
  boatX = -BOAT_W;
  scroll = 0;

  constructor(public tempUnit = "F") {}

  /** Turn the device state into the scene's look. `quietHours` is the Pi's night window. */
  look(state: ScreenState | null, status: ScreenStatus, quietHours: boolean): Partial<Look> {
    const st = state ?? {};
    const live = status !== "offline" && status !== "waiting";
    let pos = live ? String(st.bridge?.position ?? "unknown").toLowerCase() : "unknown";
    const opening = live ? (st.opening ?? {}) : {};
    if (opening.position) pos = String(opening.position).toLowerCase();
    const boat = live ? (st.boat ?? {}) : {};
    const camOk = Boolean(st.camera?.ok) && live;
    const tel = st.telemetry ?? {};
    const hot = live ? heat(tel.cpu_temp_c) : null;
    const brownout = Boolean(tel.throttled?.under_voltage_now) && live;
    const rec = Boolean(st.recording?.recording) && live;
    const busy = ["opening", "open", "closing"].includes(pos) || Boolean(boat.present);
    const night = quietHours && !busy && live;

    // the bridge eases towards its real position, slowly while it is moving
    const target = pos === "opening" || pos === "open" ? 1.0 : 0.0;
    const step = MOVING.includes(pos) ? 0.02 : 0.08;
    this.lift += Math.max(-step, Math.min(step, target - this.lift));
    if (Math.abs(this.lift - target) < 1e-9) this.lift = target;

    let boatX: number | null = null;
    if (boat.present) {
      const east = String(boat.direction || "w2e").toLowerCase().startsWith("w");
      this.boatX = this.boatX < LOFI_SIZE + BOAT_W ? this.boatX + 1.6 : -BOAT_W;
      boatX = east ? this.boatX : LOFI_SIZE - this.boatX;
    } else {
      this.boatX = -BOAT_W;
    }

    // traffic: the web app's rule, standstill unless the bridge is closed
    let traffic: Look["traffic"] = "unknown";
    let density = 0.5;
    const levels = live ? Object.values(st.traffic ?? {}).map((lane) => String(lane?.level ?? "unknown")) : [];
    const known = levels.filter((lv) => lv in DENSITY);
    if (pos !== "closed" && pos !== "unknown") {
      traffic = known.length ? "standstill" : "unknown";
    } else if (known.length) {
      traffic = "flowing";
      density = Math.max(...known.map((lv) => DENSITY[lv]));
    } else if (pos === "closed") {
      traffic = "flowing"; // bridge down and no traffic detector: light flow
      density = 0.3;
    }

    let wait = "";
    if (["opening", "open", "closing"].includes(pos)) {
      const mins = opening.wait?.remainingMinutes;
      if (mins !== null && mins !== undefined) wait = `WAIT ${Math.max(1, roundHalfEven(Number(mins)))}M`;
    }

    const look: Partial<Look> = {
      lift: this.lift,
      boatX,
      ring: STATUS_RING[status] ?? "m",
      camOk,
      hot: (hot ?? 0) >= 0.75,
      brownout,
      rec,
      night,
      offline: !live && status === "offline",
      traffic,
      density,
      wait,
      ...(live ? weatherLook(st.weather) : { rain: 0.0 }),
    };
    if (night) look.rain = Math.min(look.rain ?? 1, 1.0);
    return look;
  }

  /** The next 240x240 frame. */
  frame(state: ScreenState | null, status: ScreenStatus, ageS: number | null, quietHours: boolean): Img {
    const t = this.t;
    this.t += 1;
    const look = this.look(state, status, quietHours);
    const items = tickerItems(state, status, ageS, this.tempUnit);
    if (items.length) {
      const k = fdiv(this.scroll, TICKER_FRAMES);
      this.scroll += 1;
      [look.label, look.labelColor] = items[k % items.length];
    }
    const img = draw(t, look);
    const busy = (look.lift ?? 0) > 0 || look.boatX !== null;
    const ringColor = look.ring ?? "m";
    rim(img, busy ? (fdiv(t, 2) % 2 ? "F" : ringColor) : ringColor);
    return scanlines(finish(img));
  }
}
