/**
 * The lofi cyberpunk canal, drawn in code at 120x120 and scaled 2x to the panel. A port of
 * `wth_edge/display/art/lofi.py` from wth-edge-device: keep the two in step.
 *
 * A muted teal night city lit by neon, rain on a wet walkway, and a drawbridge centre stage.
 * Officer Garrison (a mallard in a visor and a shearling-collared coat) leans on the fender of
 * a patrol car on the right; Eugene (a plain mallard) drifts in the canal on the left.
 *
 * `draw(t, look)` returns one frame. `look` holds what to show (see `DEFAULT_LOOK`); the live
 * screen derives it from the device state in `live-scene.ts`.
 */
import {
  BAYER,
  type ColorKey,
  Img,
  LOFI_SIZE as S,
  Sprite,
  c,
  ellipse,
  fdiv,
  line,
  packRgb,
  pmod,
  polygon,
  put,
  rectangle,
  rgbOf,
  stamp,
  text,
} from "./kit";
import { PyRandom } from "./py-random";

// Officer Garrison, leaning back on the patrol car with a coffee.
const LEAN = new Sprite(`
........pp.pp.................
.......peepeeppppppp..........
......peeeeeeeeeeeeep.........
.....peeeeHHHeeeeeep..........
.....peepHHHHHHHHHHp..........
......pppHHHHHHHHHHHp.........
........pHHHHHHHHHHHp.........
.......pKKKKKKKKKKKKp.........
.....YYpFQQQQQQWQQQp..........
....YOYpKQQQQQQQQQQp..........
.....pYppHHHHHHHHHp...........
.......pHHHHHHHHHHp...........
........pHHHHHHHHp............
........gMMMMMMMMMg...........
.....gMgMMgvvzzvvMMgMMg.......
....gMMgvvvvvzzvvvvgMMMg......
....MMgvAvvvvzzvvvvvgMMg......
...WWvvAvvYvvzzvvvvvvvgM......
..WWWAvvAvvvvzzvvvvvvvAv......
..WWvAvvAvvvvzzvvvvvvvvv......
...vvAvvvvvvAAzAAvvvvvvvv.....
....vvvvvvvvAAzAAvvvvvvvv.....
.....vvvvvvvAAzAAvvvvvxxv.....
.....vvvvvvvAAzAAvvvvvxxv.....
......vvvvvvAAzAAvvvvvvv......
......vvvvvvAAzAAvvvvvvv......
......vvvvvvAzAAvvvvvvv.......
......vvvvvvAzAAvvvvvvv.......
......vvvvvvvvvvvvvvvvv.......
.......vvvvvvvvvvvvvvv........
.......vvvvvvvvvvvvvvv........
......yzzzz..yzzzz............
.....yzzzz..yzzzz.............
.....yzzzz..yzzzz.............
....yzzzz..yzzzz..............
....yzzzz..yzzzz..............
...yzzzz..yzzzz...............
...yzzzz.yzzzz................
..yzzzz.yzzzz.................
..yzzzzzzzzz..................
..yzzzzzzzz...................
.yzzzz.yzzz...................
.yzzz..yzzz...................
wwwww..wwww...................
wwwwww.wwwww..................
`);

const EUGENE = new Sprite(`
....pHHHp...
...pHHHHHp..
.OOOpKHHHp..
....pHHHp...
.....pWWp...
..gBBgggggggx
.gBBgggggggggx
..xxxxxxxxxxx.
`);

const EUGENE_ALOOF = new Sprite(`
....pHHHp...
...pHHHHHp..
...pHpHHHp..
.OOOppHHHp..
.....pWWp...
..gBBgggggggx
.gBBgggggggggx
..xxxxxxxxxxx.
`);

const EUGENE_DABBLE = new Sprite(`
.........gggx
........gggxx
..gBBggggggx.
.gBBgggggggx.
..xxxxxxxxxx.
`);

const EUGENE_SLEEP = new Sprite(`
.....pHHHp...
....pHHHHHp..
..gBBOOHHHpgx
.gBBgggggggggx
..xxxxxxxxxxx.
`);

const EUGENE_ALERT = new Sprite(`
....pHHHp...
...pHKHHHp..
.OOOpWHHHp..
....pHHHp...
....pHHHp...
.....pWWp...
..gBBgggggggx
.gBBgggggggggx
..xxxxxxxxxxx.
`);

