// THE SATURDAY WORLD - one-page newspaper for Saturday 5 December 2026.
// A program/v1 entry: this program draws the whole front page itself with a
// small deterministic raster engine (Node standard library only, no network)
// and writes it as a PNG to MAKEFUN_OUTPUT_DIR/entry.png (or /output).
// The page uses exactly three inks - navy, cream and red - and builds its
// shading from hatching, stipple and layered silhouettes, so two runs always
// produce byte-identical output: every random-looking mark comes from a
// fixed-seed generator defined below.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

// ---------------------------------------------------------------- palette
// Palette indices used across the whole canvas. The PNG encoder maps each
// index to one exact RGB triple, so the finished file holds three colours.
const NAVY = 0;
const CREAM = 1;
const RED = 2;
const RGB: Array<[number, number, number]> = [
  [0x1d, 0x2f, 0x52],
  [0xf7, 0xf2, 0xe7],
  [0xb3, 0x35, 0x2c],
];

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H); // palette index per pixel

// ------------------------------------------------------- deterministic rng
// mulberry32: tiny fixed-seed generator. Same seed, same stream, every run.
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- clipping
let clipX0 = 0;
let clipY0 = 0;
let clipX1 = W;
let clipY1 = H;
function setClip(x: number, y: number, w: number, h: number): void {
  clipX0 = Math.max(0, Math.floor(x));
  clipY0 = Math.max(0, Math.floor(y));
  clipX1 = Math.min(W, Math.floor(x + w));
  clipY1 = Math.min(H, Math.floor(y + h));
}
function clearClip(): void {
  clipX0 = 0;
  clipY0 = 0;
  clipX1 = W;
  clipY1 = H;
}

// -------------------------------------------------------------- primitives
function setPx(x: number, y: number, c: number): void {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  if (xi < clipX0 || yi < clipY0 || xi >= clipX1 || yi >= clipY1) return;
  px[yi * W + xi] = c;
}
function fillRect(x: number, y: number, w: number, h: number, c: number): void {
  const x0 = Math.max(clipX0, Math.floor(x));
  const y0 = Math.max(clipY0, Math.floor(y));
  const x1 = Math.min(clipX1, Math.floor(x + w));
  const y1 = Math.min(clipY1, Math.floor(y + h));
  for (let yy = y0; yy < y1; yy++) {
    const row = yy * W;
    for (let xx = x0; xx < x1; xx++) px[row + xx] = c;
  }
}
function frameRect(x: number, y: number, w: number, h: number, c: number, t: number): void {
  fillRect(x, y, w, t, c);
  fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c);
  fillRect(x + w - t, y, t, h, c);
}
function line(x0: number, y0: number, x1: number, y1: number, c: number, t: number): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
  const r = Math.floor(t / 2);
  for (let i = 0; i <= steps; i++) {
    const x = x0 + (dx * i) / steps;
    const y = y0 + (dy * i) / steps;
    fillRect(x - r, y - r, t, t, c);
  }
}
function disc(cx: number, cy: number, rad: number, c: number): void {
  for (let y = -rad; y <= rad; y++) {
    for (let x = -rad; x <= rad; x++) {
      if (x * x + y * y <= rad * rad) setPx(cx + x, cy + y, c);
    }
  }
}
function ring(cx: number, cy: number, rad: number, c: number, t: number): void {
  for (let i = 0; i < 160; i++) {
    const a = (i / 160) * Math.PI * 2;
    disc(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, t, c);
  }
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: number): void {
  for (let y = -ry; y <= ry; y++) {
    for (let x = -rx; x <= rx; x++) {
      if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1) setPx(cx + x, cy + y, c);
    }
  }
}
// Filled polygon from a flat point list [x0, y0, x1, y1, ...], scanline fill.
function poly(pts: number[], c: number): void {
  const n = pts.length / 2;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    minY = Math.min(minY, pts[i * 2 + 1]);
    maxY = Math.max(maxY, pts[i * 2 + 1]);
  }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    const xs: number[] = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const x0 = pts[i * 2];
      const y0 = pts[i * 2 + 1];
      const x1 = pts[j * 2];
      const y1 = pts[j * 2 + 1];
      if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
        xs.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      fillRect(xs[k], y, xs[k + 1] - xs[k], 1, c);
    }
  }
}
function tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: number): void {
  poly([x0, y0, x1, y1, x2, y2], c);
}

// ------------------------------------------------------- texture and shade
// Checker dither: paints colour c on a fraction of pixels inside a rect.
// frac is 0..1 in eighths; the pattern is fixed, so shading is stable.
function dither(x: number, y: number, w: number, h: number, c: number, eighths: number): void {
  const pat = [0, 4, 1, 5, 6, 2, 7, 3];
  for (let yy = 0; yy < h; yy++) {
    for (let xx = 0; xx < w; xx++) {
      const v = pat[((xx & 3) + ((yy & 3) << 2)) & 7] + ((xx >> 2) & 1) * 0 + ((yy & 4) >> 2) * 0;
      const cell = ((xx & 3) << 2) | (yy & 3);
      const order = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5][cell];
      void v;
      if (order < eighths * 2) setPx(x + xx, y + yy, c);
    }
  }
}
// Seeded speckle: scattered single pixels and short dashes for grain.
function speckle(x: number, y: number, w: number, h: number, c: number, count: number, seed: number): void {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const sx = x + Math.floor(r() * w);
    const sy = y + Math.floor(r() * h);
    setPx(sx, sy, c);
    if (r() > 0.6) setPx(sx + 1, sy, c);
  }
}
// Stochastic halftone: every pixel in the rect flips to colour c with a
// probability that eases from pTop at the first row to pBot at the last,
// like the grain of a printed photograph. Fixed seed, so it is stable.
function halftone(x: number, y: number, w: number, h: number, c: number, pTop: number, pBot: number, seed: number): void {
  const r = rng(seed);
  for (let yy = 0; yy < h; yy++) {
    const p = pTop + (pBot - pTop) * (h <= 1 ? 0 : yy / (h - 1));
    for (let xx = 0; xx < w; xx++) {
      if (r() < p) setPx(x + xx, y + yy, c);
    }
  }
}
// Diagonal hatch lines clipped to a rect.
function hatch(x: number, y: number, w: number, h: number, c: number, gap: number, flip: boolean): void {
  for (let d = -h; d < w + h; d += gap) {
    if (flip) line(x + d, y + h, x + d + h, y, c, 1);
    else line(x + d, y, x + d + h, y + h, c, 1);
  }
}
// A standing figure: head, torso, legs, one arm. Drawn in one ink.
function figure(x: number, y: number, s: number, c: number, pose: number): void {
  disc(x, y - s * 1.9, Math.max(2, s * 0.32), c); // head
  line(x, y - s * 1.6, x, y - s * 0.6, c, Math.max(2, s * 0.3)); // torso
  line(x, y - s * 0.6, x - s * 0.42, y, c, Math.max(2, s * 0.22)); // leg
  line(x, y - s * 0.6, x + s * 0.42, y, c, Math.max(2, s * 0.22)); // leg
  if (pose === 0) {
    line(x, y - s * 1.45, x - s * 0.55, y - s * 0.95, c, Math.max(2, s * 0.18));
    line(x, y - s * 1.45, x + s * 0.55, y - s * 0.95, c, Math.max(2, s * 0.18));
  } else if (pose === 1) {
    line(x, y - s * 1.45, x + s * 0.6, y - s * 1.8, c, Math.max(2, s * 0.18)); // raised arm
    line(x, y - s * 1.45, x - s * 0.5, y - s * 1.0, c, Math.max(2, s * 0.18));
  } else {
    line(x, y - s * 1.45, x + s * 0.62, y - s * 1.15, c, Math.max(2, s * 0.18)); // pointing arm
    line(x, y - s * 1.45, x - s * 0.45, y - s * 0.9, c, Math.max(2, s * 0.18));
  }
}
// Layered cloud: overlapping ellipses with a shaded underside.
function cloud(x: number, y: number, s: number, c: number, shade: number): void {
  ellipse(x, y, s, s * 0.36, c);
  ellipse(x - s * 0.55, y + s * 0.08, s * 0.62, s * 0.28, c);
  ellipse(x + s * 0.55, y + s * 0.08, s * 0.66, s * 0.3, c);
  ellipse(x + s * 0.1, y - s * 0.22, s * 0.55, s * 0.3, c);
  dither(x - s, y + s * 0.12, s * 2, s * 0.3, shade, 2);
}
// Rolling waves: rows of arcs in one ink over another ground.
function waves(x: number, y: number, w: number, rows: number, c: number, seed: number): void {
  const r = rng(seed);
  for (let i = 0; i < rows; i++) {
    const yy = y + i * 5;
    const off = Math.floor(r() * 14);
    for (let xx = x - 14 + off; xx < x + w; xx += 14) {
      line(xx, yy, xx + 4, yy - 2, c, 1);
      line(xx + 4, yy - 2, xx + 9, yy, c, 1);
    }
  }
}

