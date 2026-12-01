/**
 * Pixel art kit for the device screen: palette, ASCII sprites, the 3x5 pixel font and the few
 * drawing calls the scene needs. A port of `wth_edge/display/art/kit.py` from wth-edge-device.
 *
 * Shapes follow Pillow's rules (coordinates truncated to ints, rectangles inclusive, Bresenham
 * lines, Pillow's polygon and ellipse fills) so a frame drawn here matches the Pi's pixel for pixel.
 */

export const PANEL = 240;
export const LOFI_SIZE = 120;

// One palette for every scene. Sprite strings use these letters; "." is transparent.
export const PALETTE = {
  K: [14, 12, 24],
  N: [10, 20, 40],
  n: [24, 40, 76],
  b: [44, 84, 140],
  c: [98, 160, 214],
  s: [170, 214, 240],
  W: [244, 244, 240],
  g: [196, 198, 210],
  G: [112, 114, 132],
  P: [244, 150, 170],
  C: [200, 120, 50],
  O: [232, 168, 84],
  B: [130, 76, 42],
  D: [74, 42, 26],
  E: [33, 209, 159],
  e: [22, 120, 84],
  L: [130, 220, 90],
  Y: [250, 204, 21],
  R: [239, 68, 68],
  M: [255, 244, 196],
  F: [255, 46, 151],
  Q: [0, 236, 255],
  V: [140, 64, 230],
  U: [44, 18, 74],
  u: [20, 8, 36],
  H: [26, 168, 88],
  a: [9, 20, 32],
  d: [16, 38, 56],
  f: [26, 62, 84],
  h: [44, 96, 120],
  i: [84, 150, 170],
  j: [30, 40, 66],
  k: [54, 70, 104],
  l: [255, 120, 200],
  m: [150, 90, 220],
  o: [120, 230, 200],
  p: [12, 70, 50],
  r: [36, 34, 50],
  t: [58, 56, 80],
  w: [200, 70, 70],
  x: [120, 130, 150],
  z: [18, 16, 28],
  y: [34, 30, 48],
  v: [34, 48, 44],
  A: [58, 78, 70],
  T: [255, 235, 150],
} as const;

export type ColorKey = keyof typeof PALETTE;

const PACKED = Object.fromEntries(
  Object.entries(PALETTE).map(([k, [r, g, b]]) => [k, (r << 16) | (g << 8) | b]),
) as Record<ColorKey, number>;

/** A palette colour packed as 0xRRGGBB. */
export const c = (key: ColorKey): number => PACKED[key];

export const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** Python's `%`: the result takes the divisor's sign. */
export const pmod = (a: number, n: number): number => ((a % n) + n) % n;

/** Python's `//` on numbers. */
export const fdiv = (a: number, n: number): number => Math.floor(a / n);

/** An RGB canvas, one packed 0xRRGGBB number per pixel. */
export class Img {
  readonly px: Int32Array;

  constructor(
    readonly width: number,
    readonly height: number,
    fill = 0,
  ) {
    this.px = new Int32Array(width * height).fill(fill);
  }

  get(x: number, y: number): number {
    return this.px[y * this.width + x];
  }

  set(x: number, y: number, rgb: number): void {
    this.px[y * this.width + x] = rgb;
  }
}

export const rgbOf = (v: number): [number, number, number] => [(v >> 16) & 255, (v >> 8) & 255, v & 255];
export const packRgb = (r: number, g: number, b: number): number => (r << 16) | (g << 8) | b;

export function put(img: Img, x: number, y: number, color: ColorKey): void {
  if (x >= 0 && x < img.width && y >= 0 && y < img.height) {
    img.set(x, y, c(color));
  }
}

// ---------------------------------------------------------------- Pillow's primitives

function hline(img: Img, x0: number, y: number, x1: number, rgb: number): void {
  if (y < 0 || y >= img.height) return;
  if (x0 < 0) x0 = 0;
  else if (x0 >= img.width) return;
  if (x1 < 0) return;
  else if (x1 >= img.width) x1 = img.width - 1;
  for (let x = x0; x <= x1; x++) img.set(x, y, rgb);
}

function point(img: Img, x: number, y: number, rgb: number): void {
  if (x >= 0 && x < img.width && y >= 0 && y < img.height) img.set(x, y, rgb);
}