const BOAT = new Sprite(`
..............i...........
..............iQ..........
..............iQQ.........
........xxxxxxiQQQ........
........xooxooxiQQ........
........xxxxxxxxxx........
.....xxxxxxxxxxxxxxxx.....
.....xkkkkkkkkkkkkkkxx....
xxxxxxkkkkkkkkkkkkkkkxxxx.
xkkkkkkkkkkkkkkkkkkkkkkkxx
.xFFFFFFFFFFFFFFFFFFFFFFx.
..xaaaaaaaaaaaaaaaaaaaax..
....xxxxxxxxxxxxxxxxxx....
`);

const ZZ = new Sprite(`
QQQ
..Q
.Q.
Q..
QQQ
`);


export const GX = 72; // where Garrison stands (top-left of his sprite)
export const GY = 57;

/** The look of one frame. `live-scene.ts` fills it from the device state. */
export type Look = {
  lift: number; // 0 closed .. 1 fully raised drawbridge leaves
  boatX: number | null; // x of the boat's bow in art pixels, or null for no boat
  ring: ColorKey; // rim ring colour (status)
  camOk: boolean; // camera streaming; false puts static on the visor
  hot: boolean; // CPU hot: heat shimmer
  brownout: boolean; // under-voltage: a flickering band
  rec: boolean; // recording: red dot
  night: boolean; // quiet hours: Garrison and Eugene sleep
  offline: boolean; // device unreachable: the city goes dark
  label: string; // caption strip at the bottom
  labelColor: ColorKey;
  rain: number; // 0 dry, 1 drizzle, 2 downpour
  fog: number; // 0 clear .. 1 thick fog
  snow: boolean;
  storm: boolean; // lightning every twelve frames
  lowvis: boolean; // visibility too low for the detector: scanning visor
  traffic: "flowing" | "standstill" | "unknown";
  density: number; // cars on the bridge while flowing, 0 .. 1
  wait: string; // wait-time text above the bridge, e.g. "WAIT 4M"
};

export const DEFAULT_LOOK: Look = {
  lift: 0,
  boatX: null,
  ring: "Q",
  camOk: true,
  hot: false,
  brownout: false,
  rec: false,
  night: false,
  offline: false,
  label: "",
  labelColor: "o",
  rain: 1,
  fog: 0,
  snow: false,
  storm: false,
  lowvis: false,
  traffic: "flowing",
  density: 0.5,
  wait: "",
};

const SHADE: Record<"f" | "d", [ColorKey, ColorKey]> = { f: ["h", "d"], d: ["f", "a"] };

function building(
  img: Img, x0: number, x1: number, top: number, col: "f" | "d", win: ColorKey[], seed: number, t: number, density: number,
): void {
  const [lit, dark] = SHADE[col];
  rectangle(img, [x0, top, x1, 64], col);
  rectangle(img, [x1 - 2, top, x1, 64], dark); // side face in shadow
  rectangle(img, [x0, top, x0, 64], lit); // lit edge
  rectangle(img, [x0, top, x1 - 2, top], lit); // roof edge
  rectangle(img, [x1 - 2, top + 1, x1, top + 1], col);
  const rng = new PyRandom(seed);
  for (let y = top + 2; y < 64; y += 3) {
    for (let x = x0 + 2; x < x1 - 3; x += 2) {
      const r = rng.random();
      if (r < density && !(rng.random() < 0.05 && (t + x) % 7 === 0)) {
        put(img, x, y, win[Math.trunc(r * 1000) % win.length]);
      }
    }
  }
}