// ------------------------------------------------------------------- font
// A 5x7 bitmap face drawn from row strings; every glyph is seven rows of
// five cells. Text is set in capitals throughout the page.
const GLYPHS: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", ".#.#.", "..#..", "..#..", "..#..", ".#.#.", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#..##", "#.#.#", "##..#", "#...#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", "#####"],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["#####", "...#.", "..#..", "...#.", "....#", "#...#", ".###."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  ",": [".....", ".....", ".....", ".....", ".##..", ".##..", ".#..."],
  ";": [".....", ".##..", ".##..", ".....", ".##..", ".##..", ".#..."],
  ":": [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."],
  "'": [".##..", ".##..", ".#...", ".....", ".....", ".....", "....."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  "+": [".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."],
  "%": ["##..#", "##.#.", "...#.", "..#..", ".#...", ".#.##", "#..##"],
  "$": ["..#..", ".####", "#.#..", ".###.", "..#.#", "####.", "..#.."],
  "&": [".##..", "#..#.", "#.#..", ".#...", "#.#.#", "#..#.", ".##.#"],
  "/": ["....#", "....#", "...#.", "..#..", ".#...", "#....", "#...."],
  "(": ["...##", "..#..", ".#...", ".#...", ".#...", "..#..", "...##"],
  ")": ["##...", "..#..", "...#.", "...#.", "...#.", "..#..", "##..."],
};
function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}
function drawText(x: number, y: number, s: string, scale: number, c: number): void {
  let cx = x;
  for (const ch of s) {
    const g = GLYPHS[ch] ?? GLYPHS[" "];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (g[row][col] === "#") fillRect(cx + col * scale, y + row * scale, scale, scale, c);
      }
    }
    cx += 6 * scale;
  }
}
function drawTextBold(x: number, y: number, s: string, scale: number, c: number): void {
  drawText(x, y, s, scale, c);
  drawText(x + scale, y, s, scale, c);
}
function drawTextCentered(cx: number, y: number, s: string, scale: number, c: number): void {
  drawText(cx - Math.floor(textWidth(s, scale) / 2), y, s, scale, c);
}
// Greedy word wrap to a pixel width; returns the lines it set.
function wrapText(s: string, scale: number, maxW: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur === "" ? w : cur + " " + w;
    if (textWidth(next, scale) <= maxW || cur === "") cur = next;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

// ------------------------------------------------------------- PNG output
const CRC_TABLE = ((): Uint32Array => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const body = out.subarray(4, 8 + data.length);
  dv.setUint32(8 + data.length, crc32(body));
  return out;
}
function encodePng(): Uint8Array {
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W);
  dv.setUint32(4, H);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolour
  const raw = new Uint8Array(H * (1 + W * 3));
  // Pick, per row, the filter (none, sub, up) whose signed-byte sum is the
  // smallest; the choice is a pure function of the pixels, so it is stable.
  for (let y = 0; y < H; y++) {
    const rowBase = y * W;
    const rgbRow = new Uint8Array(W * 3);
    for (let x = 0; x < W; x++) {
      const rgb = RGB[px[rowBase + x]];
      rgbRow[x * 3] = rgb[0];
      rgbRow[x * 3 + 1] = rgb[1];
      rgbRow[x * 3 + 2] = rgb[2];
    }
    let bestFilter = 0;
    let bestData = rgbRow;
    let bestScore = Infinity;
    for (const f of [0, 1, 2]) {
      const cand = new Uint8Array(W * 3);
      let score = 0;
      for (let i = 0; i < W * 3; i++) {
        const left = i >= 3 ? rgbRow[i - 3] : 0;
        const up = y > 0 ? raw[(y - 1) * (1 + W * 3) + 1 + i] : 0;
        void up;
        const upRaw = y > 0 ? (() => { const p = RGB[px[(y - 1) * W + Math.floor(i / 3)]]; return p[i % 3]; })() : 0;
        let v = rgbRow[i];
        if (f === 1) v = (v - left) & 0xff;
        else if (f === 2) v = (v - upRaw) & 0xff;
        cand[i] = v;
        score += v < 128 ? v : 256 - v;
      }
      if (score < bestScore) {
        bestScore = score;
        bestFilter = f;
        bestData = cand;
      }
    }
    const off = y * (1 + W * 3);
    raw[off] = bestFilter;
    raw.set(bestData, off + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const parts = [sig, chunk("IHDR", ihdr), chunk("IDAT", new Uint8Array(idat)), chunk("IEND", new Uint8Array(0))];
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

// ----------------------------------------------------------------- scenes
// Every scene is a layered little drawing: sky or ground, midground shapes,
// figures and objects in front, then grain. Scenes draw inside their rect.
function sceneHero(x: number, y: number, w: number, h: number): void {
  setClip(x, y, w, h);
  // Sky: deep navy upper, dithered lightening toward the horizon.
  fillRect(x, y, w, h, NAVY);
  dither(x, y + h * 0.3, w, h * 0.34, CREAM, 1);
  dither(x, y + h * 0.45, w, h * 0.2, CREAM, 2);
  hatch(x + 6, y + 6, w * 0.4, h * 0.2, CREAM, 7, false);
  halftone(x, y, w, Math.floor(h * 0.62), CREAM, 0.07, 0.02, 7001); // printed-photo grain in the sky
  speckle(x, y, w, h * 0.55, CREAM, 1500, 3001);
  speckle(x, y, w, h * 0.55, RED, 130, 3002);
  // Sun low over the strait, with a halo ring.
  disc(x + w * 0.82, y + h * 0.3, 21, RED);
  ring(x + w * 0.82, y + h * 0.3, 27, RED, 1);
  ring(x + w * 0.82, y + h * 0.3, 33, CREAM, 1);
  // Far headland of the Omani coast on the horizon.
  poly([x + w * 0.62, y + h * 0.64, x + w * 0.78, y + h * 0.52, x + w * 0.9, y + h * 0.58, x + w, y + h * 0.55, x + w, y + h * 0.64], CREAM);
  dither(x + w * 0.62, y + h * 0.55, w * 0.38, h * 0.09, NAVY, 2);
  // Clouds drifting.
  cloud(x + w * 0.16, y + h * 0.16, 34, CREAM, NAVY);
  cloud(x + w * 0.52, y + h * 0.1, 24, CREAM, NAVY);
  cloud(x + w * 0.68, y + h * 0.2, 18, CREAM, NAVY);
  // The sea.
  fillRect(x, y + h * 0.64, w, h * 0.36, CREAM);
  dither(x, y + h * 0.64, w, h * 0.1, NAVY, 2);
  waves(x + 4, y + h * 0.7, w - 8, 5, NAVY, 41);
  waves(x + 4, y + h * 0.68, w - 8, 9, NAVY, 43);
  halftone(x, Math.floor(y + h * 0.64), w, Math.floor(h * 0.36), NAVY, 0.06, 0.03, 7002); // grain in the water
  // A full field of drawn wave linework across the sea, two scales of arc,
  // each row offset by the seeded stream so no two rows repeat.
  const wr = rng(7005);
  for (let yy = y + h * 0.66; yy < y + h - 4; yy += 4) {
    let xx = x - 10 + Math.floor(wr() * 12);
    while (xx < x + w) {
      const aw = 8 + Math.floor(wr() * 10);
      line(xx, yy, xx + aw * 0.4, yy - 2, NAVY, 1);
      line(xx + aw * 0.4, yy - 2, xx + aw, yy, NAVY, 1);
      xx += aw + 3 + Math.floor(wr() * 6);
    }
  }
  // Sun rays fanning out over the water.
  for (let i = 0; i < 9; i++) {
    const a = 0.35 + (i / 8) * 1.1;
    line(x + w * 0.82, y + h * 0.3, x + w * 0.82 + Math.cos(a) * 120, y + h * 0.3 + Math.sin(a) * 120, RED, 1);
  }
  speckle(x, y + h * 0.64, w, h * 0.36, NAVY, 1800, 3003);
  speckle(x, y + h * 0.64, w, h * 0.36, RED, 90, 3004);
  // A second small craft and a buoy line on the water.
  poly([x + w * 0.68, y + h * 0.8, x + w * 0.68 + 34, y + h * 0.8, x + w * 0.68 + 27, y + h * 0.8 + 7, x + w * 0.68 + 6, y + h * 0.8 + 7], NAVY);
  fillRect(x + w * 0.68 + 12, y + h * 0.8 - 6, 10, 6, NAVY);
  for (let i = 0; i < 5; i++) disc(x + w * 0.4 + i * 26, y + h * 0.9, 2, RED);
  // The jet, nose low, trailing smoke: fuselage, wing, tail, canopy.
  const jx = x + w * 0.3;
  const jy = y + h * 0.34;
  poly([jx - 95, jy + 6, jx - 30, jy - 8, jx + 62, jy - 16, jx + 108, jy - 6, jx + 62, jy + 8, jx - 30, jy + 14], CREAM);
  poly([jx - 88, jy + 4, jx - 118, jy - 22, jx - 104, jy + 16], CREAM); // tail fin base
  poly([jx - 100, jy - 2, jx - 126, jy - 30, jx - 112, jy + 4], CREAM);
  poly([jx - 6, jy + 2, jx - 44, jy + 34, jx + 8, jy + 12], CREAM); // wing
  poly([jx + 2, jy - 4, jx - 34, jy - 30, jx + 16, jy - 10], CREAM); // far wing
  ellipse(jx + 58, jy - 12, 17, 6, NAVY); // canopy
  dither(jx - 90, jy + 6, 190, 10, NAVY, 3); // shaded belly of the jet
  line(jx + 20, jy - 13, jx + 96, jy - 7, NAVY, 1); // spine line
  for (let i = 0; i < 4; i++) line(jx - 60 + i * 16, jy + 12, jx - 52 + i * 16, jy - 6, NAVY, 1); // panel ribs
  line(jx - 118, jy - 6, jx - 160, jy - 26, RED, 3); // smoke trail
  line(jx - 118, jy + 2, jx - 168, jy - 8, RED, 2);
  line(jx - 120, jy - 12, jx - 150, jy - 44, NAVY, 2);
  speckle(jx - 175, jy - 50, 60, 30, RED, 26, 7);
  speckle(jx - 170, jy - 40, 55, 26, CREAM, 20, 8);
  // Ejection seat and parachute above the water.
  const ex = x + w * 0.56;
  const ey = y + h * 0.44;
  poly([ex - 26, ey, ex + 26, ey, ex + 16, ey - 13, ex - 16, ey - 13], RED); // canopy
  line(ex - 24, ey, ex - 3, ey + 16, CREAM, 1);
  line(ex + 24, ey, ex + 3, ey + 16, CREAM, 1);
  line(ex, ey - 2, ex, ey + 14, CREAM, 1);
  figure(ex, ey + 30, 9, NAVY, 1); // the pilot, arm up
  ring(ex, ey + 34, 12, NAVY, 1); // splash rings where he will land
  ring(ex, ey + 34, 19, NAVY, 1);
  // The drone boat coming in fast, wake behind it.
  const bx = x + w * 0.13;
  const by = y + h * 0.82;
  poly([bx, by, bx + 92, by, bx + 76, by + 13, bx + 12, by + 13], NAVY); // hull
  fillRect(bx + 30, by - 11, 30, 11, NAVY); // cabin block
  fillRect(bx + 36, by - 8, 8, 5, CREAM); // window
  line(bx + 45, by - 11, bx + 45, by - 22, NAVY, 2); // mast
  disc(bx + 45, by - 24, 2, RED); // beacon
  line(bx - 4, by + 10, bx - 42, by + 16, NAVY, 2); // wake
  line(bx + 2, by + 13, bx - 34, by + 22, NAVY, 1);
  waves(bx - 40, by + 18, 130, 2, NAVY, 9);
  // Rescue helicopter, larger, with a winch line going down.
  const hx = x + w * 0.9;
  const hy = y + h * 0.14;
  ellipse(hx, hy, 20, 6, CREAM);
  poly([hx - 18, hy - 2, hx - 38, hy - 8, hx - 38, hy + 2, hx - 18, hy + 2], CREAM);
  line(hx - 34, hy - 12, hx - 34, hy + 2, CREAM, 2);
  line(hx - 24, hy - 10, hx + 24, hy - 10, CREAM, 2); // rotor
  line(hx - 24, hy - 13, hx + 24, hy - 13, NAVY, 1);
  disc(hx + 8, hy - 1, 3, NAVY); // cockpit glass
  line(hx + 2, hy + 6, hx + 2, hy + 34, CREAM, 1); // winch cable
  disc(hx + 2, hy + 36, 2, RED);
  // Birds and grain.
  line(x + w * 0.06, y + h * 0.12, x + w * 0.09, y + h * 0.1, CREAM, 1);
  line(x + w * 0.09, y + h * 0.1, x + w * 0.12, y + h * 0.12, CREAM, 1);
  line(x + w * 0.11, y + h * 0.18, x + w * 0.135, y + h * 0.165, CREAM, 1);
  line(x + w * 0.135, y + h * 0.165, x + w * 0.16, y + h * 0.18, CREAM, 1);
  speckle(x, y, w, h * 0.5, CREAM, 60, 21);
  clearClip();
}

function sceneUkraine(x: number, y: number, w: number, h: number): void {
  setClip(x, y, w, h);
  fillRect(x, y, w, h, NAVY);
  // Dam across the river at the foot of the panel.
  fillRect(x, y + h - 12, w, 12, CREAM);
  for (let i = 0; i < 7; i++) fillRect(x + 8 + i * 34, y + h - 12, 4, 12, NAVY);
  waves(x + 2, y + h - 8, w - 4, 1, NAVY, 5);
  // City skyline.
  const base = y + h - 12;
  const bw = [26, 18, 32, 22, 28, 16, 30, 20, 24];
  let cx = x + 2;
  for (let i = 0; i < bw.length && cx < x + w - 10; i++) {
    const bh = 16 + ((i * 13) % 17);
    fillRect(cx, base - bh, bw[i], bh, CREAM);
    for (let wy = base - bh + 2; wy < base - 2; wy += 4)
      for (let wx = cx + 2; wx < cx + bw[i] - 2; wx += 4)
        if ((wx * 7 + wy * 3) % 5 !== 0) fillRect(wx, wy, 2, 2, NAVY);
    line(cx, base - bh, cx + bw[i], base - bh, RED, 1); // roofline
    cx += bw[i] + 5;
  }
  // Missile arcs coming down.
  line(x + w * 0.08, y + 2, x + w * 0.34, y + h * 0.52, CREAM, 1);
  line(x + w * 0.3, y + 1, x + w * 0.5, y + h * 0.44, CREAM, 1);
  line(x + w * 0.62, y + 3, x + w * 0.78, y + h * 0.5, CREAM, 1);
  // Burst over the dam and over a tower.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    line(x + w * 0.5, y + h * 0.44, x + w * 0.5 + Math.cos(a) * 11, y + h * 0.44 + Math.sin(a) * 8, RED, 2);
  }
  disc(x + w * 0.5, y + h * 0.44, 4, RED);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    line(x + w * 0.2, y + h * 0.3, x + w * 0.2 + Math.cos(a) * 8, y + h * 0.3 + Math.sin(a) * 6, RED, 1);
  }
  disc(x + w * 0.86, y + h * 0.2, 6, RED);
  disc(x + w * 0.86, y + h * 0.2, 3, CREAM);
  speckle(x, y, w, h, CREAM, 150, 31);
  speckle(x, y, w, h, RED, 30, 32);
  // Searchlight beams sweeping the sky.
  poly([x + 6, y + h - 14, x + 12, y + h - 14, x + w * 0.42, y + 1, x + w * 0.36, y + 1], CREAM);
  dither(x + 4, y, w * 0.44, h - 14, NAVY, 3);
  poly([x + w - 14, y + h - 14, x + w - 8, y + h - 14, x + w * 0.6, y + 2, x + w * 0.55, y + 2], CREAM);
  dither(x + w * 0.54, y, w * 0.44, h - 14, NAVY, 3);
  clearClip();
}

function sceneMine(x: number, y: number, w: number, h: number): void {
  setClip(x, y, w, h);
  fillRect(x, y, w, h, CREAM);
  disc(x + w * 0.85, y + 9, 6, RED);
  // Mountains of Balochistan.
  poly([x, y + h - 14, x + w * 0.22, y + 8, x + w * 0.44, y + h - 14], NAVY);
  poly([x + w * 0.3, y + h - 14, x + w * 0.55, y + 4, x + w * 0.8, y + h - 14], NAVY);
  dither(x + w * 0.36, y + 12, w * 0.3, h * 0.4, CREAM, 2);
  hatch(x + w * 0.04, y + 14, w * 0.34, h * 0.5, CREAM, 5, true); // rock strata
  hatch(x + w * 0.6, y + 10, w * 0.3, h * 0.44, CREAM, 5, false);
  // Terraced benches cut into the nearer mountain.
  for (let i = 0; i < 4; i++) line(x + w * 0.08 + i * 6, y + h - 20 - i * 7, x + w * 0.3 - i * 4, y + h - 20 - i * 7, CREAM, 1);
  for (let i = 0; i < 3; i++) line(x + w * 0.42 + i * 5, y + h - 18 - i * 8, x + w * 0.66 - i * 3, y + h - 18 - i * 8, CREAM, 1);
  speckle(x, y, w, h * 0.6, NAVY, 120, 3011);
  speckle(x, y + h - 14, w, 12, RED, 16, 12);
  fillRect(x, y + h - 14, w, 14, NAVY);
  // Headframe: two legs, cross braces, wheel house.
  const fx = x + w * 0.6;
  line(fx, y + h - 14, fx + 12, y + 10, CREAM, 2);
  line(fx + 30, y + h - 14, fx + 18, y + 10, CREAM, 2);
  line(fx + 3, y + h - 26, fx + 27, y + h - 38, CREAM, 1);
  line(fx + 3, y + h - 38, fx + 27, y + h - 26, CREAM, 1);
  disc(fx + 15, y + 12, 5, CREAM);
  disc(fx + 15, y + 12, 2, NAVY);
  line(fx + 15, y + 17, fx + 15, y + h - 14, RED, 1); // cable
  // Camp buildings and tents.
  fillRect(x + 8, y + h - 24, 26, 10, CREAM);
  tri(x + 6, y + h - 24, x + 36, y + h - 24, x + 21, y + h - 31, RED);
  tri(x + 44, y + h - 14, x + 66, y + h - 14, x + 55, y + h - 24, CREAM);
  tri(x + 70, y + h - 14, x + 90, y + h - 14, x + 80, y + h - 23, CREAM);
  // A truck.
  fillRect(x + w * 0.78, y + h - 20, 24, 8, CREAM);
  fillRect(x + w * 0.78 + 24, y + h - 17, 7, 5, CREAM);
  disc(x + w * 0.78 + 6, y + h - 11, 3, CREAM);
  disc(x + w * 0.78 + 22, y + h - 11, 3, CREAM);
  // Evacuee figures walking out.
  figure(x + w * 0.42, y + h - 15, 6, CREAM, 0);
  figure(x + w * 0.47, y + h - 15, 6, CREAM, 2);
  figure(x + w * 0.52, y + h - 15, 5, CREAM, 0);
  speckle(x, y + h - 14, w, 12, RED, 16, 12);
  clearClip();
}

function sceneVillage(x: number, y: number, w: number, h: number): void {
  setClip(x, y, w, h);
  fillRect(x, y, w, h, CREAM);
  fillRect(x, y + h - 10, w, 10, NAVY);
  // Huts with steep roofs.
  for (const hx of [0.06, 0.3, 0.56, 0.8]) {
    const bx = x + w * hx;
    fillRect(bx, y + h - 24, 30, 14, NAVY);
    tri(bx - 4, y + h - 24, bx + 34, y + h - 24, bx + 15, y + h - 38, RED);
    for (let t = 0; t < 5; t++) line(bx - 1 + t * 7, y + h - 25, bx + 4 + t * 5, y + h - 36, NAVY, 1); // thatch strokes
    fillRect(bx + 12, y + h - 18, 6, 8, CREAM);
  }
  // Smoke columns rising from two roofs.
  for (const sx of [0.34, 0.84]) {
    let cxp = x + w * sx;
    for (let i = 0; i < 6; i++) {
      ellipse(cxp, y + h - 40 - i * 2, 4 + i, 3 + i * 0.4, NAVY);
      cxp += 2;
    }
  }
  dither(x + w * 0.3, y + 2, w * 0.6, 14, NAVY, 2);
  // Trees.
  for (const tx of [0.18, 0.68]) {
    line(x + w * tx, y + h - 10, x + w * tx, y + h - 24, NAVY, 2);
    disc(x + w * tx, y + h - 29, 7, NAVY);
    disc(x + w * tx - 6, y + h - 25, 5, NAVY);
    disc(x + w * tx + 6, y + h - 25, 5, NAVY);
  }
  // Figures hurrying along the ground line.
  figure(x + w * 0.45, y + h - 11, 6, NAVY, 2);
  figure(x + w * 0.5, y + h - 11, 5, NAVY, 0);
  figure(x + w * 0.94, y + h - 11, 6, NAVY, 1);
  speckle(x, y + h - 10, w, 9, CREAM, 18, 17);
  speckle(x, y, w, h * 0.7, NAVY, 110, 3013);
  speckle(x, y, w, h * 0.7, RED, 22, 3014);
  // Grass tufts and a path through the village.
  for (let i = 0; i < 12; i++) {
    const gx = x + 6 + i * 20;
    line(gx, y + h - 10, gx - 2, y + h - 15, NAVY, 1);
    line(gx, y + h - 10, gx + 2, y + h - 16, NAVY, 1);
  }
  poly([x + w * 0.4, y + h, x + w * 0.52, y + h - 12, x + w * 0.58, y + h], RED);
  clearClip();
}

function sceneTunnel(x: number, y: number, w: number, h: number): void {
  setClip(x, y, w, h);
  fillRect(x, y, w, h, NAVY);
  // Rock face with hatch shading.
  hatch(x, y, w, h, CREAM, 9, false);
  fillRect(x, y + h - 8, w, 8, NAVY);
  // Tunnel mouth: layered arches.
  for (let r = 0; r < 4; r++) {
    const inset = r * 4;
    for (let i = 0; i <= 40; i++) {
      const a = Math.PI + (i / 40) * Math.PI;
      const cxp = x + w / 2 + Math.cos(a) * (w * 0.32 - inset);
      const cyp = y + h - 8 + Math.sin(a) * (h * 0.78 - inset);
      disc(cxp, cyp, 2, CREAM);
    }
  }
  fillRect(x + w * 0.18, y + h - 8, w * 0.64, 2, CREAM);
  // Road markings.
  for (let i = 0; i < 5; i++) fillRect(x + w * 0.24 + i * 26, y + h - 5, 12, 1, CREAM);
  // Truck inside the mouth, trailer alight.
  fillRect(x + w * 0.3, y + h - 22, 30, 12, CREAM);
  fillRect(x + w * 0.3 + 30, y + h - 19, 10, 9, CREAM);
  disc(x + w * 0.3 + 7, y + h - 9, 3, CREAM);
  disc(x + w * 0.3 + 32, y + h - 9, 3, CREAM);
  // Bus behind it.
  fillRect(x + w * 0.58, y + h - 24, 34, 14, CREAM);
  for (let i = 0; i < 4; i++) fillRect(x + w * 0.58 + 4 + i * 8, y + h - 21, 5, 5, NAVY);
  disc(x + w * 0.58 + 7, y + h - 9, 3, CREAM);
  disc(x + w * 0.58 + 27, y + h - 9, 3, CREAM);
  // Flames over the trailer.
  for (let i = 0; i < 7; i++) {
    const fx = x + w * 0.3 + 3 + i * 4;
    tri(fx, y + h - 22, fx + 4, y + h - 22, fx + 2, y + h - 30 - (i % 3) * 3, RED);
  }
  disc(x + w * 0.3 + 14, y + h - 24, 4, RED);
  // Smoke drifting out of the arch.
  ellipse(x + w * 0.36, y + 8, 16, 5, CREAM);
  ellipse(x + w * 0.44, y + 5, 11, 4, CREAM);
  dither(x + w * 0.28, y + 2, w * 0.3, 10, NAVY, 3);
  clearClip();
}

function sceneGaza(x: number, y: number, w: number, h: number): void {
  setClip(x, y, w, h);
  fillRect(x, y, w, h, NAVY);
  // Floodwater at the foot of the camp.
  fillRect(x, y + h - 13, w, 13, CREAM);
  waves(x + 2, y + h - 10, w - 4, 2, NAVY, 23);
  // Rows of tents, near row larger.
  for (let i = 0; i < 6; i++) {
    const tx = x + 6 + i * 40;
    tri(tx, y + h - 13, tx + 30, y + h - 13, tx + 15, y + h - 27, CREAM);
    line(tx + 15, y + h - 27, tx + 15, y + h - 13, NAVY, 1);
    line(tx + 4, y + h - 17, tx + 26, y + h - 17, NAVY, 1); // guy ropes and seams
    line(tx + 8, y + h - 21, tx + 22, y + h - 21, NAVY, 1);
    tri(tx + 11, y + h - 13, tx + 19, y + h - 13, tx + 15, y + h - 19, NAVY);
  }
  for (let i = 0; i < 8; i++) {
    const tx = x + 2 + i * 31;
    tri(tx, y + h - 30, tx + 22, y + h - 30, tx + 11, y + h - 39, CREAM);
    dither(tx, y + h - 39, 22, 9, RED, 1);
  }
  // Rain: dense diagonal streaks.
  const r = rng(97);
  for (let i = 0; i < 200; i++) {
    const rx = x + r() * w;
    const ry = y + r() * (h - 16);
    line(rx, ry, rx - 3, ry + 6, CREAM, 1);
  }
  speckle(x, y, w, h, CREAM, 130, 3015);
  // A figure bailing water with a bucket.
  figure(x + w * 0.52, y + h - 14, 7, RED, 2);
  fillRect(x + w * 0.52 + 7, y + h - 20, 5, 4, RED);
  // Puddle shine.
  ellipse(x + w * 0.2, y + h - 6, 16, 2, NAVY);
  ellipse(x + w * 0.78, y + h - 7, 20, 2, NAVY);
  clearClip();
}

function scenePort(x: number, y: number, w: number, h: number): void {
  setClip(x, y, w, h);
  fillRect(x, y, w, h, CREAM);
  // Sea and pier.
  fillRect(x, y + h - 14, w, 14, NAVY);
  waves(x + 2, y + h - 10, w - 4, 2, CREAM, 55);
  fillRect(x, y + h - 18, w * 0.72, 4, NAVY);
  for (let i = 0; i < 6; i++) fillRect(x + 8 + i * 28, y + h - 14, 3, 6, NAVY);
  // Container crane, picked out in red.
  const cx = x + w * 0.2;
  line(cx, y + h - 18, cx, y + 8, RED, 3);
  line(cx + 44, y + h - 18, cx + 44, y + 8, RED, 3);
  line(cx - 4, y + 8, cx + 74, y + 8, RED, 3);
  line(cx + 8, y + h - 18, cx + 40, y + 10, RED, 1);
  line(cx + 36, y + h - 18, cx + 6, y + 10, RED, 1);
  line(cx + 52, y + 8, cx + 52, y + 20, NAVY, 1);
  fillRect(cx + 46, y + 20, 12, 8, RED); // hanging container
  // Stacked containers on the pier.
  fillRect(x + 4, y + h - 26, 22, 8, RED);
  fillRect(x + 28, y + h - 26, 22, 8, NAVY);
  fillRect(x + 15, y + h - 34, 22, 8, NAVY);
  // Ship at anchor.
  poly([x + w * 0.76, y + h - 16, x + w * 0.97, y + h - 16, x + w * 0.93, y + h - 9, x + w * 0.79, y + h - 9], NAVY);
  fillRect(x + w * 0.82, y + h - 23, 12, 7, NAVY);
  // Missile arc overhead with a burst at its end.
  line(x + w * 0.98, y + 3, x + w * 0.6, y + 12, RED, 1);
  line(x + w * 0.6, y + 12, x + w * 0.42, y + h - 20, RED, 1);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    line(x + w * 0.42, y + h - 20, x + w * 0.42 + Math.cos(a) * 7, y + h - 20 + Math.sin(a) * 5, RED, 1);
  }
  disc(x + w * 0.05, y + 8, 5, RED); // sun
  speckle(x, y, w, 16, NAVY, 14, 61);
  speckle(x, y, w, h, NAVY, 120, 3016);
  cloud(x + w * 0.62, y + 8, 13, NAVY, CREAM);
  cloud(x + w * 0.86, y + 5, 9, NAVY, CREAM);
  clearClip();
}