/** Pillow's `line()` in Draw.c: Bresenham, the end point left out. */
function bresenham(img: Img, x0: number, y0: number, x1: number, y1: number, rgb: number): void {
  let dy = y1 - y0;
  let ys = 1;
  if (dy < 0) {
    dy = -dy;
    ys = -1;
  } else if (dy === 0) {
    if (x1 > x0) hline(img, x0, y0, x1 - 1, rgb);
    else if (x0 > x1) hline(img, x1 + 1, y0, x0, rgb);
    return;
  }
  let dx = x1 - x0;
  let xs = 1;
  if (dx < 0) {
    dx = -dx;
    xs = -1;
  }
  if (dx === 0) {
    for (let i = 0; i < dy; i++) {
      point(img, x0, y0, rgb);
      y0 += ys;
    }
  } else if (dx > dy) {
    const n = dx;
    dy += dy;
    let e = dy - dx;
    dx += dx;
    for (let i = 0; i < n; i++) {
      point(img, x0, y0, rgb);
      if (e >= 0) {
        y0 += ys;
        e -= dx;
      }
      e += dy;
      x0 += xs;
    }
  } else {
    const n = dy;
    dx += dx;
    let e = dx - dy;
    dy += dy;
    for (let i = 0; i < n; i++) {
      point(img, x0, y0, rgb);
      if (e >= 0) {
        x0 += xs;
        e -= dy;
      }
      e += dx;
      y0 += ys;
    }
  }
}

/** `ImageDraw.rectangle(box, fill)`: both corners inclusive. */
export function rectangle(img: Img, box: [number, number, number, number], color: ColorKey, outline?: ColorKey): void {
  const [x0, top, x1, bottom] = box.map(Math.trunc);
  const [y0, y1] = top > bottom ? [bottom, top] : [top, bottom];
  const rgb = c(color);
  if (y0 < img.height && y1 >= 0) {
    for (let y = Math.max(0, y0); y <= Math.min(y1, img.height); y++) hline(img, x0, y, x1, rgb);
  }
  if (outline && outline !== color) {
    const o = c(outline);
    hline(img, x0, y0, x1, o);
    hline(img, x0, y1, x1, o);
    bresenham(img, x1, y0 + 1, x1, y1, o);
    bresenham(img, x0, y0 + 1, x0, y1, o);
  }
}

/** `ImageDraw.line(xy, fill)` with width 1: each segment, then the last point. */
export function line(img: Img, xy: number[], color: ColorKey): void {
  const p = xy.map(Math.trunc);
  const rgb = c(color);
  const n = p.length / 2;
  for (let i = 0; i < n - 1; i++) {
    bresenham(img, p[2 * i], p[2 * i + 1], p[2 * i + 2], p[2 * i + 3], rgb);
  }
  if (n > 1) point(img, p[2 * n - 2], p[2 * n - 1], rgb);
}

type Edge = { xmin: number; xmax: number; ymin: number; ymax: number; x0: number; y0: number; dx: number };

const f32 = Math.fround;
const roundUp = (v: number) => (v >= 0 ? Math.floor(f32(v + 0.5)) : -Math.floor(f32(Math.abs(v) + 0.5)));
const roundDown = (v: number) => (v >= 0 ? Math.ceil(f32(v - 0.5)) : -Math.ceil(f32(Math.abs(v) - 0.5)));
const roundf = (v: number) => (v >= 0 ? Math.floor(v + 0.5) : -Math.floor(-v + 0.5));

function addEdge(x0: number, y0: number, x1: number, y1: number): Edge {
  return {
    xmin: Math.min(x0, x1),
    xmax: Math.max(x0, x1),
    ymin: Math.min(y0, y1),
    ymax: Math.max(y0, y1),
    x0,
    y0,
    dx: y0 === y1 ? 0 : f32(f32(x1 - x0) / (y1 - y0)),
  };
}

const edgeX = (e: Edge, y: number) => f32(f32((y - e.y0) * e.dx) + e.x0);

