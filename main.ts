// One day, one image: Saturday 5 December 2026 world news poster.
// Node standard library only. Deterministic: fixed seed, no clock, no network.
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const W = 1024, H = 1024, SS = 2, IW = W * SS, IH = H * SS;
const px = new Float32Array(IW * IH * 3);
function rng(seed) { let a = seed >>> 0; return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rand = rng(20261205);
const NAVY = [29, 47, 82], CREAM = [247, 242, 231], RED = [179, 53, 44], INK = [24, 28, 38];
const PAPER = [247, 242, 231], SKY = [168, 196, 222], GOLD = [216, 164, 65], TEAL = [46, 110, 108], GREEN = [74, 128, 74], GREY = [110, 116, 128], SMOKE = [70, 74, 84], ORANGE = [232, 116, 40], WHITE = [255, 255, 255], BLACK = [10, 10, 12];
function blend(x, y, c, a) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= IW || y >= IH) return; const i = (y * IW + x) * 3; px[i] = px[i] * (1 - a) + c[0] * a; px[i + 1] = px[i + 1] * (1 - a) + c[1] * a; px[i + 2] = px[i + 2] * (1 - a) + c[2] * a; }
function rect(x, y, w, h, c, a) { const X = Math.round(x * SS), Y = Math.round(y * SS), Wd = Math.round(w * SS), Hd = Math.round(h * SS); for (let j = Y; j < Y + Hd; j++) for (let i = X; i < X + Wd; i++) blend(i, j, c, a === undefined ? 1 : a); }
function grad(x, y, w, h, top, bot) { const Y = Math.round(y * SS), Hd = Math.round(h * SS); for (let j = 0; j < Hd; j++) { const t = Hd <= 1 ? 0 : j / (Hd - 1); const c = [top[0] + (bot[0] - top[0]) * t, top[1] + (bot[1] - top[1]) * t, top[2] + (bot[2] - top[2]) * t]; rect(x, y + j / SS, w, 1 / SS + 0.01, c, 1); } }
function circ(cx, cy, r, c, a) { const CX = cx * SS, CY = cy * SS, R = r * SS; const x0 = Math.floor(CX - R), x1 = Math.ceil(CX + R), y0 = Math.floor(CY - R), y1 = Math.ceil(CY + R); for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const d = Math.sqrt((i - CX) * (i - CX) + (j - CY) * (j - CY)); if (d <= R) blend(i, j, c, (a === undefined ? 1 : a) * Math.min(1, R - d + 0.5)); } }
function ell(cx, cy, rx, ry, c, a) { const CX = cx * SS, CY = cy * SS, RX = rx * SS, RY = ry * SS; for (let j = Math.floor(CY - RY); j <= CY + RY; j++) for (let i = Math.floor(CX - RX); i <= CX + RX; i++) { const d = ((i - CX) / RX) * ((i - CX) / RX) + ((j - CY) / RY) * ((j - CY) / RY); if (d <= 1) blend(i, j, c, a === undefined ? 1 : a); } }
function line(x1, y1, x2, y2, w, c, a) { const steps = Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) * SS * 2) + 1; for (let s = 0; s <= steps; s++) { const t = s / steps; circ(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, w / 2, c, a); } }
function tri(x1, y1, x2, y2, x3, y3, c, a) { const minx = Math.min(x1, x2, x3), maxx = Math.max(x1, x2, x3), miny = Math.min(y1, y2, y3), maxy = Math.max(y1, y2, y3); const d = (x2 - x1) * (y3 - y1) - (y2 - y1) * (x3 - x1); for (let y = Math.floor(miny * SS); y <= maxy * SS; y++) for (let x = Math.floor(minx * SS); x <= maxx * SS; x++) { const pxf = x / SS, pyf = y / SS; const w1 = ((x2 - pxf) * (y3 - pyf) - (y2 - pyf) * (x3 - pxf)) / d, w2 = ((x3 - pxf) * (y1 - pyf) - (y3 - pyf) * (x1 - pxf)) / d, w3 = 1 - w1 - w2; if (w1 >= 0 && w2 >= 0 && w3 >= 0) blend(x, y, c, a === undefined ? 1 : a); } }
function poly(pts, c, a) { let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9; for (const p of pts) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); } for (let y = Math.floor(miny * SS); y <= maxy * SS; y++) for (let x = Math.floor(minx * SS); x <= maxx * SS; x++) { const fx = x / SS, fy = y / SS; let inside = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1]; if (((yi > fy) !== (yj > fy)) && (fx < (xj - xi) * (fy - yi) / (yj - yi) + xi)) inside = !inside; } if (inside) blend(x, y, c, a === undefined ? 1 : a); } }
// 5x7 font
const F = { A: "01110 10001 10001 11111 10001 10001 10001", B: "11110 10001 10001 11110 10001 10001 11110", C: "01110 10001 10000 10000 10000 10001 01110", D: "11100 10010 10001 10001 10001 10010 11100", E: "11111 10000 10000 11110 10000 10000 11111", F: "11111 10000 10000 11110 10000 10000 10000", G: "01110 10001 10000 10111 10001 10001 01111", H: "10001 10001 10001 11111 10001 10001 10001", I: "01110 00100 00100 00100 00100 00100 01110", J: "00111 00010 00010 00010 00010 10010 01100", K: "10001 10010 10100 11000 10100 10010 10001", L: "10000 10000 10000 10000 10000 10000 11111", M: "10001 11011 10101 10101 10001 10001 10001", N: "10001 11001 10101 10011 10001 10001 10001", O: "01110 10001 10001 10001 10001 10001 01110", P: "11110 10001 10001 11110 10000 10000 10000", Q: "01110 10001 10001 10001 10101 10010 01101", R: "11110 10001 10001 11110 10100 10010 10001", S: "01111 10000 10000 01110 00001 00001 11110", T: "11111 00100 00100 00100 00100 00100 00100", U: "10001 10001 10001 10001 10001 10001 01110", V: "10001 10001 10001 10001 10001 01010 00100", W: "10001 10001 10001 10101 10101 11011 10001", X: "10001 01010 00100 00100 00100 01010 10001", Y: "10001 01010 00100 00100 00100 00100 00100", Z: "11111 00001 00010 00100 01000 10000 11111", "0": "01110 10001 10011 10101 11001 10001 01110", "1": "00100 01100 00100 00100 00100 00100 01110", "2": "01110 10001 00001 00110 01000 10000 11111", "3": "11110 00001 00001 01110 00001 00001 11110", "4": "00010 00110 01010 10001 11111 00010 00010", "5": "11111 10000 11110 00001 00001 10001 01110", "6": "00110 01000 10000 11110 10001 10001 01110", "7": "11111 00001 00010 00100 01000 01000 01000", "8": "01110 10001 10001 01110 10001 10001 01110", "9": "01110 10001 10001 01111 00001 00010 01100", " ": "00000 00000 00000 00000 00000 00000 00000", ".": "00000 00000 00000 00000 00000 01100 01100", ",": "00000 00000 00000 00000 01100 00100 01000", ":": "00000 01100 01100 00000 01100 01100 00000", "-": "00000 00000 00000 01111 00000 00000 00000", "'": "00100 00100 01000 00000 00000 00000 00000", "!": "00100 00100 00100 00100 00100 00000 00100", "?": "01110 10001 00001 00110 00100 00000 00100", "/": "00001 00010 00010 00100 01000 01000 10000", "(": "00010 00100 01000 01000 01000 00100 00010", ")": "01000 00100 00010 00010 00010 00100 01000", "+": "00000 00100 00100 01110 00100 00100 00000", "%": "11001 11010 00010 00100 01000 01011 10011", "$": "00100 01111 10100 01110 00101 11110 00100", "#": "01010 01010 11111 01010 11111 01010 01010", "&": "01100 10010 10100 01000 10101 10010 01101", "*": "00000 10101 01110 10101 00000 00000 00000", "=": "00000 00000 11111 00000 11111 00000 00000", "•": "00000 00000 01110 01110 01110 00000 00000" };
function text(str, x, y, s, c, bold) { let cx = x; const g = F; for (const ch0 of String(str)) { const ch = ch0.toUpperCase(); const gl = g[ch] || g[" "]; const rows = gl.split(" "); for (let r = 0; r < 7; r++) for (let col = 0; col < 5; col++) if (rows[r][col] === "1") { rect(cx + col * s, y + r * s, s, s, c, 1); if (bold) rect(cx + col * s + s * 0.55, y + r * s, s * 0.6, s, c, 1); } cx += 6 * s; } return cx - x; }
function tw(str, s) { return String(str).length * 6 * s; }
function wrap(str, s, maxw) { const words = String(str).split(" "); const lines = []; let cur = ""; for (const wd of words) { const t = cur ? cur + " " + wd : wd; if (tw(t, s) > maxw && cur) { lines.push(cur); cur = wd; } else cur = t; } if (cur) lines.push(cur); return lines; }