function sceneTanker(x: number, y: number, w: number, h: number): void {
  setClip(x, y, w, h);
  fillRect(x, y, w, h, NAVY);
  cloud(x + w * 0.16, y + 9, 16, CREAM, NAVY);
  // The tanker: long hull, deck houses, manifold.
  poly([x + 8, y + h - 20, x + w - 16, y + h - 20, x + w - 30, y + h - 9, x + 20, y + h - 9], CREAM);
  fillRect(x + 14, y + h - 26, w - 60, 6, CREAM); // deck
  for (let i = 0; i < 12; i++) line(x + 20 + i * 15, y + h - 26, x + 20 + i * 15, y + h - 20, NAVY, 1); // deck seams
  for (let i = 0; i < 16; i++) setPx(x + 18 + i * 13, y + h - 13, NAVY); // hull rivet line
  fillRect(x + w - 52, y + h - 36, 16, 10, CREAM); // stern castle
  fillRect(x + w - 49, y + h - 33, 3, 3, NAVY);
  fillRect(x + w - 44, y + h - 33, 3, 3, NAVY);
  line(x + w * 0.4, y + h - 26, x + w * 0.4, y + h - 33, CREAM, 2); // mast
  for (let i = 0; i < 5; i++) disc(x + 30 + i * 38, y + h - 17, 2, NAVY); // portholes
  // Fire amidships and its smoke.
  for (let i = 0; i < 5; i++) {
    const fx = x + w * 0.44 + i * 4;
    tri(fx, y + h - 26, fx + 4, y + h - 26, fx + 2, y + h - 34 - (i % 2) * 3, RED);
  }
  ellipse(x + w * 0.48, y + 7, 15, 4, CREAM);
  ellipse(x + w * 0.55, y + 4, 10, 3, CREAM);
  dither(x + w * 0.4, y + 1, w * 0.24, 9, RED, 2);
  // Fireboat spraying arcs of water.
  poly([x + 6, y + h - 8, x + 34, y + h - 8, x + 29, y + h - 3, x + 10, y + h - 3], CREAM);
  fillRect(x + 15, y + h - 12, 9, 4, CREAM);
  line(x + 24, y + h - 10, x + w * 0.4, y + h - 30, CREAM, 1);
  line(x + 24, y + h - 9, x + w * 0.44, y + h - 27, CREAM, 1);
  // Sea.
  fillRect(x, y + h - 3, w, 3, CREAM);
  waves(x + 2, y + h - 6, w - 4, 1, CREAM, 71);
  speckle(x, y, w, h, CREAM, 150, 3017);
  speckle(x, y + h - 14, w, 12, CREAM, 90, 3018);
  // Gulls over the ship.
  line(x + w * 0.2, y + 6, x + w * 0.23, y + 4, CREAM, 1);
  line(x + w * 0.23, y + 4, x + w * 0.26, y + 6, CREAM, 1);
  line(x + w * 0.3, y + 10, x + w * 0.325, y + 8, CREAM, 1);
  line(x + w * 0.325, y + 8, x + w * 0.35, y + 10, CREAM, 1);
  clearClip();
}