function eugene(img: Img, t: number, night: boolean, boatX: number | null): void {
  // Eugene drifts, bobs and dabbles, and only ever looks up for one thing: a boat.
  const cycle = t % 48;
  const ex = 8 + Math.trunc(5 * Math.sin(t / 11.0));
  let wl = 76 + (fdiv(t, 5) % 2 ? 1 : 0); // waterline
  let flip = false;
  let sp: Sprite;
  if (boatX !== null && !night) {
    sp = EUGENE_ALERT;
    flip = boatX > ex; // face the boat
    wl -= fdiv(t, 2) % 2 ? 1 : 0;
  } else if (night) {
    sp = EUGENE_SLEEP;
  } else if (cycle >= 30 && cycle < 40) {
    sp = EUGENE_DABBLE;
  } else if ((cycle >= 14 && cycle < 24) || cycle >= 42) {
    sp = EUGENE_ALOOF;
  } else {
    sp = EUGENE;
  }
  stamp(img, sp, ex, wl - sp.h + 1, flip);
  for (let k = ex - 2; k < ex + sp.w + 2; k++) {
    if (pmod(k + t, 3) === 0) put(img, k, wl + 1, "i");
  }
  if (sp === EUGENE_DABBLE) {
    for (let b = 0; b < 3; b++) {
      if ((t + b * 3) % 6 < 3) put(img, ex - 1 - b, wl - 1 - b, "s");
    }
  }
  if (sp === EUGENE_SLEEP) {
    // little z's drifting up and to the right
    for (let k = 0; k < 2; k++) {
      const ph = (t + k * 8) % 16;
      const zx = ex + 8 + fdiv(ph, 3);
      const zy = wl - sp.h - 1 - ph;
      const rows = ph < 8 ? ["QQ", ".Q", "QQ"] : ["mm", ".m", "mm"];
      rows.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) {
          if (row[i] !== ".") put(img, zx + i, zy + j, row[i] as ColorKey);
        }
      });
    }
  }
  if (sp === EUGENE_ALERT) {
    // "!" bubble, bouncing, straight above his head
    const bob = fdiv(t, 3) % 2 ? 1 : 0;
    const bx0 = ex + 2;
    const by0 = wl - sp.h - 11 + bob;
    rectangle(img, [bx0, by0, bx0 + 6, by0 + 8], "K", "F");
    rectangle(img, [bx0 + 3, by0 + 2, bx0 + 3, by0 + 5], "Y");
    put(img, bx0 + 3, by0 + 7, "Y");
    put(img, bx0 + 2, by0 + 9, "F");
  }
}

const scaleRgb = (v: number, num: number, den: number) => {
  const [r, g, b] = rgbOf(v);
  return packRgb(fdiv(r * num, den), fdiv(g * num, den), fdiv(b * num, den));
};