// ---------- scenes (panel-local coords, w x h box) ----------
function scene(kind, x, y, w, h) {
  grad(x, y, w, h, SKY, [214, 226, 240]);
  if (kind === "tunnel") { grad(x, y, w, h, [52, 56, 66], [96, 92, 84]); poly([[x, y + h], [x + w * 0.30, y + h * 0.18], [x + w * 0.70, y + h * 0.18], [x + w, y + h]], [30, 30, 36]); ell(x + w / 2, y + h * 0.62, w * 0.20, h * 0.30, [16, 16, 20]); for (let i = 0; i < 7; i++) circ(x + w / 2 + (rand() - 0.5) * w * 0.3, y + h * (0.25 + rand() * 0.3), 3 + rand() * 6, SMOKE, 0.55); for (let i = 0; i < 5; i++) { const fx = x + w * (0.38 + rand() * 0.24), fy = y + h * (0.55 + rand() * 0.25); tri(fx, fy, fx + 5, fy - 14 - rand() * 10, fx + 10, fy, ORANGE, 0.95); tri(fx + 2, fy, fx + 5, fy - 8, fx + 8, fy, GOLD, 0.95); } rect(x + w * 0.40, y + h * 0.78, w * 0.20, h * 0.10, [40, 44, 52]); rect(x, y + h * 0.92, w, h * 0.08, [22, 22, 26]); }
  else if (kind === "mine") { rect(x, y + h * 0.72, w, h * 0.28, [168, 132, 92]); tri(x + w * 0.08, y + h * 0.72, x + w * 0.30, y + h * 0.30, x + w * 0.52, y + h * 0.72, [140, 104, 70]); tri(x + w * 0.48, y + h * 0.72, x + w * 0.68, y + h * 0.38, x + w * 0.90, y + h * 0.72, [150, 114, 78]); rect(x + w * 0.60, y + h * 0.52, w * 0.05, h * 0.22, [60, 60, 66]); rect(x + w * 0.52, y + h * 0.50, w * 0.21, 3, [60, 60, 66]); rect(x + w * 0.14, y + h * 0.80, w * 0.16, h * 0.09, GOLD); circ(x + w * 0.17, y + h * 0.92, 3.4, INK); circ(x + w * 0.27, y + h * 0.92, 3.4, INK); circ(x + w * 0.84, y + h * 0.16, 7, [250, 220, 130], 0.9); }
  else if (kind === "jet") { grad(x, y, w, h, [120, 160, 205], [196, 216, 234]); rect(x, y + h * 0.74, w, h * 0.26, [64, 110, 150]); for (let i = 0; i < 6; i++) line(x + rand() * w, y + h * (0.78 + rand() * 0.16), x + rand() * w * 0.3, y + h * (0.78 + rand() * 0.16), 1.2, WHITE, 0.5); poly([[x + w * 0.16, y + h * 0.44], [x + w * 0.62, y + h * 0.30], [x + w * 0.80, y + h * 0.40], [x + w * 0.60, y + h * 0.46], [x + w * 0.72, y + h * 0.58], [x + w * 0.52, y + h * 0.52], [x + w * 0.24, y + h * 0.54]], [196, 202, 212]); circ(x + w * 0.80, y + h * 0.40, 3, ORANGE, 0.9); for (let i = 0; i < 5; i++) circ(x + w * (0.82 + i * 0.03), y + h * (0.42 + i * 0.05), 4 + i * 2, SMOKE, 0.35); rect(x + w * 0.55, y + h * 0.80, w * 0.30, h * 0.07, [52, 56, 62]); tri(x + w * 0.85, y + h * 0.80, x + w * 0.85, y + h * 0.68, x + w * 0.92, y + h * 0.80, [52, 56, 62]); circ(x + w * 0.60, y + h * 0.16, 8, [250, 220, 130], 0.85); }
  else if (kind === "kyiv") { grad(x, y, w, h, [86, 96, 122], [168, 158, 140]); for (let i = 0; i < 6; i++) { const bw = w * (0.10 + rand() * 0.06), bx = x + i * w * 0.16, bh = h * (0.34 + rand() * 0.3); rect(bx, y + h - bh - h * 0.12, bw, bh, [58, 62, 74]); for (let wy = 0; wy < 4; wy++) for (let wx = 0; wx < 3; wx++) if (rand() > 0.45) rect(bx + 3 + wx * bw * 0.3, y + h - bh - h * 0.12 + 4 + wy * bh * 0.2, 3.4, 4.4, [250, 214, 120], 0.95); } rect(x, y + h * 0.88, w, h * 0.12, [40, 42, 50]); for (let i = 0; i < 6; i++) circ(x + w * (0.15 + rand() * 0.7), y + h * (0.10 + rand() * 0.22), 5 + rand() * 8, SMOKE, 0.5); tri(x + w * 0.70, y + h * 0.30, x + w * 0.74, y + h * 0.16, x + w * 0.78, y + h * 0.30, ORANGE, 0.9); }
  else if (kind === "gavel") { grad(x, y, w, h, [196, 178, 148], [226, 208, 178]); for (let i = 0; i < 4; i++) { rect(x + w * (0.08 + i * 0.24), y + h * 0.10, w * 0.09, h * 0.62, [226, 218, 200]); rect(x + w * (0.05 + i * 0.24), y + h * 0.05, w * 0.15, h * 0.06, [206, 196, 176]); } rect(x, y + h * 0.72, w, h * 0.28, [120, 88, 58]); line(x + w * 0.30, y + h * 0.62, x + w * 0.62, y + h * 0.34, 4, [90, 62, 36]); rect(x + w * 0.58, y + h * 0.26, w * 0.16, h * 0.09, [90, 62, 36]); ell(x + w * 0.66, y + h * 0.82, w * 0.16, h * 0.05, [70, 48, 28]); rect(x + w * 0.55, y + h * 0.79, w * 0.22, h * 0.035, [90, 62, 36]); }
  else if (kind === "chip") { grad(x, y, w, h, [30, 44, 74], [52, 74, 118]); for (let i = 0; i < 9; i++) { line(x + w * (0.08 + i * 0.105), y + h * 0.12, x + w * (0.08 + i * 0.105), y + h * 0.88, 0.8, [90, 190, 160], 0.35); line(x, y + h * (0.14 + i * 0.09), x + w, y + h * (0.14 + i * 0.09), 0.8, [90, 190, 160], 0.25); } rect(x + w * 0.32, y + h * 0.26, w * 0.36, h * 0.48, [22, 120, 90]); rect(x + w * 0.37, y + h * 0.33, w * 0.26, h * 0.34, [16, 88, 66]); for (let i = 0; i < 5; i++) { rect(x + w * (0.24 + i * 0.02), y + h * (0.30 + i * 0.09), w * 0.08, 2.4, GOLD); rect(x + w * 0.68, y + h * (0.30 + i * 0.09), w * 0.08, 2.4, GOLD); } poly([[x + w * 0.78, y + h * 0.62], [x + w * 0.88, y + h * 0.78], [x + w * 0.68, y + h * 0.78]], [240, 90, 80]); line(x + w * 0.14, y + h * 0.80, x + w * 0.44, y + h * 0.66, 2.6, [240, 90, 80]); line(x + w * 0.44, y + h * 0.66, x + w * 0.60, y + h * 0.74, 2.6, [240, 90, 80]); }
  else if (kind === "space") { grad(x, y, w, h, [8, 10, 26], [24, 30, 58]); for (let i = 0; i < 42; i++) circ(x + rand() * w, y + rand() * h, 0.8 + rand() * 1.1, WHITE, 0.5 + rand() * 0.5); ell(x + w * 0.34, y + h * 0.52, w * 0.20, h * 0.30, [150, 138, 122]); ell(x + w * 0.28, y + h * 0.44, w * 0.13, h * 0.19, [172, 160, 142]); circ(x + w * 0.30, y + h * 0.42, 3.6, [110, 100, 90]); circ(x + w * 0.38, y + h * 0.60, 2.6, [110, 100, 90]); poly([[x + w * 0.62, y + h * 0.30], [x + w * 0.80, y + h * 0.22], [x + w * 0.84, y + h * 0.34], [x + w * 0.66, y + h * 0.42]], GOLD); rect(x + w * 0.55, y + h * 0.36, w * 0.09, h * 0.07, [200, 204, 214]); line(x + w * 0.60, y + h * 0.40, x + w * 0.44, y + h * 0.48, 2, [200, 204, 214]); circ(x + w * 0.90, y + h * 0.82, 9, [90, 130, 200], 0.9); }
  else if (kind === "health") { grad(x, y, w, h, [214, 232, 224], [240, 246, 240]); circ(x + w * 0.50, y + h * 0.46, w * 0.30, WHITE, 0.65); rect(x + w * 0.44, y + h * 0.20, w * 0.12, h * 0.52, RED); rect(x + w * 0.30, y + h * 0.34, w * 0.40, h * 0.24, RED); line(x + w * 0.16, y + h * 0.80, x + w * 0.44, y + h * 0.56, 5, [150, 156, 166]); poly([[x + w * 0.44, y + h * 0.56], [x + w * 0.52, y + h * 0.50], [x + w * 0.56, y + h * 0.60], [x + w * 0.48, y + h * 0.65]], [150, 156, 166]); rect(x + w * 0.50, y + h * 0.44, w * 0.20, h * 0.13, [120, 200, 220], 0.8); text("$40", x + w * 0.58, y + h * 0.70, 2.0, TEAL, true); }
  else if (kind === "boat") { grad(x, y, w, h, [110, 140, 175], [70, 104, 148]); rect(x, y + h * 0.55, w, h * 0.45, [44, 84, 124]); for (let i = 0; i < 7; i++) ell(x + rand() * w, y + h * (0.60 + rand() * 0.32), 8 + rand() * 10, 2.2, WHITE, 0.35); poly([[x + w * 0.22, y + h * 0.58], [x + w * 0.78, y + h * 0.58], [x + w * 0.68, y + h * 0.74], [x + w * 0.32, y + h * 0.74]], [120, 62, 40]); rect(x + w * 0.44, y + h * 0.38, w * 0.12, h * 0.20, [226, 220, 205]); for (let i = 0; i < 5; i++) circ(x + w * (0.30 + i * 0.10), y + h * 0.52, 3.2, [40, 44, 54]); line(x + w * 0.82, y + h * 0.30, x + w * 0.82, y + h * 0.62, 1.6, WHITE, 0.8); circ(x + w * 0.82, y + h * 0.27, 4.4, ORANGE); }
  else if (kind === "vote") { grad(x, y, w, h, [226, 206, 168], [240, 226, 196]); ell(x + w * 0.32, y + h * 0.52, w * 0.17, h * 0.34, [46, 110, 70]); rect(x + w * 0.17, y + h * 0.30, w * 0.30, h * 0.07, [30, 84, 52]); ell(x + w * 0.68, y + h * 0.52, w * 0.17, h * 0.34, [196, 60, 52]); rect(x + w * 0.53, y + h * 0.30, w * 0.30, h * 0.07, [160, 44, 40]); circ(x + w * 0.50, y + h * 0.16, 5, [240, 238, 230]); line(x + w * 0.50, y + h * 0.20, x + w * 0.42, y + h * 0.34, 1.6, GREY); circ(x + w * 0.14, y + h * 0.16, 8, [250, 220, 130], 0.9); rect(x + w * 0.60, y + h * 0.03, 40, 19, CREAM); text("53%", x + w * 0.62, y + h * 0.05, 2.0, NAVY, true); }
  else if (kind === "blast") { grad(x, y, w, h, [96, 88, 96], [150, 138, 128]); rect(x + w * 0.10, y + h * 0.52, w * 0.34, h * 0.36, [104, 100, 104]); rect(x + w * 0.56, y + h * 0.60, w * 0.30, h * 0.28, [112, 106, 108]); rect(x + w * 0.24, y + h * 0.30, w * 0.07, h * 0.24, [88, 84, 90]); for (let i = 0; i < 8; i++) circ(x + w * (0.42 + rand() * 0.2), y + h * (0.18 + rand() * 0.3), 6 + rand() * 10, SMOKE, 0.55); tri(x + w * 0.44, y + h * 0.62, x + w * 0.50, y + h * 0.34, x + w * 0.57, y + h * 0.62, ORANGE, 0.95); tri(x + w * 0.47, y + h * 0.62, x + w * 0.50, y + h * 0.46, x + w * 0.54, y + h * 0.62, GOLD, 0.95); rect(x, y + h * 0.88, w, h * 0.12, [60, 56, 60]); }
  else if (kind === "sport") { grad(x, y, w, h, [52, 120, 66], [74, 148, 84]); for (let i = 0; i < 5; i++) rect(x + i * w * 0.2, y, w * 0.1, h, WHITE, 0.10); rect(x, y + h * 0.86, w, h * 0.14, [40, 96, 54]); circ(x + w * 0.50, y + h * 0.60, 9, WHITE); circ(x + w * 0.50, y + h * 0.60, 4, INK); for (let i = 0; i < 6; i++) { const pxp = x + w * (0.14 + rand() * 0.7), pyp = y + h * (0.30 + rand() * 0.4); circ(pxp, pyp, 3, i % 2 ? [30, 70, 170] : [200, 40, 44]); rect(pxp - 2.4, pyp + 3, 4.8, 7, i % 2 ? [30, 70, 170] : [200, 40, 44]); } text("3-0", x + w * 0.06, y + h * 0.08, 2.6, WHITE, true); }
  else if (kind === "gaza") { grad(x, y, w, h, [120, 132, 150], [168, 176, 186]); for (let i = 0; i < 26; i++) line(x + rand() * w, y + rand() * h * 0.4, x + rand() * w * 0.2, y + h * 0.5, 0.9, [210, 222, 236], 0.6); poly([[x + w * 0.10, y + h * 0.78], [x + w * 0.30, y + h * 0.46], [x + w * 0.50, y + h * 0.78]], [196, 186, 168]); poly([[x + w * 0.48, y + h * 0.78], [x + w * 0.66, y + h * 0.52], [x + w * 0.84, y + h * 0.78]], [176, 168, 152]); rect(x, y + h * 0.78, w, h * 0.22, [70, 96, 120]); for (let i = 0; i < 6; i++) ell(x + rand() * w, y + h * (0.82 + rand() * 0.12), 9 + rand() * 8, 2, [190, 208, 224], 0.6); }
  else { grad(x, y, w, h, SKY, CREAM); }
}
// ---------- page ----------
for (let j = 0; j < IH; j++) for (let i = 0; i < IW; i++) { const idx = (j * IW + i) * 3; px[idx] = PAPER[0]; px[idx + 1] = PAPER[1]; px[idx + 2] = PAPER[2]; }
// paper grain (deterministic, lifts file size like print)
for (let n = 0; n < 260000; n++) { const gx = rand() * IW, gy = rand() * IH, v = (rand() - 0.5) * 14; const idx = ((gy | 0) * IW + (gx | 0)) * 3; px[idx] += v; px[idx + 1] += v; px[idx + 2] += v; }
// masthead
rect(0, 0, W, 84, NAVY); rect(0, 84, W, 5, RED);
text("THE WORLD IN ONE DAY", 18, 10, 2, GOLD, true);
text("SATURDAY 5 DECEMBER 2026", 18, 30, 4.6, WHITE, true);
text("32 STORIES - 6 CONTINENTS + SPACE - ONE DAY ONLY", 18, 68, 1.7, [210, 218, 235]);
text("NEWS", 836, 14, 4.4, RED, true); text("POSTER", 836, 52, 2.0, WHITE, true);
// timeline strip
rect(0, 89, W, 34, [238, 230, 214]); rect(0, 121, W, 2, NAVY);
const tl = [["OVERNIGHT", "KYIV STRUCK AGAIN"], ["MORNING", "TUNNEL FIRE KILLS 26"], ["MIDDAY", "MINE HOSTAGES TAKEN"], ["AFTERNOON", "F-16 DOWN AT HORMUZ"], ["EVENING", "HASAN EXECUTED"]];
tl.forEach(function (t, i) { const tx = 14 + i * 202; text(t[0] + " UTC", tx, 93, 1.45, RED, true); text(t[1], tx, 105, 1.28, INK); if (i > 0) rect(14 + i * 202 - 8, 93, 2, 26, [200, 192, 172]); });
// hero
rect(8, 126, 1008, 162, WHITE); rect(8, 126, 1008, 162, NAVY, 0.06); rect(8, 126, 5, 162, RED);
scene("tunnel", 16, 134, 400, 118);
text("CHINA - FUJIAN - TOP STORY", 16, 258, 1.8, RED, true);
text("HERO 1 OF 32", 300, 258, 1.8, NAVY, true);
text("TUNNEL FIRE", 432, 136, 5.2, NAVY, true);
text("KILLS 26", 432, 176, 5.2, RED, true);
const heroLines = ["A SEMI-TRAILER CAUGHT FIRE IN THE JIKENG TUNNEL ON THE", "SHENYANG-HAIKOU EXPRESSWAY. THE BLAZE SPREAD TO OTHER", "VEHICLES. 26 PEOPLE DIED, MOSTLY FROM SMOKE. THE DRIVER", "WAS ARRESTED. THE DEADLIEST ROAD DISASTER OF 2026."];
heroLines.forEach(function (l, i) { text(l, 432, 220 + i * 14.5, 1.72, INK); });
text("SOURCES: HORIZON (4 SRC) - BBC VIA DIGESTS", 432, 282, 1.45, GREY);
// map band
rect(8, 292, 1008, 138, [214, 226, 238]); rect(8, 292, 1008, 18, NAVY);
text("WHERE IT HAPPENED - STORY MAP (NUMBERS = PANELS BELOW)", 16, 297, 1.7, WHITE, true);
(function map() {
  const mx = 16, my = 314, mw = 992, mh = 110;
  function ll(lon, lat) { return [mx + (lon + 180) / 360 * mw, my + (82 - lat) / 120 * mh]; }
  const land = [58, 122, 74];
  const blobs = [[-100,48,40,15],[-85,37,20,9],[-120,58,15,9],[-95,67,24,6],[-152,64,12,5],[-102,22,10,6],[-88,14,7,4],[-62,-12,13,17],[-70,-30,8,12],[-56,-2,12,7],[12,50,17,7],[2,44,8,5],[22,57,10,5],[-4,40,7,4],[8,6,21,11],[20,-14,13,13],[24,25,12,7],[46,6,7,6],[19,-27,9,6],[85,52,50,11],[112,34,18,10],[78,22,9,9],[104,14,7,6],[138,37,10,7],[50,28,11,6],[62,32,10,6],[112,-2,15,3],[134,-25,13,7],[172,-42,4,4],[46,-19,4,5]];
  for (const b of blobs) { const p = ll(b[0], b[1]); ell(p[0], p[1], b[2] / 360 * mw * 1.05, b[3] / 120 * mh * 1.55, land, 0.95); }
  for (let gx = 0; gx <= 12; gx++) line(mx + gx * mw / 12, my, mx + gx * mw / 12, my + mh, 0.5, WHITE, 0.25);
  for (let gy = 0; gy <= 4; gy++) line(mx, my + gy * mh / 4, mx + mw, my + gy * mh / 4, 0.5, WHITE, 0.25);
  const dots = [[118, 24, "1"], [62, 29, "2"], [56, 26, "3"], [31, 50, "4"], [-99, 31, "5"], [-77, 39, "6"], [28, -14, "8"], [10, 37, "9"], [-17, 13, "10"], [43, 55, "11"], [0, 51, "12"], [34, 31, "13"]];
  for (const d of dots) { const p = ll(d[0], d[1]); circ(p[0], p[1], 8, WHITE); circ(p[0], p[1], 6.8, RED); text(d[2], p[0] - (d[2].length > 1 ? 6.5 : 3.2), p[1] - 4.8, 1.4, WHITE, true); }
  const sp = ll(150, 58); circ(sp[0], sp[1], 8, WHITE); circ(sp[0], sp[1], 6.8, NAVY); text("S", sp[0] - 3.2, sp[1] - 4.8, 1.4, WHITE, true);
  text("S = SPACE: TIANWEN-2 AT ASTEROID KAMO'OALEWA (SAMPLED 5 DEC)", 470, 416, 1.45, NAVY, true);
})();
// panels: 12 illustrated stories (2..13)
const panels = [
  ["mine", "2 - PAKISTAN", "MINE ATTACK: 30 HOSTAGES", "SEPARATISTS HIT REKO DIQ COPPER-GOLD CAMP. 5-8 DEAD, 14 HURT. RESCUE UNDER WAY."],
  ["jet", "3 - STRAIT OF HORMUZ", "F-16 DOWN, PILOT SAFE", "JET CRASHED NEAR HORMUZ; PILOT RESCUED. CAUSE DISPUTED. 3 TANKERS HIT OFF FUJAIRAH."],
  ["kyiv", "4 - UKRAINE", "KYIV STRUCK, EU WARNS", "RUSSIAN MISSILES AND DRONES HIT KYIV, KANIV DAM. EU: CIVILIAN ATTACKS MAY BE WAR CRIMES."],
  ["gavel", "5 - USA - TEXAS", "FORT HOOD SHOOTER EXECUTED", "HASAN DIED BY FIRING SQUAD FOR KILLING 13 IN 2009. FIRST US MILITARY ONE SINCE 1945."],
  ["chip", "6 - USA - CONGRESS", "NVIDIA CHIEF: I DON'T RECALL", "HUANG SAID IT 138 TIMES IN A 12H HEARING. NASDAQ -2.37%, S+P -1.47% ON AI FEARS."],
  ["space", "7 - SPACE - ASTEROID", "CHINA SAMPLES TINY ASTEROID", "TIANWEN-2 SAMPLED KAMO'OALEWA (2016 HO3), SMALLEST BODY EVER SAMPLED. BACK 2027."],
  ["health", "8 - ZAMBIA - HEALTH", "$40 HIV SHOT REACHES ZAMBIA", "GENERIC LENACAPAVIR: TWICE-YEARLY, NEAR-100% EFFECTIVE, $40 A YEAR VS $28,218 US."],
  ["boat", "9 - TUNISIA", "MIGRANT BOAT SINKING: 23 DEAD", "AT LEAST 23 MIGRANTS, 4 OF THEM CHILDREN, DIED OFF TUNISIA. 15 PEOPLE RESCUED."],
  ["vote", "10 - THE GAMBIA", "BARROW WINS WITH MARBLES", "VOTERS DROPPED MARBLES INTO DRUMS, AS DONE SINCE 1965. BARROW 53%, DARBOE 28-29%."],
  ["blast", "11 - RUSSIA - SAROV", "BLAST AT NUCLEAR CENTRE: 5", "EXPLOSION AT SAROV NUCLEAR RESEARCH CENTRE KILLED 5. OFFICIALS: NO RADIATION RISK."],
  ["sport", "12 - ENGLAND - FOOTBALL", "CHELSEA 3-0 LIVERPOOL", "CAICEDO, EMEGHA, ESTEVAO SCORED AT THE BRIDGE. MAN UTD BEAT COVENTRY 3-1."],
  ["gaza", "13 - GAZA - AID", "FLOODS SOAK GAZA CAMPS", "RAINS SINCE 2 DEC FLOODED TENTS. ABOUT 40,000 SHELTERS HIT SINCE NOV (UN VIA AP)."]
];
panels.forEach(function (p, i) {
  const col = i % 4, row = (i / 4) | 0;
  const x = 8 + col * 254, y = 436 + row * 130, w = 246, h = 124;
  rect(x, y, w, h, WHITE); rect(x, y, w, 3, NAVY);
  scene(p[0], x + 5, y + 6, 92, 74);
  text("PANEL " + (i + 2), x + 5, y + 84, 1.25, GREY, true);
  const kl = wrap(p[1], 1.3, 138); kl.forEach(function (l, k) { text(l, x + 102, y + 7 + k * 10.5, 1.3, RED, true); });
  const hl = wrap(p[2], 1.58, 138); hl.slice(0, 3).forEach(function (l, k) { text(l, x + 102, y + 7 + kl.length * 10.5 + 3 + k * 13, 1.58, NAVY, true); });
  const bl = wrap(p[3], 1.28, 236); bl.slice(0, 3).forEach(function (l, k) { text(l, x + 5, y + 96 + k * 10.2, 1.28, INK); });
});
// briefs: 19 more (14..32)
rect(8, 828, 1008, 124, [238, 230, 214]); rect(8, 828, 1008, 20, NAVY);
text("ALSO ON SATURDAY 5 DEC - 19 MORE VERIFIED BRIEFS (STORIES 14-32)", 16, 833, 1.7, WHITE, true);
const briefs = [
  "14 WALTZ NAMED PRESS SECRETARY FROM 1 JAN",
  "15 BOLTON GETS 6 MONTHS OVER CLASSIFIED NOTES",
  "16 US PAYROLLS -6,000 IN NOV; JOBLESS 4.0%",
  "17 BITCOIN $45,194, -12.2% IN 24H, NEAR 3-YR LOW",
  "18 LAGARDE CHOSEN TO CHAIR WORLD ECONOMIC FORUM",
  "19 LEAFLET PLANE OVER HAVANA DEMANDS ELECTIONS",
  "20 PARIS + LONDON: MACRON CALL TEXT IS FAKE",
  "21 JAPAN JETS SCRAMBLE ON RUSSIAN HELI, SENKAKU",
  "22 CHINA WATER-CANNONS PHILIPPINE RESEARCH SHIP",
  "23 MI6 CHIEF WARNS OF CATASTROPHIC AI RISKS",
  "24 AFD SEEKS FIRST STATE PREMIER, SAXONY-ANHALT",
  "25 BELGIUM: DE WEVER CALLS COALITION TALKS MON",
  "26 HEZBOLLAH PROTESTS FILL BEIRUT STREETS",
  "27 PAKISTAN OFFERS TO HOST US-IRAN PEACE TALKS",
  "28 TRUMP PARDONS BILLIE HOLIDAY, 79 YRS ON",
  "29 ICE AGENT SHOOTS MAN IN SAN ANTONIO, CRITICAL",
  "30 MANGIONE LAWYERS ASK 25-YEAR SENTENCE CAP",
  "31 ENGLAND WOMEN REACH WORLD CUP, 7-0 AGG",
  "32 INDIA CENTRAL BANK RAISES REPO RATE TO 6%"
];
briefs.forEach(function (b, i) { const col = i < 10 ? 0 : 1, row = i < 10 ? i : i - 10; text(b, 16 + col * 504, 854 + row * 9.8, 1.3, INK); });
// footer: date check + sources
rect(8, 956, 618, 64, WHITE); rect(8, 956, 618, 16, RED);
text("DATE CHECK - NOT 5 DEC, SO LEFT OUT:", 14, 960, 1.5, WHITE, true);
const dc = ["SPAIN ELECTION (PP + VOX WIN) - 29 NOV 2026", "DUTERTE NOT-GUILTY PLEA AT ICC - 30 NOV 2026", "GAZA STABILISATION FORCE PLAN - 3 DEC 2026", "KUNAR SCHOOL BLAST, AFGHANISTAN - 28 NOV 2026"];
dc.forEach(function (l, i) { text(l, 14, 976 + i * 10.5, 1.35, INK); });
rect(634, 956, 382, 64, NAVY);
text("SOURCES (ALL 5 DEC 2026)", 642, 960, 1.5, GOLD, true);
const src = ["HORIZON DAILY BRIEFING - ECLI DAILY BRIEFING", "OPEN CHRONICLE EVENING ED. - NEWS OBSERVATORY", "BBC / REUTERS / AP AS CITED IN THOSE BRIEFS", "FIGURES AS REPORTED THAT DAY; DISPUTES NOTED"];
src.forEach(function (l, i) { text(l, 642, 976 + i * 10.5, 1.28, WHITE); });
// downsample 2x2 and encode PNG
const out = Buffer.alloc(W * H * 3);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let r = 0, g = 0, b = 0; for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) { const idx = ((y * SS + dy) * IW + x * SS + dx) * 3; r += px[idx]; g += px[idx + 1]; b += px[idx + 2]; } const o = (y * W + x) * 3, n = SS * SS; out[o] = Math.max(0, Math.min(255, Math.round(r / n))); out[o + 1] = Math.max(0, Math.min(255, Math.round(g / n))); out[o + 2] = Math.max(0, Math.min(255, Math.round(b / n))); }
// final-resolution print grain + vignette (deterministic; gives the poster a printed, rich texture)
const rand2 = rng(777001);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 3; const nse = (rand2() - 0.5) * 0.7 + (rand2() - 0.5) * 0.25; const dx = (x - W / 2) / W, dy = (y - H / 2) / H; const vig = 1 - (dx * dx + dy * dy) * 0.10; out[o] = Math.max(0, Math.min(255, Math.round(out[o] * vig + nse))); out[o + 1] = Math.max(0, Math.min(255, Math.round(out[o + 1] * vig + nse * 0.9))); out[o + 2] = Math.max(0, Math.min(255, Math.round(out[o + 2] * vig + nse))); }
const stride = W * 3;
const raw = Buffer.alloc((stride + 1) * H);
(function filterEncode() {
  function paeth(a, b, c) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : (pb <= pc ? b : c); }
  for (let y = 0; y < H; y++) {
    const rowOff = y * stride, outOff = y * (stride + 1);
    let bestType = 0, bestScore = Infinity, best = null;
    for (let ft = 1; ft <= 4; ft += (ft === 2 ? 2 : 1)) {
      const cand = Buffer.alloc(stride); let score = 0;
      for (let i = 0; i < stride; i++) { const cur = out[rowOff + i], left = i >= 3 ? out[rowOff + i - 3] : 0, up = y > 0 ? out[rowOff - stride + i] : 0, ul = y > 0 && i >= 3 ? out[rowOff - stride + i - 3] : 0; let pred = 0; if (ft === 1) pred = left; else if (ft === 2) pred = up; else if (ft === 3) pred = (left + up) >> 1; else if (ft === 4) pred = paeth(left, up, ul); const v = (cur - pred) & 0xFF; cand[i] = v; score += v < 128 ? v : 256 - v; }
      if (score < bestScore) { bestScore = score; bestType = ft; best = cand; }
    }
    raw[outOff] = bestType; best.copy(raw, outOff + 1);
  }
})();
const crcTable = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); crcTable[n] = c >>> 0; }
function crc32(buf) { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0); const td = Buffer.concat([Buffer.from(type, "ascii"), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td), 0); return Buffer.concat([len, td, crc]); }
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "entry.png"), png);
console.log("wrote entry.png", png.length, "bytes");