function sceneClinic(x: number, y: number, w: number, h: number): void {
  setClip(x, y, w, h);
  fillRect(x, y, w, h, CREAM);
  fillRect(x, y + h - 9, w, 9, NAVY);
  // Clinic building with a bold cross.
  fillRect(x + w * 0.3, y + 10, w * 0.4, h - 19, NAVY);
  for (let i = 0; i < 5; i++) line(x + w * 0.3, y + 15 + i * 6, x + w * 0.7, y + 15 + i * 6, CREAM, 1); // wall courses
  tri(x + w * 0.27, y + 10, x + w * 0.73, y + 10, x + w * 0.5, y + 2, RED);
  fillRect(x + w * 0.5 - 2, y + 16, 4, 14, CREAM);
  fillRect(x + w * 0.5 - 7, y + 21, 14, 4, CREAM);
  fillRect(x + w * 0.36, y + h - 22, 7, 7, CREAM);
  fillRect(x + w * 0.6, y + h - 22, 7, 7, CREAM);
  fillRect(x + w * 0.47, y + h - 18, 8, 9, CREAM); // door
  // Virus discs with spikes, kept at the edges.
  for (const [vx, vy, vr] of [[0.1, 0.3, 8], [0.88, 0.26, 10], [0.16, 0.72, 6]] as Array<[number, number, number]>) {
    const cx = x + w * vx;
    const cy = y + h * vy;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      line(cx, cy, cx + Math.cos(a) * (vr + 3), cy + Math.sin(a) * (vr + 3), RED, 1);
      disc(cx + Math.cos(a) * (vr + 3), cy + Math.sin(a) * (vr + 3), 1, RED);
    }
    disc(cx, cy, vr, RED);
    disc(cx - 2, cy - 2, 2, CREAM);
    disc(cx + 3, cy + 2, 1, CREAM);
  }
  // Two suited medics walking to the door.
  figure(x + w * 0.38, y + h - 10, 7, NAVY, 2);
  disc(x + w * 0.38, y + h - 10 - 13, 3, CREAM);
  figure(x + w * 0.63, y + h - 10, 7, NAVY, 0);
  disc(x + w * 0.63, y + h - 10 - 13, 3, CREAM);
  speckle(x, y + h - 9, w, 8, CREAM, 14, 83);
  speckle(x, y, w, h, NAVY, 90, 3019);
  speckle(x, y, w, h, RED, 16, 3020);
  // A stretcher being carried in, and a queued patient.
  line(x + 6, y + h - 16, x + 26, y + h - 16, RED, 2);
  disc(x + 12, y + h - 18, 2, NAVY);
  figure(x + 4, y + h - 10, 6, NAVY, 2);
  figure(x + 28, y + h - 10, 6, NAVY, 0);
  figure(x + w - 14, y + h - 10, 6, NAVY, 1);
  clearClip();
}