/** `ImageDraw.polygon(xy, fill)`: Pillow's scanline fill (polygon_generic), no outline. */
export function polygon(img: Img, xy: number[], color: ColorKey): void {
  const p = xy.map(Math.trunc);
  const count = p.length / 2;
  const rgb = c(color);
  const edges: Edge[] = [];
  let i = 0;
  for (; i < count - 1; i++) {
    const [x0, y0, x1, y1] = [p[i * 2], p[i * 2 + 1], p[i * 2 + 2], p[i * 2 + 3]];
    if (y0 === y1 && i !== 0 && y0 === p[i * 2 - 1]) {
      const last = edges[edges.length - 1];
      if (x1 > x0 && x0 > p[i * 2 - 2]) {
        last.xmax = x1;
        continue;
      } else if (x1 < x0 && x0 < p[i * 2 - 2]) {
        last.xmin = x1;
        continue;
      }
    }
    edges.push(addEdge(x0, y0, x1, y1));
  }
  if (p[i * 2] !== p[0] || p[i * 2 + 1] !== p[1]) edges.push(addEdge(p[i * 2], p[i * 2 + 1], p[0], p[1]));

  let ymin = img.height - 1;
  let ymax = 0;
  const table: Edge[] = [];
  for (const e of edges) {
    ymin = Math.min(ymin, e.ymin);
    ymax = Math.max(ymax, e.ymax);
    if (e.ymin === e.ymax) {
      hline(img, e.xmin, e.ymin, e.xmax, rgb);
      continue;
    }
    table.push(e);
  }
  ymin = Math.max(ymin, 0);
  ymax = Math.min(ymax, img.height);
  for (let y = ymin; y <= ymax; y++) {
    const xx: number[] = [];
    for (let k = 0; k < table.length; k++) {
      const cur = table[k];
      if (y < cur.ymin || y > cur.ymax) continue;
      xx.push(edgeX(cur, y));
      if (y === cur.ymax && y < ymax) {
        xx.push(xx[xx.length - 1]);
      } else if ((y === cur.ymin || y === cur.ymax) && cur.dx !== 0) {
        // connect discontiguous corners
        for (let m = 0; m < k; m++) {
          const other = table[m];
          if ((y !== other.ymin && y !== other.ymax) || other.dx === 0) continue;
          if (roundf(xx[xx.length - 1]) === roundf(edgeX(other, y))) {
            const offset = y === cur.ymax ? -1 : 1;
            const adj = edgeX(cur, y + offset);
            if (y + offset >= other.ymin && y + offset <= other.ymax) {
              const adjOther = edgeX(other, y + offset);
              const last = xx[xx.length - 1];
              if (last > adj + 1 && last > adjOther + 1) {
                xx[xx.length - 1] = roundf(Math.max(adj, adjOther)) + 1;
              } else if (last < adj - 1 && last < adjOther - 1) {
                xx[xx.length - 1] = roundf(Math.min(adj, adjOther)) - 1;
              }
              break;
            }
          }
        }
      }
    }
    xx.sort((a, b) => a - b);
    for (let k = 1; k < xx.length; k += 2) {
      hline(img, roundUp(xx[k - 1]), y, roundDown(xx[k]), rgb);
    }
  }
}

type Quarter = { a: number; b: number; cx: number; cy: number; ex: number; ey: number; a2: number; b2: number; a2b2: number; finished: boolean };

function quarterInit(a: number, b: number): Quarter {
  if (a < 0 || b < 0) return { a, b, cx: 0, cy: 0, ex: 0, ey: 0, a2: 0, b2: 0, a2b2: 0, finished: true };
  return { a, b, cx: a, cy: b % 2, ex: a % 2, ey: b, a2: a * a, b2: b * b, a2b2: a * a * b * b, finished: false };
}

const quarterDelta = (s: Quarter, x: number, y: number) => Math.abs(s.a2 * y * y + s.b2 * x * x - s.a2b2);

function quarterNext(s: Quarter): [number, number] | null {
  if (s.finished) return null;
  const out: [number, number] = [s.cx, s.cy];
  if (s.cx === s.ex && s.cy === s.ey) {
    s.finished = true;
  } else {
    let nx = s.cx;
    let ny = s.cy + 2;
    let nd = quarterDelta(s, nx, ny);
    if (nx > 1) {
      let d = quarterDelta(s, s.cx - 2, s.cy + 2);
      if (nd > d) {
        nx = s.cx - 2;
        ny = s.cy + 2;
        nd = d;
      }
      d = quarterDelta(s, s.cx - 2, s.cy);
      if (nd > d) {
        nx = s.cx - 2;
        ny = s.cy;
      }
    }
    s.cx = nx;
    s.cy = ny;
  }
  return out;
}

/** `ImageDraw.ellipse(box, fill)`: Pillow's ellipse fill (ellipseNew). */
export function ellipse(img: Img, box: [number, number, number, number], color: ColorKey): void {
  const [x0, y0, x1, y1] = box.map(Math.trunc);
  const a = x1 - x0;
  const b = y1 - y0;
  if (a < 0 || b < 0) return;
  const rgb = c(color);
  const leftmost = a % 2;
  const outer = quarterInit(a, b);
  const first = quarterNext(outer);
  if (!first) return;
  let [pr, py] = first;
  let pl = leftmost;
  const inner = quarterInit(a - 2 * (a + b - 1), b - 2 * (a + b - 1));
  let finished = false;
  const emit = (l: number, yy: number, r: number) =>
    hline(img, x0 + Math.trunc((l + a) / 2), y0 + Math.trunc((yy + b) / 2), x0 + Math.trunc((r + a) / 2), rgb);
  while (!finished) {
    const y = py;
    let l = pl;
    const r = pr;
    let next: [number, number] | null;
    while ((next = quarterNext(outer)) !== null && next[1] <= y) {
      /* skip to the next row */
    }
    if (next === null) finished = true;
    else [pr, py] = next;
    let nextInner: [number, number] | null;
    while ((nextInner = quarterNext(inner)) !== null && nextInner[1] <= y) l = nextInner[0];
    pl = nextInner === null ? leftmost : nextInner[0];
    // the four segments, in the order Pillow emits them (it pops a stack)
    const segs: [number, number, number][] = [];
    if ((l > 0 || l < r) && y > 0) segs.push([l === 0 ? 2 : l, y, r]);
    if (y > 0) segs.push([-r, y, -l]);
    if (l > 0 || l < r) segs.push([l === 0 ? 2 : l, -y, r]);
    segs.push([-r, -y, -l]);
    for (let k = segs.length - 1; k >= 0; k--) emit(...segs[k]);
  }
}