/** One 120x120 frame of the canal at animation tick `t` with the given look. */
export function draw(t: number, partial: Partial<Look> = {}): Img {
  const st: Look = { ...DEFAULT_LOOK, ...partial };
  const img = new Img(S, S, c("a"));

  // sky: deep teal gradient with dithering
  for (let y = 0; y < 72; y++) {
    const amt = y / 72;
    for (let x = 0; x < S; x++) img.set(x, y, BAYER[y % 4][x % 4] < amt * 16 ? c("d") : c("a"));
  }
  if (st.rain === 0 && !st.snow && !st.fog) {
    const stars = [[12, 8], [30, 4], [52, 10], [70, 3], [90, 7], [104, 14], [40, 16], [82, 18]];
    stars.forEach(([sx, sy], k) => {
      if ((t + k * 3) % 10 < 7) put(img, sx, sy, k % 2 ? "W" : "i");
    });
  }
  const nightDim = st.night ? 0.4 : 1;
  // far towers (lighter teal, hazy)
  const far: [number, number, number, number][] = [
    [0, 14, 18, 1], [14, 30, 30, 2], [30, 40, 10, 3], [40, 58, 26, 4],
    [58, 70, 6, 5], [70, 86, 20, 6], [86, 102, 34, 7], [102, 120, 14, 8],
  ];
  for (const [x0, x1, top, seed] of far) {
    building(img, x0, x1, top, "f", ["h", "i", "h"], seed, t, st.offline ? 0.05 : 0.25 * nightDim);
  }
  // antenna lights
  for (const [x, y] of [[34, 9], [62, 5], [108, 13]]) put(img, x, y, (t + x) % 10 < 5 ? "R" : "f");
  // near towers (darker, sharp windows)
  const near: [number, number, number, number, ColorKey[]][] = [
    [4, 22, 40, 11, ["Q", "o", "d"]], [24, 36, 48, 12, ["l", "Q", "d"]],
    [84, 100, 44, 13, ["o", "Q", "l"]], [100, 120, 38, 14, ["Q", "d", "m"]],
  ];
  for (const [x0, x1, top, seed, win] of near) {
    const density = st.offline ? 0.05 : 0.45 * nightDim * (st.brownout && t % 3 ? 0.5 : 1);
    building(img, x0, x1, top, "d", win, seed, t, density);
  }
  // neon strips on the near towers, and the vertical sign
  rectangle(img, [100, 40, 101, 60], "l");
  rectangle(img, [110, 46, 111, 66], "Q");
  rectangle(img, [8, 42, 9, 56], "o");
  [..."HUTCH"].forEach((ch, k) => text(img, ch, 104, 42 + k * 6, "l"));

  // haze band behind the bridge so it separates from the towers
  for (let y = 34; y < 66; y++) {
    const amt = (y - 34) / 32;
    for (let x = 0; x < S; x++) {
      if (BAYER[y % 4][x % 4] < amt * 10) put(img, x, y, st.hot && (x + y) % 2 ? "w" : "f");
    }
  }
  // drawbridge: two towers, a split deck with both leaves, lamps along the deck. Lit from the left.
  const deckY = 58;
  const lx = 20;
  const rx = 78;
  for (const tx of [lx, rx]) {
    rectangle(img, [tx, 38, tx + 6, 70], "h");
    rectangle(img, [tx, 38, tx, 70], "i"); // lit edge
    rectangle(img, [tx + 5, 38, tx + 6, 70], "d"); // shadow face
    rectangle(img, [tx - 1, 36, tx + 7, 37], "i"); // cap
    rectangle(img, [tx - 1, 38, tx + 7, 38], "a"); // shadow under the cap
    rectangle(img, [tx + 2, 33, tx + 4, 35], st.lift > 0 ? (fdiv(t, 2) % 2 ? "F" : "Y") : "d"); // warning lamp
    rectangle(img, [tx + 1, 42, tx + 4, 46], "d"); // operator window
    put(img, tx + 2, 43, "o");
  }
  // fixed approach spans
  for (const [x0, x1] of [[0, lx], [rx + 6, S]]) {
    rectangle(img, [x0, deckY, x1, deckY], "i");
    rectangle(img, [x0, deckY + 1, x1, deckY + 3], "f");
    rectangle(img, [x0, deckY + 4, x1, deckY + 4], "a");
  }
  // the two leaves, hinged at the towers
  const lift = st.lift * 1.1;
  const span = (rx - lx - 7) / 2;
  for (const [pivot, sign] of [[lx + 7, 1], [rx - 1, -1]]) {
    const tipx = pivot + sign * span * Math.cos(lift);
    const tipy = deckY - span * Math.sin(lift);
    polygon(img, [pivot, deckY, tipx, tipy, tipx, tipy + 5, pivot, deckY + 5], "f");
    line(img, [pivot, deckY, tipx, tipy], "i");
    line(img, [pivot, deckY + 1, tipx, tipy + 1], "h");
    line(img, [pivot, deckY + 4, tipx, tipy + 4], "d");
    line(img, [pivot, deckY + 5, tipx, tipy + 5], "a");
    for (let k = 1; k < 6; k++) {
      const fx = pivot + (sign * span * Math.cos(lift) * k) / 6;
      const fy = deckY - (span * Math.sin(lift) * k) / 6;
      line(img, [fx, fy - 1, fx, fy - 4], "x");
      put(img, Math.trunc(fx), Math.trunc(fy) - 5, (t + k) % 6 ? "Q" : "W");
    }
    // counterweight below the pivot, swinging back into the tower
    rectangle(img, [pivot - sign - 2, deckY + 6, pivot - sign + 1, deckY + 12], "d");
  }

  // traffic on the deck. Flowing: two lanes stream across, spacing set by density. Standstill
  // (bridge not closed): cars queue at the gates with brake lights pulsing. Unknown: empty deck.
  const car = (x: number, y: number, heading: number, stopped = false, farLane = false) => {
    const w = farLane ? 4 : 5;
    rectangle(img, [x, y, x + w - 1, y + 1], farLane ? "k" : "x");
    rectangle(img, [x + 1, y - 1, x + w - 2, y - 1], "j"); // roof
    const [head, tail] = heading > 0 ? [x + w - 1, x] : [x, x + w - 1];
    put(img, head, y + 1, "T"); // headlight
    put(img, tail, y + 1, !stopped || fdiv(t, 3) % 2 ? "R" : "w"); // tail / brake light
  };
  if (st.traffic === "flowing" && st.lift === 0) {
    const spacing = Math.trunc(26 - 16 * st.density);
    const speed = st.density < 0.7 ? 3 : 1;
    for (let k = 0; k < S + 40; k += spacing) car(((k + t * speed) % (S + 30)) - 15, 55, +1);
    for (let k = 0; k < S + 40; k += spacing + 5) car(S + 10 - ((k + t * speed) % (S + 30)), 53, -1, false, true);
  } else if (st.traffic === "standstill") {
    for (let k = 0; k < 4; k++) {
      car(lx - 10 - k * 7, 55, +1, true);
      car(rx + 12 + k * 7, 53, -1, true, true);
    }
    for (const gx of [lx - 4, rx + 9]) {
      for (let yy = 49; yy < 57; yy++) put(img, gx, yy, yy % 2 ? "Y" : "K"); // gate arms down
    }
  }
  // traffic barrier lights on the approaches
  for (let x = 4; x < lx; x += 8) put(img, x, deckY - 1, (t + x) % 8 < 5 ? "o" : "f");
  for (let x = rx + 8; x < S; x += 8) put(img, x, deckY - 1, (t + x) % 8 < 5 ? "o" : "f");

  // canal water with reflections
  rectangle(img, [0, 64, S, 80], "a");
  const plain = [c("a"), c("d"), c("f")];
  for (let y = 65; y < 80; y++) {
    const wob = Math.trunc(2 * Math.sin((y + t) / 2.5));
    for (let x = 0; x < S; x++) {
      const sy = 64 - (y - 64) * 2;
      if (sy >= 0 && sy < 72) {
        const src = img.get(pmod(x + wob, S), sy);
        if (!plain.includes(src) && (x + y + t) % 2 === 0) img.set(x, y, scaleRgb(src, 3, 5));
      }
    }
  }
  if (st.boatX !== null) {
    const bx = Math.trunc(st.boatX);
    stamp(img, BOAT, bx, 64);
    for (let k = bx - 6; k < bx; k++) {
      if (pmod(k + t, 2) === 0) put(img, k, 75, "i"); // wake
    }
    put(img, bx + 10, 68, fdiv(t, 2) % 2 ? "W" : "o"); // cabin light
  }
  eugene(img, t, st.night || st.offline, st.boatX);

  // walkway: wet asphalt with neon streaks
  rectangle(img, [0, 80, S, S], "r");
  for (let y = 81; y < S; y += 3) {
    for (let x = 0; x < S; x += 5) {
      if ((fdiv(x, 5) + y) % 3 === 0) put(img, x, y, "t");
    }
  }
  // railing
  rectangle(img, [0, 78, S, 79], "x");
  rectangle(img, [0, 80, S, 80], "t");
  for (let x = 2; x < S; x += 8) {
    rectangle(img, [x, 79, x, 84], "t");
    rectangle(img, [x - 1, 79, x - 1, 84], "x");
  }
  // street lamp
  rectangle(img, [24, 74, 25, 104], "t");
  rectangle(img, [20, 73, 29, 74], "W");

  // a patrol car nosing in from the right edge; Garrison leans back on the front fender
  const gx = GX;
  const gy = GY;
  const ground = 104;
  const nose = 62;
  polygon(img, [nose, 88, nose + 2, 82, nose + 26, 80, nose + 34, 70, S, 68, S, 98, nose, 98], "k");
  polygon(img, [nose + 26, 80, nose + 34, 70, S, 68, S, 80], "j"); // cabin
  polygon(img, [nose + 27, 79, nose + 34, 71, nose + 44, 70, nose + 38, 79], "i"); // windscreen
  line(img, [nose + 2, 82, nose + 26, 80], "x"); // lit hood edge
  line(img, [nose + 34, 70, S, 68], "x"); // roof edge
  rectangle(img, [nose, 90, S, 91], "W"); // white side stripe
  rectangle(img, [nose, 95, S, 98], "z"); // sill shadow
  rectangle(img, [nose + 44, 82, nose + 45, 96], "a"); // door line
  [..."PD"].forEach((ch, k) => text(img, ch, nose + 36 + k * 4, 84, "W")); // door lettering
  // light bar: cyan/magenta halves flash
  rectangle(img, [nose + 36, 64, S, 67], "t");
  rectangle(img, [nose + 36, 64, nose + 43, 66], fdiv(t, 2) % 2 ? "Q" : "d");
  rectangle(img, [nose + 44, 64, S, 66], fdiv(t, 2) % 2 === 0 ? "F" : "d");
  // headlight and its cone on the wet ground
  rectangle(img, [nose, 84, nose + 2, 87], "M");
  for (let cy = 99; cy < 112; cy++) {
    for (let cx = nose - 2 - (cy - 99) * 3; cx < nose; cx++) {
      if (cx >= 0 && BAYER[cy % 4][cx % 4] < 5) put(img, cx, cy, "t");
    }
  }
  // front wheel
  ellipse(img, [nose + 8, 92, nose + 20, ground], "a");
  ellipse(img, [nose + 11, 95, nose + 17, ground - 3], "x");
  put(img, nose + 13, 97, "a");
  for (let sx = gx - 2; sx < gx + 16; sx++) {
    // cast shadow pooling under his feet
    for (let sy = gy + 44; sy < gy + 48; sy++) {
      if (BAYER[sy % 4][sx % 4] < 9) put(img, sx, sy, "a");
    }
  }
  stamp(img, LEAN, gx, gy);
  // visor glow spills onto the cheek and the cup
  put(img, gx + 8, gy + 10, "o");
  put(img, gx + 3, gy + 17, "o");
  for (let k = 0; k < 3; k++) {
    // steam
    const sx = gx + 2 + ((t + k * 2) % 4 > 1 ? 1 : 0);
    const sy = gy + 15 - k * 2 - fdiv(t % 4, 2);
    put(img, sx, sy, k < 2 ? "o" : "i");
  }
  // ground reflections, flipped and broken up, only onto bare asphalt
  const asphalt = [c("r"), c("t")];
  const skip = [c("r"), c("t"), c("a"), c("x")];
  for (let y = 81; y < S; y++) {
    const srcY = 80 - (y - 80);
    for (let x = 0; x < S; x++) {
      if (srcY < 30 || (x + y + t) % 3 === 0 || (fdiv(y, 2) + fdiv(t, 3)) % 4 === 0) continue;
      if (!asphalt.includes(img.get(x, y))) continue;
      const src = img.get(x, srcY);
      if (skip.includes(src)) continue;
      img.set(x, y, scaleRgb(src, 2, 5));
    }
  }

  // rain: thin pale streaks
  const rng = new PyRandom(5);
  const nRain = st.night || st.offline || st.snow ? 0 : Math.trunc(70 * st.rain);
  for (let n = 0; n < nRain; n++) {
    const x0 = rng.randrange(S);
    const y0 = rng.randrange(S);
    const sp = st.rain <= 1 ? rng.choice([3, 4, 5]) : rng.choice([6, 7, 8]);
    const y = (y0 + t * sp) % S;
    const x = pmod(x0 - fdiv(t * sp, st.rain <= 1 ? 4 : 2), S);
    for (let k = 0; k < (st.rain <= 1 ? 3 : 6); k++) put(img, x - fdiv(k, 2), y - k, k === 0 ? "i" : "h");
    if (st.rain > 1 && y > 100 && (x + t) % 3 === 0) {
      // splashes on the walkway
      put(img, x - 1, y, "i");
      put(img, x + 1, y, "i");
    }
  }
  if (st.snow) {
    for (let n = 0; n < 60; n++) {
      const x0 = rng.randrange(S);
      const y0 = rng.randrange(S);
      const sp = rng.choice([1, 1, 2]);
      const y = (y0 + t * sp) % S;
      const x = pmod(x0 + Math.trunc(2 * Math.sin((y + x0) / 6)), S);
      put(img, x, y, sp === 2 ? "W" : "g");
    }
    // settled snow on the flat edges: railing, car hood and roof, bridge deck
    rectangle(img, [0, 77, S, 77], "W");
    line(img, [nose + 2, 81, nose + 26, 79], "W");
    line(img, [nose + 34, 69, S, 67], "W");
    rectangle(img, [0, deckY - 1, lx, deckY - 1], "W");
    rectangle(img, [rx + 6, deckY - 1, S, deckY - 1], "W");
  }
  if (st.storm && t % 12 < 2) {
    // lightning: the sky and the water go pale for two frames
    for (let y = 0; y < 80; y++) {
      for (let x = 0; x < S; x++) {
        const [r, g, b] = rgbOf(img.get(x, y));
        img.set(x, y, packRgb(Math.min(255, r + 90), Math.min(255, g + 100), Math.min(255, b + 110)));
      }
    }
    line(img, [70 - t, 0, 66, 18, 72, 20, 60, 44], "W");
  }
  if (st.fog > 0) {
    // depth fog: heavy on the far towers, lighter on the bridge, light up close
    const [fr, fg, fb] = rgbOf(c("h"));
    for (let y = 0; y < S; y++) {
      const depth = y < 50 ? 1.0 : y < 64 ? 0.75 : y < 80 ? 0.5 : 0.25;
      const f = Math.min(0.92, st.fog * depth);
      for (let x = 0; x < S; x++) {
        const [r, g, b] = rgbOf(img.get(x, y));
        img.set(x, y, packRgb(Math.trunc(r + (fr - r) * f), Math.trunc(g + (fg - g) * f), Math.trunc(b + (fb - b) * f)));
      }
    }
    // fog bank drifting across the canal
    for (let x = 0; x < S; x++) {
      const yy = 70 + Math.trunc(3 * Math.sin((x + t * 2) / 9));
      for (let k = 0; k < 4; k++) {
        if (BAYER[(yy + k) % 4][x % 4] < 10 - k * 2) put(img, x, yy + k, "i");
      }
    }
  }
  if (st.lowvis) {
    // the detector can't see the bridge: the visor shows a scanning bar
    for (let vx = gx + 8; vx < gx + 19; vx++) {
      for (const vy of [gy + 8, gy + 9]) put(img, vx, vy, (vx + t * 2) % 11 === 0 ? "Y" : "z");
    }
  }
  // visor: static when the camera is down, dim at night, dead when offline
  if (!st.camOk || st.offline || st.night) {
    for (let vx = gx + 8; vx < gx + 19; vx++) {
      for (const vy of [gy + 8, gy + 9]) {
        if (st.offline || st.night) put(img, vx, vy, st.offline ? "y" : "m");
        else if ((vx * 7 + t * 3 + vy) % 5 < 2) put(img, vx, vy, (vx + t) % 9 === 0 ? "R" : "x");
        else put(img, vx, vy, "z");
      }
    }
  }
  if (st.night) {
    for (let k = 0; k < 2; k++) {
      const ph = (t + k * 8) % 16;
      stamp(img, ZZ, gx + 20 + fdiv(ph, 4), gy - 2 - ph);
    }
  }
  if (st.rec && t % 6 < 4) rectangle(img, [104, 38, 106, 40], "R");
  if (st.brownout && t % 7 === 3) {
    // power stutter: shift a band sideways
    const y0 = 20 + ((t * 13) % 70);
    const band: number[] = [];
    for (let y = y0; y < y0 + 3; y++) for (let x = 0; x < S; x++) band.push(img.get(x, y));
    for (let j = 0; j < 3; j++) {
      for (let x = 0; x + 3 < S; x++) img.set(x + 3, y0 + j, band[j * S + x]);
    }
  }
  if (st.offline) {
    for (let k = 0; k < img.px.length; k++) {
      const [r, g, b] = rgbOf(img.px[k]);
      img.px[k] = packRgb(Math.trunc(r * 0.5), Math.trunc(g * 0.4), Math.trunc(b * 0.5));
    }
  }
  if (st.wait) {
    const tw = st.wait.length * 4 - 1;
    rectangle(img, [60 - fdiv(tw, 2) - 3, 12, 60 + fdiv(tw, 2) + 2, 20], "a");
    text(img, st.wait, 60 - fdiv(tw, 2), 14, "Y");
  }
  if (st.label) {
    const tw = st.label.length * 4 - 1;
    rectangle(img, [60 - fdiv(tw, 2) - 3, 103, 60 + fdiv(tw, 2) + 2, 111], "a");
    text(img, st.label, 60 - fdiv(tw, 2), 105, st.offline ? "R" : st.labelColor);
  }
  return img;
}