function sceneAsteroid(x: number, y: number, w: number, h: number): void {
  setClip(x, y, w, h);
  fillRect(x, y, w, h, NAVY);
  speckle(x, y, w, h, CREAM, 320, 101); // starfield
  speckle(x, y, w, h, RED, 24, 3021);
  disc(x + w * 0.9, y + 8, 2, CREAM);
  disc(x + w * 0.06, y + h - 8, 2, CREAM);
  // The asteroid: a lumpy, cratered rock, lit from one side.
  const ax = x + w * 0.34;
  const ay = y + h * 0.62;
  poly([ax - 52, ay + 8, ax - 44, ay - 14, ax - 18, ay - 22, ax + 12, ay - 24, ax + 38, ay - 14, ax + 50, ay + 4, ax + 34, ay + 16, ax + 2, ay + 20, ax - 30, ay + 17], CREAM);
  dither(ax - 52, ay - 6, 104, 26, NAVY, 2);
  disc(ax - 20, ay - 6, 6, NAVY);
  disc(ax - 20, ay - 6, 3, CREAM);
  disc(ax + 16, ay + 4, 5, NAVY);
  disc(ax + 30, ay - 10, 3, NAVY);
  disc(ax - 36, ay + 8, 3, NAVY);
  disc(ax - 8, ay + 12, 4, NAVY);
  disc(ax + 40, ay + 8, 3, NAVY);
  disc(ax - 30, ay - 14, 2, NAVY);
  speckle(ax - 50, ay - 22, 100, 42, NAVY, 90, 103);
  // Contour rings etched around the big crater.
  ring(ax - 20, ay - 6, 9, NAVY, 1);
  ring(ax - 20, ay - 6, 12, NAVY, 1);
  // The probe above it: body, dish, two panel wings, sampling arm.
  const sx = x + w * 0.62;
  const sy = y + h * 0.3;
  fillRect(sx - 10, sy - 7, 20, 14, CREAM);
  fillRect(sx - 7, sy - 4, 5, 5, NAVY);
  disc(sx + 14, sy - 8, 6, CREAM); // dish
  line(sx + 8, sy - 4, sx + 12, sy - 6, CREAM, 1);
  fillRect(sx - 34, sy - 5, 20, 10, RED); // panel wing
  fillRect(sx + 14 + 6, sy - 5, 0, 0, RED);
  fillRect(sx + 16, sy - 5, 20, 10, RED);
  for (let i = 0; i < 3; i++) {
    line(sx - 34 + i * 7, sy - 5, sx - 34 + i * 7, sy + 5, NAVY, 1);
    line(sx + 16 + i * 7, sy - 5, sx + 16 + i * 7, sy + 5, NAVY, 1);
  }
  line(sx - 4, sy + 7, ax + 24, ay - 18, CREAM, 1); // sampling arm reaching down
  line(sx - 1, sy + 7, ax + 28, ay - 17, CREAM, 1);
  // Dust puff where the sampler touches.
  disc(ax + 26, ay - 18, 3, CREAM);
  disc(ax + 21, ay - 15, 2, CREAM);
  disc(ax + 31, ay - 14, 2, CREAM);
  speckle(ax + 14, ay - 26, 26, 12, CREAM, 12, 107);
  // Earth, a small disc far away.
  disc(x + w * 0.93, y + h - 10, 4, CREAM);
  disc(x + w * 0.92, y + h - 11, 1, NAVY);
  clearClip();
}

function sceneVote(x: number, y: number, w: number, h: number): void {
  setClip(x, y, w, h);
  fillRect(x, y, w, h, CREAM);
  disc(x + w * 0.08, y + 9, 6, RED);
  fillRect(x, y + h - 10, w, 10, NAVY);
  // The big voting drum on its stand.
  const dx = x + w * 0.34;
  fillRect(dx - 20, y + 12, 40, 26, NAVY);
  for (let i = 0; i < 6; i++) line(dx - 16 + i * 6, y + 14, dx - 16 + i * 6, y + 36, CREAM, 1); // drum slats
  ellipse(dx, y + 12, 20, 5, NAVY);
  ellipse(dx, y + 12, 13, 3, CREAM); // drum mouth
  fillRect(dx - 3, y + 6, 6, 6, RED); // a marble dropping in
  disc(dx, y + 4, 3, RED);
  line(dx - 14, y + 38, dx - 18, y + h - 10, NAVY, 3); // legs
  line(dx + 14, y + 38, dx + 18, y + h - 10, NAVY, 3);
  line(dx - 17, y + h - 22, dx + 17, y + h - 22, NAVY, 2);
  // Candidate portrait card pinned on the drum.
  fillRect(dx - 8, y + 20, 16, 12, CREAM);
  disc(dx, y + 24, 3, NAVY);
  fillRect(dx - 5, y + 28, 10, 3, NAVY);
  // Queue of voters.
  figure(x + w * 0.62, y + h - 11, 8, NAVY, 1);
  figure(x + w * 0.72, y + h - 11, 8, NAVY, 0);
  figure(x + w * 0.82, y + h - 11, 8, RED, 0);
  figure(x + w * 0.92, y + h - 11, 8, NAVY, 2);
  // Counting tray with marbles spilled across it.
  fillRect(x + 6, y + h - 20, 44, 8, NAVY);
  const r = rng(113);
  for (let i = 0; i < 16; i++) disc(x + 9 + r() * 38, y + h - 19 + r() * 6, 2, i % 3 === 0 ? RED : CREAM);
  // A tree for shade.
  line(x + w * 0.52, y + h - 10, x + w * 0.52, y + h - 26, NAVY, 2);
  disc(x + w * 0.52, y + h - 31, 8, NAVY);
  disc(x + w * 0.46, y + h - 27, 5, NAVY);
  disc(x + w * 0.58, y + h - 27, 5, NAVY);
  disc(x + w * 0.52, y + h - 31, 8, NAVY);
  speckle(x, y, w, h * 0.6, NAVY, 90, 3022);
  // Bunting strung over the polling place.
  line(x + 4, y + 4, x + w - 4, y + 4, NAVY, 1);
  for (let i = 0; i < 10; i++) tri(x + 8 + i * 23, y + 4, x + 16 + i * 23, y + 4, x + 12 + i * 23, y + 10, i % 2 === 0 ? RED : NAVY);
  clearClip();
}