// ---------------------------------------------------------------- sprites

/** An ASCII sprite: one string per row, one palette letter per pixel, "." transparent. */
export class Sprite {
  readonly rows: string[];
  readonly w: number;
  readonly h: number;

  constructor(rows: string | string[]) {
    const list = typeof rows === "string" ? rows.split("\n") : rows;
    this.rows = list.map((r) => r.trim()).filter((r) => r.length > 0);
    this.w = Math.max(...this.rows.map((r) => r.length));
    this.h = this.rows.length;
  }

  flip(): Sprite {
    return new Sprite(this.rows.map((r) => r.padEnd(this.w, ".").split("").reverse().join("")));
  }

  draw(img: Img, x: number, y: number): void {
    this.rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch !== ".") put(img, x + i, y + j, ch as ColorKey);
      }
    });
  }
}

export function stamp(img: Img, sprite: Sprite, x: number, y: number, flip = false): void {
  (flip ? sprite.flip() : sprite).draw(img, x, y);
}

// ---------------------------------------------------------------- 3x5 pixel font
const FONT: Record<string, string> = {
  "A": "010101111101101",
  "B": "110101110101110",
  "C": "011100100100011",
  "D": "110101101101110",
  "E": "111100110100111",
  "F": "111100110100100",
  "G": "011100101101011",
  "H": "101101111101101",
  "I": "111010010010111",
  "J": "001001001101010",
  "K": "101101110101101",
  "L": "100100100100111",
  "M": "101111111101101",
  "N": "110101101101101",
  "O": "010101101101010",
  "P": "110101110100100",
  "Q": "010101101110011",
  "R": "110101110101101",
  "S": "011100010001110",
  "T": "111010010010010",
  "U": "101101101101111",
  "V": "101101101101010",
  "W": "101101101111101",
  "X": "101101010101101",
  "Y": "101101010010010",
  "Z": "111001010100111",
  "0": "111101101101111",
  "1": "010110010010111",
  "2": "110001010100111",
  "3": "110001010001110",
  "4": "101101111001001",
  "5": "111100110001110",
  "6": "011100111101111",
  "7": "111001010010010",
  "8": "111101111101111",
  "9": "111101111001110",
  " ": "000000000000000",
  "!": "010010010000010",
  ".": "000000000000010",
  ":": "000010000010000",
  "-": "000000111000000",
  "?": "110001010000010",
  "'": "010010000000000",
  "/": "001001010100100",
};

/** Draw `s` in the 3x5 font with its top-left corner at (x, y). */
export function text(img: Img, s: string, x: number, y: number, color: ColorKey): void {
  const rgb = c(color);
  [...s.toUpperCase()].forEach((ch, k) => {
    const bits = FONT[ch] ?? FONT["?"];
    const ox = x + k * 4;
    for (let j = 0; j < 5; j++) {
      for (let i = 0; i < 3; i++) {
        if (bits[j * 3 + i] === "1") point(img, ox + i, y + j, rgb);
      }
    }
  });
}

// ---------------------------------------------------------------- round panel

/** Pixel ring just inside the circle edge (`kit.ring` with frac 1). */
export function ring(img: Img, color: ColorKey, width = 2): void {
  const size = img.width;
  const rOut = size / 2;
  const rIn = size / 2 - width;
  const rgb = c(color);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2);
      if (rIn <= d && d <= rOut) img.set(x, y, rgb);
    }
  }
}

/** Mask to the round panel (outside the circle goes black) and scale up to 240x240. */
export function finish(img: Img): Img {
  const scale = PANEL / img.width;
  const r = img.width / 2;
  const out = new Img(img.width * scale, img.height * scale);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const inside = Math.hypot(x + 0.5 - r, y + 0.5 - r) <= r;
      const v = inside ? img.get(x, y) : 0;
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) out.set(x * scale + sx, y * scale + sy, v);
      }
    }
  }
  return out;
}