function scenePodium(x: number, y: number, w: number, h: number): void {
  setClip(x, y, w, h);
  fillRect(x, y, w, h, NAVY);
  // Doha skyline behind: towers of varied heights.
  const base = y + h;
  const towers: Array<[number, number, number]> = [[0.02, 14, 30], [0.14, 10, 40], [0.26, 16, 24], [0.72, 12, 36], [0.84, 18, 26], [0.94, 9, 44]];
  for (const [tx, tw, th] of towers) {
    fillRect(x + w * tx, base - th, w * tw / 10, th, CREAM);
    for (let wy = base - th + 3; wy < base - 3; wy += 5)
      for (let wx = x + w * tx + 2; wx < x + w * tx + w * tw / 10 - 2; wx += 4)
        if ((wx + wy) % 2 === 0) setPx(wx, wy, NAVY);
  }
  tri(x + w * 0.19, base - 44, x + w * 0.24, base - 44, x + w * 0.215, base - 50, CREAM); // spire
  // The speaker at the lectern, centre stage.
  const cx = x + w * 0.5;
  figure(cx, y + h - 16, 11, CREAM, 2);
  poly([cx - 13, y + h, cx + 13, y + h, cx + 9, y + h - 16, cx - 9, y + h - 16], CREAM); // lectern
  fillRect(cx - 11, y + h - 17, 22, 2, RED);
  line(cx + 8, y + h - 30, cx + 16, y + h - 34, CREAM, 1); // microphone
  disc(cx + 17, y + h - 35, 2, RED);
  // Sound arcs carrying the speech outward.
  for (const rr of [10, 16, 22]) {
    for (let i = 0; i <= 12; i++) {
      const a = -0.7 + (i / 12) * 1.4;
      setPx(cx + 20 + Math.cos(a) * rr, y + h - 32 + Math.sin(a) * rr, CREAM);
      setPx(cx - 20 - Math.cos(a) * rr, y + h - 32 + Math.sin(a) * rr, CREAM);
    }
  }
  // Audience heads along the bottom.
  for (let i = 0; i < 9; i++) disc(x + 14 + i * 27, y + h - 2, 5, CREAM);
  speckle(x, y, w, 12, CREAM, 16, 127);
  clearClip();
}

function sceneAgency(x: number, y: number, w: number, h: number): void {
  setClip(x, y, w, h);
  fillRect(x, y, w, h, CREAM);
  // Federal building: pediment, columns, steps.
  tri(x + w * 0.2, y + 8, x + w * 0.8, y + 8, x + w * 0.5, y + 1, NAVY);
  // Wing blocks with window grids on both sides.
  for (const wx0 of [x + 4, x + w - 34]) {
    fillRect(wx0, y + 14, 30, h - 26, NAVY);
    for (let gy = 0; gy < 4; gy++)
      for (let gx = 0; gx < 3; gx++)
        fillRect(wx0 + 4 + gx * 9, y + 18 + gy * 6, 5, 3, CREAM);
  }
  fillRect(x + w * 0.2, y + 9, w * 0.6, 3, NAVY);
  for (let i = 0; i < 5; i++) fillRect(x + w * 0.24 + i * (w * 0.11), y + 13, 5, h - 26, NAVY);
  fillRect(x + w * 0.18, y + h - 13, w * 0.64, 3, NAVY);
  fillRect(x + w * 0.15, y + h - 9, w * 0.7, 3, NAVY);
  fillRect(x + w * 0.12, y + h - 5, w * 0.76, 3, NAVY);
  // Shield badge at the centre.
  const sx = x + w * 0.5;
  const sy = y + h * 0.48;
  poly([sx - 9, sy - 10, sx + 9, sy - 10, sx + 9, sy + 2, sx, sy + 12, sx - 9, sy + 2], RED);
  disc(sx, sy - 3, 3, CREAM);
  fillRect(sx - 1, sy + 1, 2, 5, CREAM);
  // Circuit traces running off the shield, with node dots.
  line(sx - 9, sy, x + 12, sy, NAVY, 1);
  line(x + 12, sy, x + 12, y + 8, NAVY, 1);
  disc(x + 12, y + 8, 2, NAVY);
  line(sx + 9, sy + 4, x + w - 12, sy + 4, NAVY, 1);
  line(x + w - 12, sy + 4, x + w - 12, y + h - 16, NAVY, 1);
  disc(x + w - 12, y + h - 16, 2, NAVY);
  line(sx - 6, sy + 10, x + w * 0.3, y + h - 14, NAVY, 1);
  disc(x + w * 0.3, y + h - 14, 2, RED);
  // Falling binary ticks at the edges.
  const r = rng(131);
  for (let i = 0; i < 80; i++) {
    const bx = x + 4 + r() * (w - 8);
    const by = y + 2 + r() * (h - 6);
    if (Math.abs(bx - sx) > 16) setPx(bx, by, r() > 0.5 ? NAVY : RED);
  }
  speckle(x, y, w, h, NAVY, 60, 3023);
  clearClip();
}

function sceneRace(x: number, y: number, w: number, h: number): void {
  setClip(x, y, w, h);
  fillRect(x, y, w, h, NAVY);
  // Grandstand with crowd speckle and a roof line.
  fillRect(x, y, w, 16, CREAM);
  speckle(x + 2, y + 2, w - 4, 12, NAVY, 260, 137);
  speckle(x + 2, y + 2, w - 4, 12, RED, 60, 139);
  fillRect(x, y + 16, w, 2, RED);
  // Floodlight pylons.
  for (const fx of [0.06, 0.94]) {
    line(x + w * fx, y + h, x + w * fx, y + 20, CREAM, 2);
    for (let i = 0; i < 3; i++) disc(x + w * fx - 4 + i * 4, y + 19, 2, CREAM);
  }
  // Track.
  fillRect(x, y + h - 12, w, 12, CREAM);
  for (let i = 0; i < 8; i++) fillRect(x + 6 + i * 30, y + h - 7, 14, 1, NAVY);
  for (let i = 0; i < 16; i++) fillRect(x + 2 + i * 15, y + h - 12, 7, 2, i % 2 === 0 ? RED : NAVY); // kerb stones
  // The car: low body, wing, airbox, two wheels, halo hint.
  const cx = x + w * 0.5;
  const cy = y + h - 12;
  poly([cx - 62, cy - 6, cx - 30, cy - 10, cx - 8, cy - 17, cx + 26, cy - 16, cx + 52, cy - 9, cx + 64, cy - 6, cx + 64, cy - 2, cx - 62, cy - 2], RED);
  fillRect(cx - 66, cy - 14, 4, 10, RED); // rear wing
  fillRect(cx - 70, cy - 15, 12, 2, RED);
  fillRect(cx + 58, cy - 8, 10, 3, RED); // front wing
  tri(cx - 2, cy - 17, cx + 10, cy - 17, cx + 4, cy - 24, RED); // airbox fin
  disc(cx - 40, cy - 3, 7, NAVY);
  disc(cx - 40, cy - 3, 3, CREAM);
  disc(cx + 42, cy - 3, 7, NAVY);
  disc(cx + 42, cy - 3, 3, CREAM);
  disc(cx + 6, cy - 15, 3, NAVY); // driver helmet
  // Speed streaks behind.
  line(cx - 70, cy - 12, cx - 92, cy - 12, CREAM, 1);
  line(cx - 68, cy - 7, cx - 96, cy - 7, CREAM, 1);
  line(cx - 70, cy - 17, cx - 86, cy - 17, CREAM, 1);
  clearClip();
}

function sceneFootball(x: number, y: number, w: number, h: number): void {
  setClip(x, y, w, h);
  fillRect(x, y, w, h, NAVY);
  // Stadium bowl: arc of crowd over the pitch.
  ellipse(x + w / 2, y + h + 6, w * 0.62, h * 0.95, CREAM);
  speckle(x + 4, y + 2, w - 8, 16, NAVY, 240, 149);
  speckle(x + 4, y + 2, w - 8, 16, RED, 50, 151);
  fillRect(x, y + 18, w, 2, NAVY);
  // Pitch with stripes and markings.
  fillRect(x, y + 20, w, h - 20, NAVY);
  for (let i = 0; i < 4; i++) dither(x + i * (w / 4), y + 20, w / 4, h - 20, CREAM, 1);
  line(x + w / 2, y + 20, x + w / 2, y + h, CREAM, 1);
  ring(x + w / 2, y + h - 12, 8, CREAM, 1);
  fillRect(x, y + 26, 16, h - 34, CREAM);
  fillRect(x + 2, y + 28, 12, h - 38, NAVY);
  // Goal at the right with net hatching.
  fillRect(x + w - 18, y + 24, 14, h - 30, CREAM);
  hatch(x + w - 18, y + 24, 14, h - 30, NAVY, 4, false);
  fillRect(x + w - 18, y + 24, 2, h - 30, CREAM);
  // Players: a striker mid-kick, a keeper diving, one more runner.
  figure(x + w * 0.4, y + h - 4, 8, CREAM, 2);
  line(x + w * 0.4 + 5, y + h - 12, x + w * 0.4 + 11, y + h - 8, CREAM, 2); // kicking leg
  figure(x + w * 0.62, y + h - 4, 8, RED, 0);
  line(x + w - 22, y + 30, x + w - 30, y + 38, RED, 2); // diving keeper arm
  disc(x + w - 26, y + 28, 3, RED);
  // The ball, mid-flight toward the top corner.
  disc(x + w * 0.78, y + 26, 4, CREAM);
  disc(x + w * 0.78 - 1, y + 25, 1, NAVY);
  line(x + w * 0.68, y + 32, x + w * 0.75, y + 28, CREAM, 1);
  clearClip();
}

function sceneStage(x: number, y: number, w: number, h: number): void {
  setClip(x, y, w, h);
  fillRect(x, y, w, h, NAVY);
  // Spotlight beams from the top corners, dithered.
  poly([x + 8, y, x + 30, y, x + w * 0.46, y + h - 12, x + w * 0.3, y + h - 12], CREAM);
  dither(x + 8, y, w * 0.5, h - 12, NAVY, 3);
  poly([x + w - 30, y, x + w - 8, y, x + w * 0.7, y + h - 12, x + w * 0.54, y + h - 12], CREAM);
  dither(x + w * 0.5, y, w * 0.5, h - 12, NAVY, 3);
  fillRect(x, y + h - 12, w, 12, CREAM); // stage floor
  for (let i = 0; i < 7; i++) fillRect(x + 8 + i * 34, y + h - 12, 2, 12, NAVY); // boards
  // Grand piano silhouette at the left.
  poly([x + 14, y + h - 24, x + 52, y + h - 24, x + 52, y + h - 18, x + 26, y + h - 18, x + 14, y + h - 20], CREAM);
  line(x + 18, y + h - 18, x + 18, y + h - 12, CREAM, 2);
  line(x + 46, y + h - 18, x + 46, y + h - 12, CREAM, 2);
  figure(x + 58, y + h - 13, 6, CREAM, 0); // pianist
  // The singer: gown, raised arm, microphone stand.
  const sx = x + w * 0.56;
  tri(sx - 11, y + h - 12, sx + 11, y + h - 12, sx, y + h - 34, RED); // gown
  disc(sx, y + h - 39, 4, RED); // head
  line(sx + 2, y + h - 33, sx + 13, y + h - 40, RED, 2); // raised arm
  line(sx - 12, y + h - 12, sx - 16, y + h - 36, CREAM, 1); // mic stand
  disc(sx - 16, y + h - 38, 2, CREAM);
  // Music notes drifting up.
  for (const [nx, ny] of [[0.72, 0.3], [0.8, 0.18], [0.3, 0.22]] as Array<[number, number]>) {
    disc(x + w * nx, y + h * ny + 6, 3, CREAM);
    line(x + w * nx + 3, y + h * ny + 6, x + w * nx + 3, y + h * ny - 4, CREAM, 1);
    line(x + w * nx + 3, y + h * ny - 4, x + w * nx + 7, y + h * ny - 2, CREAM, 1);
  }
  // Audience heads.
  for (let i = 0; i < 8; i++) disc(x + 16 + i * 29, y + h - 1, 4, NAVY);
  speckle(x, y, w, 10, CREAM, 12, 157);
  // Curtains at both sides, with fold lines.
  fillRect(x, y, 10, h - 12, RED);
  fillRect(x + w - 10, y, 10, h - 12, RED);
  for (let i = 0; i < 4; i++) {
    line(x + 2 + i * 2, y, x + 2 + i * 2, y + h - 12, NAVY, 1);
    line(x + w - 3 - i * 2, y, x + w - 3 - i * 2, y + h - 12, NAVY, 1);
  }
  speckle(x + 12, y, w - 24, h - 14, CREAM, 90, 3024);
  clearClip();
}

function sceneRecount(x: number, y: number, w: number, h: number): void {
  setClip(x, y, w, h);
  fillRect(x, y, w, h, CREAM);
  // Green hills at the back (drawn in navy tones of the palette).
  poly([x, y + h - 16, x + w * 0.3, y + h - 30, x + w * 0.55, y + h - 16], NAVY);
  poly([x + w * 0.45, y + h - 16, x + w * 0.75, y + h - 32, x + w, y + h - 16], NAVY);
  dither(x, y + h - 32, w, 16, CREAM, 1);
  // Contour lines following the hill shapes.
  for (let i = 0; i < 3; i++) {
    line(x + 8 + i * 8, y + h - 18 - i * 2, x + w * 0.3, y + h - 27 - i * 2, CREAM, 1);
    line(x + w * 0.52 + i * 6, y + h - 18 - i * 2, x + w * 0.75, y + h - 29 - i * 2, CREAM, 1);
  }
  fillRect(x, y + h - 16, w, 16, NAVY);
  // The Beehive: stacked tapering rings, alternating inks.
  const bx = x + w * 0.3;
  for (let i = 0; i < 5; i++) {
    const rw = 34 - i * 5;
    fillRect(bx - rw / 2, y + h - 16 - (i + 1) * 6, rw, 5, i % 2 === 0 ? CREAM : RED);
  }
  tri(bx - 8, y + h - 46, bx + 8, y + h - 46, bx, y + h - 52, CREAM);
  line(bx, y + h - 52, bx, y + h - 56, RED, 1);
  disc(bx, y + h - 57, 2, RED); // flag
  // Ballot box in front, papers going in.
  fillRect(x + w * 0.58, y + h - 30, 44, 22, RED);
  fillRect(x + w * 0.58 + 6, y + h - 32, 32, 3, NAVY); // slot lid
  fillRect(x + w * 0.58 + 19, y + h - 38, 7, 7, CREAM); // paper entering
  line(x + w * 0.58 + 20, y + h - 37, x + w * 0.58 + 25, y + h - 37, NAVY, 1);
  // The big confirming tick.
  line(x + w * 0.82, y + 14, x + w * 0.88, y + 22, RED, 3);
  line(x + w * 0.88, y + 22, x + w * 0.97, y + 6, RED, 3);
  // Officials recounting at a table.
  fillRect(x + 8, y + h - 22, 40, 3, CREAM);
  figure(x + 16, y + h - 17, 6, CREAM, 2);
  figure(x + 40, y + h - 17, 6, CREAM, 0);
  fillRect(x + 22, y + h - 25, 8, 4, CREAM); // paper stack
  fillRect(x + 32, y + h - 24, 8, 3, RED);
  speckle(x, y + h - 16, w, 14, CREAM, 16, 163);
  clearClip();
}

// ------------------------------------------------------------------ pages
type Panel = { scene: (x: number, y: number, w: number, h: number) => void; head: string };
const PANELS: Panel[] = [
  { scene: sceneUkraine, head: "12 KILLED AS RUSSIAN MISSILES HIT KYIV AND THE KANIV DAM" },
  { scene: sceneMine, head: "SIEGE ENDS: 8 HOSTAGES DEAD, ALL 7 GUNMEN KILLED AT REKO DIQ" },
  { scene: sceneVillage, head: "AT LEAST 50 KILLED IN RAIDS ON FIVE PLATEAU VILLAGES" },
  { scene: sceneTunnel, head: "26 KILLED IN FUJIAN TUNNEL FIRE" },
  { scene: sceneGaza, head: "12 GAZA CAMPS FLOODED; MENINGITIS CASES REACH 570" },
  { scene: scenePort, head: "SAUDI ARABIA PLEDGES RESPONSE AFTER HOUTHI STRIKES" },
  { scene: sceneTanker, head: "TANKER CATCHES FIRE NEAR FUJAIRAH; CREW SAFE" },
  { scene: sceneClinic, head: "EBOLA PASSES 12,500 CASES AND 6,166 DEATHS" },
  { scene: sceneAsteroid, head: "TIANWEN-2 TAKES FIRST SAMPLES FROM ASTEROID KAMO'OALEWA" },
  { scene: sceneVote, head: "GAMBIA VOTES FOR A PRESIDENT; MARBLE COUNT UNDER WAY" },
  { scene: scenePodium, head: "MI6 CHIEF: 600,000 RUSSIAN TROOPS KILLED IN UKRAINE" },
  { scene: sceneAgency, head: "FBI NAMES AI ATTACK TOOL ARTEX IN NEW ADVISORY" },
  { scene: sceneRace, head: "HADJAR TAKES MAIDEN F1 POLE AT THE ABU DHABI FINALE" },
  { scene: sceneFootball, head: "CHELSEA BEAT 10-MAN LIVERPOOL 3-0 AT THE BRIDGE" },
  { scene: sceneStage, head: "TRUMP GRANTS A POSTHUMOUS PARDON TO BILLIE HOLIDAY" },
  { scene: sceneRecount, head: "RECOUNT CONFIRMS LABOUR WIN IN A CLOSE NZ ELECTORATE" },
];

const BRIEFS: string[] = [
  "SOUTH SUDAN CLOSES VOTER REGISTRATION: 2,862,400 ON THE ROLL - NEC",
  "736,000 PEOPLE FACE ACUTE FOOD INSECURITY IN WARRAP STATE - UNMISS",
  "IRAN'S GUARD CLAIMS FIVE TANKERS HIT NEAR HORMUZ - NOT VERIFIED",
  "UN CHIEF FLOATS HORMUZ-FOR-ENRICHMENT IDEA TO EASE GULF STANDOFF",
  "DE WEVER CALLS BELGIUM COALITION TALKS FOR MONDAY TO AVERT COLLAPSE",
  "AFD SEEKS ITS FIRST STATE PREMIER IN SAXONY-ANHALT, GERMANY",
  "GREEK TAX PORTAL TAKEN OFFLINE BY CYBERATTACK, OFFICIALS SAY",
  "PAPUA UNREST DEATH TOLL REACHES 62 IN INDONESIA'S EAST",
  "QATAR KEEPS MEDIATING BETWEEN WASHINGTON AND TEHRAN AT DOHA",
  "HEZBOLLAH VOWS MORE PROTESTS OVER LEBANON DISARMAMENT MOVES",
  "BETHLEHEM READIES CHRISTMAS AT THE CHURCH OF THE NATIVITY",
  "EU SENDS UKRAINE 1.8BN EUROS IN DEFENCE LOAN FINANCING",
  "UKRAINE AND POLAND DETAIN 42 IN RUSSIAN SABOTAGE PROBE",
  "FRANCE PLANS TO HALVE RUSSIAN TOURIST VISAS IN 2027",
  "TRUMP NAMES MIKE WALTZ PRESS SECRETARY FROM JANUARY 1",
  "TRUMP RENEWS PUSH FOR A $1.5 TRILLION DEFENCE BUDGET",
  "CANADA PM CARNEY TO RECEIVE THE CHARLEMAGNE PRIZE",
  "OBJECTS THROWN AT MACHADO OPPOSITION CONVOY IN VENEZUELA",
  "HARDSHIP STRAINS PROTECTION FOR CUBA'S SEA TURTLES - REUTERS",
  "LEAFLETS DROPPED OVER HAVANA CALL FOR ELECTIONS",
  "SEVERE STORMS BRING TORNADO RISK ACROSS THE SOUTHERN PLAINS",
  "21 MORE INFANT REMAINS FOUND AT TUAM HOME; TOTAL NOW 130",
  "1,098-CARAT CULLINAN STAR DIAMOND UNVEILED BEFORE 2027 SALE",
  "EUROVISION LEGEND RALPH SIEGEL DIES IN MUNICH AT 81",
  "YOUTUBE CUTS SUBSCRIPTION PAY FOR FULLY AI-MADE SONGS",
  "WELSH TEACHER FINALLY SECURES 12M-POUND LOTTERY WIN",
  "BINANCE DETAILS $6.3 BILLION HEIST IN NEW DISCLOSURE",
  "BOSTON BEATS DETROIT 117-103 IN NBA CUP QUARTERFINAL",
  "AUSTRALIAN SWIMMERS WIN WORLD SHORT COURSE GOLDS",
  "NAURU REQUIRES HIV TESTS FOR TRAVELLERS TRANSITING FIJI",
  "WORLD BANK AIMS TO MATCH $100BN FUND FOR POOREST COUNTRIES",
  "FIRST SEASONAL SNOWFALL BRINGS SMOG RELIEF TO KASHMIR",
  "ANCIENT MAYA TOMBS UNEARTHED IN GUATEMALA",
  "BRETON PORT MARKS 250 YEARS SINCE FRANKLIN'S ARRIVAL",
  "RIYADH SAYS IT INTERCEPTED A MISSILE AIMED AT THE CAPITAL REGION",
];

function drawPage(): void {
  fillRect(0, 0, W, H, CREAM);
  speckle(0, 0, W, H, NAVY, 1200, 5001); // newsprint grain under everything
  speckle(0, 0, W, H, RED, 60, 5002);
  // ---------------------------------------------------------- masthead
  fillRect(0, 0, W, 92, NAVY);
  speckle(0, 0, W, 92, CREAM, 500, 4001); // letterpress grain in the masthead
  halftone(0, 0, W, 92, CREAM, 0.015, 0.015, 7003);
  speckle(0, 0, W, 92, RED, 40, 4002);
  drawTextCentered(512, 6, "ALL THE NEWS OF A SINGLE DAY, DRAWN AND SET BY HAND", 1, CREAM);
  drawText(16, 26, "VOL. I", 1, CREAM);
  drawText(16, 38, "NO. 339", 1, CREAM);
  const late = "LATE EDITION";
  drawText(W - 16 - textWidth(late, 1), 26, late, 1, CREAM);
  const price = "PRICE: ONE LOOK";
  drawText(W - 16 - textWidth(price, 1), 38, price, 1, CREAM);
  drawTextCentered(512, 16, "THE SATURDAY WORLD", 5, CREAM);
  drawTextCentered(512, 58, "SATURDAY 5 DECEMBER 2026", 3, RED);
  fillRect(0, 92, W, 4, RED);
  // --------------------------------------------------------- stat strip
  fillRect(14, 100, 996, 24, RED);
  drawTextCentered(512, 109, "MARKET CLOSES - S&P 500 7,297.07 -1.47% - NASDAQ -2.37% - NIKKEI -2.70% - FTSE +0.46% - DAX +0.40% - BRENT $91.63 - GOLD $3,783.3 +0.33%", 1, CREAM);
  // --------------------------------------------------------------- hero
  sceneHero(14, 132, 542, 256);
  frameRect(14, 132, 542, 256, NAVY, 2);
  drawTextBold(570, 136, "THE LEAD - HORMUZ", 2, RED);
  const heroLines = ["PILOT RESCUED", "AFTER F-16", "GOES DOWN", "NEAR HORMUZ"];
  heroLines.forEach((s, i) => drawTextBold(570, 158 + i * 32, s, 4, NAVY));
  fillRect(570, 288, 440, 3, RED);
  const heroBody = [
    "A US AIR FORCE F-16 WENT DOWN OVER THE STRAIT OF HORMUZ.",
    "THE PILOT EJECTED AND WAS PULLED FROM THE SEA BY A SARONIC",
    "CORSAIR DRONE BOAT OFF THE COAST OF OMAN, THEN FLOWN OUT BY",
    "RESCUE HELICOPTERS. CENTCOM SAYS HE IS IN GOOD CONDITION",
    "AND THE CAUSE IS UNDER INVESTIGATION. TEHRAN OFFERED RIVAL",
    "ACCOUNTS; WASHINGTON SAYS NOTHING IS YET CONFIRMED.",
  ];
  heroBody.forEach((s, i) => drawText(570, 300 + i * 11, s, 1, NAVY));
  drawText(570, 374, "PICTURE: THE RESCUE, DRAWN FROM THE DAY'S REPORTS", 1, RED);
  // ----------------------------------------------------------- timeline
  fillRect(14, 394, 996, 38, NAVY);
  drawTextBold(24, 409, "UTC", 2, RED);
  line(120, 413, 996, 413, CREAM, 1);
  const marks: Array<{ x: number; label: string; above: boolean }> = [
    { x: 268, label: "03:59 TIANWEN-2 TOUCHES THE ASTEROID", above: true },
    { x: 578, label: "12:30 CHELSEA 3-0 LIVERPOOL", above: false },
    { x: 634, label: "14:00 HADJAR ON POLE, ABU DHABI", above: true },
    { x: 742, label: "17:00 GAMBIA POLLS CLOSE", above: false },
    { x: 928, label: "LATE: REKO DIQ SIEGE ENDS", above: true },
  ];
  for (const m of marks) {
    disc(m.x, 413, 3, RED);
    if (m.above) {
      line(m.x, 410, m.x, 404, CREAM, 1);
      drawText(m.x - Math.floor(textWidth(m.label, 1) / 2), 397, m.label, 1, CREAM);
    } else {
      line(m.x, 416, m.x, 420, CREAM, 1);
      drawText(m.x - Math.floor(textWidth(m.label, 1) / 2), 422, m.label, 1, CREAM);
    }
  }
  // ------------------------------------------------------------- panels
  const colW = 243;
  const rowH = 84;
  PANELS.forEach((p, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = 14 + col * (colW + 7);
    const y = 440 + row * (rowH + 6);
    frameRect(x, y, colW, rowH, NAVY, 1);
    fillRect(x, y, colW, 3, RED);
    p.scene(x + 3, y + 5, colW - 6, 48);
    // A halftone grain over the artwork only, like ink on newsprint.
    setClip(x + 3, y + 5, colW - 6, 48);
    speckle(x + 3, y + 5, colW - 6, 48, NAVY, 380, 6000 + i * 2);
    speckle(x + 3, y + 5, colW - 6, 48, CREAM, 380, 6001 + i * 2);
    halftone(x + 3, y + 5, colW - 6, 48, NAVY, 0.018, 0.018, 8000 + i * 2);
    halftone(x + 3, y + 5, colW - 6, 48, CREAM, 0.018, 0.018, 8001 + i * 2);
    clearClip();
    const lines = wrapText(p.head, 1, colW - 10);
    lines.slice(0, 2).forEach((s, li) => drawTextBold(x + 5, y + 58 + li * 11, s, 1, NAVY));
  });
  // ------------------------------------------------------------- briefs
  drawTextBold(14, 802, "IN BRIEF", 2, RED);
  drawTextBold(14 + textWidth("IN BRIEF", 2) + 12, 802, "- 35 MORE STORIES OF THE DAY", 2, NAVY);
  fillRect(14, 820, 996, 2, NAVY);
  BRIEFS.forEach((b, i) => {
    const col = i < 18 ? 0 : 1;
    const row = i < 18 ? i : i - 18;
    const x = col === 0 ? 14 : 524;
    const y = 828 + row * 10;
    fillRect(x, y + 2, 3, 3, RED);
    drawText(x + 8, y, b, 1, NAVY);
  });
  drawTextCentered(512, 1009, "SET IN THREE INKS ONLY: NAVY, CREAM AND RED - EVERY STORY LOGGED WITH ITS SOURCE", 1, NAVY);
  // A printer's frame around the whole page, with corner ornaments.
  frameRect(3, 3, W - 6, H - 6, NAVY, 1);
  for (const [fx, fy] of [[10, 98], [W - 13, 98], [10, H - 12], [W - 13, H - 12]] as Array<[number, number]>) {
    fillRect(fx, fy, 3, 3, RED);
  }
}

// ------------------------------------------------------------------- main
drawPage();
const png = encodePng();
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
console.log(`entry.png written: ${png.length} bytes`);
