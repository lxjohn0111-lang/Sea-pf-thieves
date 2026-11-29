// Procedural (canvas) textures: wood, planks, sail cloth, terrain, water normals, foam...
import * as THREE from '../../lib/three.module.min.js';

// ---------- periodic noise ----------
function makeRng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
function hash2(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h & 0xffff) / 0xffff; }
function pnoise(x, y, p, s) { // periodic value noise with period p
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % p) + p) % p, y0 = ((yi % p) + p) % p, x1 = (x0 + 1) % p, y1 = (y0 + 1) % p;
  const a = hash2(x0, y0, s), b = hash2(x1, y0, s), c = hash2(x0, y1, s), d = hash2(x1, y1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function pfbm(x, y, p, oct = 4, s = 1, gain = 0.5) {
  let sum = 0, amp = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { sum += amp * pnoise(x * f, y * f, p * f, s + i * 31); n += amp; amp *= gain; f *= 2; }
  return sum / n;
}
function worley(x, y, p, s) { // periodic cellular
  const xi = Math.floor(x), yi = Math.floor(y);
  let d1 = 9, d2 = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j;
    const wx = ((cx % p) + p) % p, wy = ((cy % p) + p) % p;
    const fx = cx + hash2(wx, wy, s), fy = cy + hash2(wx, wy, s + 7);
    const d = Math.hypot(fx - x, fy - y);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return [d1, d2];
}

function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function toTex(c, { repeat = true, srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}
// height array -> normal map canvas
function normalFromHeight(H, w, h, strength = 2) {
  const c = canvas(w, h), ctx = c.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const l = H[y * w + ((x - 1 + w) % w)], r = H[y * w + ((x + 1) % w)], u = H[((y - 1 + h) % h) * w + x], dn = H[((y + 1) % h) * w + x];
    let nx = (l - r) * strength, ny = (u - dn) * strength, nz = 1;
    const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
    const i = (y * w + x) * 4;
    d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
function fillPixels(w, h, fn) {
  const c = canvas(w, h), ctx = c.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
  const H = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const r = fn(x, y);
    const i = (y * w + x) * 4;
    d[i] = r[0]; d[i + 1] = r[1]; d[i + 2] = r[2]; d[i + 3] = r[3] ?? 255;
    H[y * w + x] = r[4] ?? 0;
  }
  ctx.putImageData(img, 0, 0);
  return { c, H };
}
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (v) => Math.max(0, Math.min(1, v));

const cache = {};
export const TEX = cache;

// ---------- deck planks (u across planks) ----------
function deckPlanks(size = 512, base = [138, 98, 62], seed = 3) {
  const planks = 6;
  return fillPixels(size, size, (x, y) => {
    const pw = size / planks;
    const pi = Math.floor(x / pw);
    const px = (x % pw) / pw;
    const segLen = size * (0.5 + hash2(pi, 0, seed) * 0.5);
    const off = hash2(pi, 1, seed) * size;
    const yy = (y + off) % size;
    const seg = Math.floor(yy / segLen);
    const py = (yy % segLen) / segLen;
    const tone = 0.82 + hash2(pi, seg + 3, seed) * 0.3;
    const grain = pfbm(x / size * 8, y / size * 1.2, 8, 3, seed + pi) * 0.6 + Math.sin((x / size * 60 + pfbm(x / size * 4, y / size * 4, 4, 3, seed) * 14)) * 0.08;
    let c = base.map((v) => v * tone * (0.78 + grain * 0.4));
    let h = 0.6 + grain * 0.2;
    const edge = Math.min(px, 1 - px) * pw;
    if (edge < 1.6) { c = c.map((v) => v * 0.35); h = 0.0; }
    const end = Math.min(py, 1 - py) * segLen;
    if (end < 1.4) { c = c.map((v) => v * 0.45); h = 0.1; }
    // nails
    const nx = px * pw, ny = py * segLen;
    if ((Math.hypot(nx - pw * 0.25, ny - 6) < 2.0 || Math.hypot(nx - pw * 0.75, ny - 6) < 2.0)) { c = [60, 52, 44]; h = 0.9; }
    const dirt = pfbm(x / size * 5, y / size * 5, 5, 4, seed + 9);
    c = mixc(c, [70, 55, 40], clamp01(dirt - 0.45) * 0.8);
    return [c[0], c[1], c[2], 255, h];
  });
}
// ---------- hull strakes (horizontal planks along u) ----------
function hullPlanks(size = 512, seed = 5) {
  const rows = 8;
  return fillPixels(size, size, (x, y) => {
    const rh = size / rows;
    const ri = Math.floor(y / rh);
    const py = (y % rh) / rh;
    const segLen = size * (0.6 + hash2(ri, 2, seed) * 0.4);
    const off = hash2(ri, 3, seed) * size;
    const xx = (x + off) % size;
    const seg = Math.floor(xx / segLen);
    const px = (xx % segLen) / segLen;
    const tone = 0.8 + hash2(ri, seg, seed) * 0.28;
    const grain = pfbm(x / size * 1.5, y / size * 10, 10, 3, seed + ri);
    let c = [118 * tone, 82 * tone, 52 * tone].map((v) => v * (0.8 + grain * 0.35));
    let h = 0.5 + grain * 0.2;
    const e = Math.min(py, 1 - py) * rh;
    if (e < 2.2) { c = [34, 26, 20]; h = 0; }
    if (Math.min(px, 1 - px) * segLen < 1.5) { c = c.map((v) => v * 0.5); h = 0.1; }
    const salt = pfbm(x / size * 6, y / size * 6, 6, 4, seed + 4);
    c = mixc(c, [150, 145, 130], clamp01(salt - 0.62) * 1.2);
    return [c[0], c[1], c[2], 255, h];
  });
}
function woodGrain(size = 256, base = [120, 84, 52], seed = 7) {
  return fillPixels(size, size, (x, y) => {
    const g = pfbm(x / size * 2, y / size * 14, 14, 4, seed);
    const ring = Math.sin(g * 30) * 0.5 + 0.5;
    const t = 0.75 + ring * 0.2 + pfbm(x / size * 6, y / size * 6, 6, 3, seed + 3) * 0.15;
    const c = base.map((v) => v * t);
    return [c[0], c[1], c[2], 255, ring];
  });
}
function sailCloth(size = 512, base = [228, 214, 182], seed = 11) {
  return fillPixels(size, size, (x, y) => {
    const weave = ((x % 2) ^ (y % 2)) * 0.03;
    const n = pfbm(x / size * 6, y / size * 6, 6, 4, seed);
    let c = base.map((v) => v * (0.88 + n * 0.16 + weave));
    // panel seams (vertical)
    const seam = (x % (size / 6)) < 2 ? 0.8 : 1;
    c = c.map((v) => v * seam);
    // patches
    const pw = worley(x / size * 5, y / size * 5, 5, seed);
    if (pw[0] < 0.22 && hash2(Math.floor(x / size * 5), Math.floor(y / size * 5), seed) > 0.75) c = c.map((v, i) => v * (i === 0 ? 0.82 : 0.78));
    const dirt = clamp01((1 - y / size) * 0.15 + pfbm(x / size * 3, y / size * 3, 3, 3, seed + 2) * 0.4 - 0.25);
    c = mixc(c, [120, 100, 70], dirt);
    return [c[0], c[1], c[2], 255];
  });
}
function terrainTex(kind, size = 512) {
  const seed = { sand: 21, grass: 23, rock: 25, dirt: 27, ash: 29, stone: 31 }[kind];
  return fillPixels(size, size, (x, y) => {
    const u = x / size, v = y / size;
    let c, h;
    if (kind === 'sand') {
      const n = pfbm(u * 32, v * 32, 32, 3, seed), m = pfbm(u * 6, v * 6, 6, 3, seed + 1);
      const ripple = Math.sin((u * 40 + pfbm(u * 4, v * 4, 4, 2, seed) * 5) * Math.PI * 2) * 0.5 + 0.5;
      c = [222, 196, 150].map((k) => k * (0.86 + n * 0.16 + m * 0.08 - ripple * 0.04));
      if (hash2(x, y, seed) > 0.985) c = [250, 240, 220];
      h = n * 0.5 + ripple * 0.3;
    } else if (kind === 'grass') {
      const n = pfbm(u * 24, v * 24, 24, 4, seed), m = pfbm(u * 5, v * 5, 5, 3, seed + 1);
      const blade = hash2(x, y >> 1, seed);
      c = mixc([84, 122, 50], [136, 150, 70], m).map((k) => k * (0.78 + n * 0.3 + blade * 0.14));
      h = n * 0.6 + blade * 0.4;
    } else if (kind === 'rock' || kind === 'stone') {
      const w = worley(u * 8, v * 8, 8, seed);
      const n = pfbm(u * 16, v * 16, 16, 5, seed);
      const crack = clamp01((w[1] - w[0]) * 6);
      const base = kind === 'rock' ? [150, 142, 130] : [160, 152, 138];
      c = base.map((k) => k * (0.68 + n * 0.4) * (0.62 + crack * 0.38));
      c = mixc(c, [92, 110, 70], clamp01(pfbm(u * 4, v * 4, 4, 3, seed + 2) - 0.6) * 1.4);
      h = n * 0.6 + crack * 0.4;
    } else if (kind === 'dirt') {
      const n = pfbm(u * 20, v * 20, 20, 4, seed);
      c = [118, 88, 58].map((k) => k * (0.75 + n * 0.4));
      if (hash2(x, y, seed) > 0.97) c = [150, 140, 120];
      h = n;
    } else if (kind === 'ash') {
      const n = pfbm(u * 20, v * 20, 20, 4, seed);
      const w = worley(u * 10, v * 10, 10, seed);
      c = [62, 56, 54].map((k) => k * (0.7 + n * 0.5));
      if (w[0] < 0.08) c = mixc(c, [255, 120, 40], 0.5);
      h = n;
    }
    return [c[0], c[1], c[2], 255, h];
  });
}
// stone bricks (forts, buildings)
function bricks(size = 512, seed = 41) {
  return fillPixels(size, size, (x, y) => {
    const rows = 8, rh = size / rows;
    const r = Math.floor(y / rh);
    const bw = size / 4;
    const xo = (x + (r % 2) * bw * 0.5) % size;
    const bi = Math.floor(xo / bw);
    const px = (xo % bw) / bw, py = (y % rh) / rh;
    const e = Math.min(px * bw, (1 - px) * bw, py * rh, (1 - py) * rh);
    const n = pfbm(x / size * 12, y / size * 12, 12, 4, seed);
    const tone = 0.75 + hash2(bi, r, seed) * 0.3;
    let c = [148, 138, 120].map((k) => k * tone * (0.75 + n * 0.35));
    let h = 0.7 + n * 0.3;
    if (e < 3) { c = [70, 66, 58]; h = 0; } else h *= clamp01(e / 6);
    c = mixc(c, [84, 104, 64], clamp01(pfbm(x / size * 4, y / size * 4, 4, 3, seed + 3) - 0.62) * 1.5);
    return [c[0], c[1], c[2], 255, h];
  });
}
function thatch(size = 256, seed = 51) {
  return fillPixels(size, size, (x, y) => {
    const strand = pfbm(x / size * 40, y / size * 3, 40, 3, seed);
    const row = (y % (size / 6)) / (size / 6);
    const c = [168, 138, 80].map((k) => k * (0.6 + strand * 0.5) * (0.7 + row * 0.35));
    return [c[0], c[1], c[2], 255, strand * row];
  });
}
function metal(size = 256, seed = 61) {
  return fillPixels(size, size, (x, y) => {
    const n = pfbm(x / size * 10, y / size * 10, 10, 4, seed);
    const rust = clamp01(pfbm(x / size * 5, y / size * 5, 5, 4, seed + 1) - 0.5) * 1.6;
    const c = mixc([52, 52, 54].map((k) => k * (0.8 + n * 0.4)), [110, 60, 30], rust);
    return [c[0], c[1], c[2], 255, n];
  });
}
// ocean detail normal map (tileable)
function waterNormal(size = 512, seed = 71, scale = 8) {
  const H = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    let h = 0;
    h += pfbm(u * scale, v * scale, scale, 5, seed, 0.55);
    const w = worley(u * scale * 0.75, v * scale * 0.75, scale * 0.75, seed + 5);
    h += (w[0]) * 0.35;
    H[y * size + x] = h;
  }
  return normalFromHeight(H, size, size, size / 90);
}
function foam(size = 512, seed = 81) {
  return fillPixels(size, size, (x, y) => {
    const u = x / size, v = y / size;
    const w = worley(u * 10, v * 10, 10, seed);
    const w2 = worley(u * 23, v * 23, 23, seed + 3);
    const n = pfbm(u * 8, v * 8, 8, 4, seed + 1);
    let f = clamp01((w[1] - w[0]) * 3.2) * 0.6 + clamp01((w2[1] - w2[0]) * 3) * 0.4;
    f = clamp01(1 - f * 1.5 + n * 0.6 - 0.2);
    const g = Math.round(f * 255);
    return [g, g, g, 255];
  });
}
// tileable cloud / generic noise (R channel)
function noiseTex(size = 256, seed = 91, sc = 4) {
  return fillPixels(size, size, (x, y) => {
    const n = pfbm(x / size * sc, y / size * sc, sc, 6, seed);
    const n2 = pfbm(x / size * sc * 2, y / size * sc * 2, sc * 2, 4, seed + 1);
    const w = worley(x / size * sc, y / size * sc, sc, seed + 2);
    return [n * 255, n2 * 255, (1 - w[0]) * 255, 255];
  });
}
function rope(size = 128) {
  return fillPixels(size, size, (x, y) => {
    const s = Math.sin((x / size + y / size * 3) * Math.PI * 8) * 0.5 + 0.5;
    const c = [150, 120, 80].map((k) => k * (0.6 + s * 0.45));
    return [c[0], c[1], c[2], 255, s];
  });
}
// palm frond leaf (alpha)
function leafTex(size = 256, col = [70, 120, 40]) {
  const c = canvas(size, size), ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  // central rib along y, leaflets
  for (let i = 0; i < 26; i++) {
    const t = i / 26;
    const y = t * size;
    const len = Math.sin(t * Math.PI) * size * 0.48 + 6;
    for (const s of [-1, 1]) {
      const g = ctx.createLinearGradient(size / 2, y, size / 2 + s * len, y + 20);
      const k = 0.8 + Math.random() * 0.3;
      g.addColorStop(0, `rgb(${col[0] * k * 0.8},${col[1] * k * 0.85},${col[2] * k})`);
      g.addColorStop(1, `rgb(${col[0] * k * 1.25},${col[1] * k * 1.2},${col[2] * k * 0.9})`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(size / 2, y);
      ctx.quadraticCurveTo(size / 2 + s * len * 0.5, y - 2, size / 2 + s * len, y + 18 + t * 10);
      ctx.quadraticCurveTo(size / 2 + s * len * 0.5, y + 16, size / 2, y + 12);
      ctx.fill();
    }
  }
  ctx.strokeStyle = 'rgb(90,110,40)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(size / 2, 0); ctx.lineTo(size / 2, size); ctx.stroke();
  return c;
}
function bushTex(size = 256, col = [60, 105, 38]) {
  const c = canvas(size, size), ctx = c.getContext('2d');
  const rng = makeRng(13);
  for (let i = 0; i < 160; i++) {
    const x = rng() * size, y = rng() * size, r = 8 + rng() * 16, a = rng() * Math.PI;
    const k = 0.7 + rng() * 0.5;
    ctx.fillStyle = `rgb(${col[0] * k},${col[1] * k},${col[2] * k})`;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // radial alpha mask
  const id = ctx.getImageData(0, 0, size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.hypot(x - size / 2, y - size / 2) / (size / 2);
    const i = (y * size + x) * 4;
    if (d > 0.95 - pnoise(x / 20, y / 20, 999, 3) * 0.3) id.data[i + 3] = 0;
  }
  ctx.putImageData(id, 0, 0);
  return c;
}
function grassBlade(size = 128) {
  const c = canvas(size, size), ctx = c.getContext('2d');
  const rng = makeRng(77);
  for (let i = 0; i < 40; i++) {
    const x = rng() * size, h = size * (0.5 + rng() * 0.5), w = 2 + rng() * 3, lean = (rng() - 0.5) * 30;
    const k = 0.7 + rng() * 0.5;
    const g = ctx.createLinearGradient(0, size, 0, size - h);
    g.addColorStop(0, `rgb(${40 * k},${70 * k},${25 * k})`); g.addColorStop(1, `rgb(${140 * k},${170 * k},${70 * k})`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x - w, size); ctx.quadraticCurveTo(x + lean * 0.3, size - h * 0.5, x + lean, size - h); ctx.lineTo(x + w, size); ctx.fill();
  }
  return c;
}
// skull & bones flag
function flagTex(size = 256, bg = '#111', fg = '#eee', emblem = 'skull') {
  const c = canvas(size * 1.5, size), ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = fg; ctx.strokeStyle = fg;
  const cx = c.width / 2, cy = size / 2;
  if (emblem === 'skull') {
    ctx.lineWidth = size * 0.07; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - size * 0.32, cy + size * 0.3); ctx.lineTo(cx + size * 0.32, cy - size * 0.18); ctx.moveTo(cx + size * 0.32, cy + size * 0.3); ctx.lineTo(cx - size * 0.32, cy - size * 0.18); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx, cy - size * 0.06, size * 0.2, size * 0.19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - size * 0.11, cy + size * 0.05, size * 0.22, size * 0.12);
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(cx - size * 0.075, cy - size * 0.06, size * 0.05, 0, 7); ctx.arc(cx + size * 0.075, cy - size * 0.06, size * 0.05, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx, cy + size * 0.0); ctx.lineTo(cx - size * 0.025, cy + size * 0.05); ctx.lineTo(cx + size * 0.025, cy + size * 0.05); ctx.fill();
    for (let i = -2; i <= 2; i++) ctx.fillRect(cx + i * size * 0.04 - 1, cy + size * 0.1, 2, size * 0.07);
  } else if (emblem === 'anchor') {
    ctx.lineWidth = size * 0.05;
    ctx.beginPath(); ctx.moveTo(cx, cy - size * 0.28); ctx.lineTo(cx, cy + size * 0.3); ctx.moveTo(cx - size * 0.15, cy - size * 0.15); ctx.lineTo(cx + size * 0.15, cy - size * 0.15); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy + size * 0.05, size * 0.25, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy - size * 0.33, size * 0.06, 0, 7); ctx.stroke();
  }
  // wear
  const id = ctx.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < id.data.length; i += 4) { const n = 0.85 + Math.random() * 0.15; id.data[i] *= n; id.data[i + 1] *= n; id.data[i + 2] *= n; }
  ctx.putImageData(id, 0, 0);
  return c;
}

export function initTextures(progress = () => {}) {
  const steps = [
    ['deck', () => { const r = deckPlanks(); cache.deck = toTex(r.c); cache.deckN = toTex(normalFromHeight(r.H, 512, 512, 3), { srgb: false }); }],
    ['hull', () => { const r = hullPlanks(); cache.hull = toTex(r.c); cache.hullN = toTex(normalFromHeight(r.H, 512, 512, 3), { srgb: false }); }],
    ['wood', () => { const r = woodGrain(); cache.wood = toTex(r.c); cache.woodN = toTex(normalFromHeight(r.H, 256, 256, 1.5), { srgb: false }); const d = woodGrain(256, [70, 46, 28], 9); cache.darkWood = toTex(d.c); }],
    ['sail', () => { cache.sail = toTex(sailCloth().c); cache.sailBlack = toTex(sailCloth(512, [52, 46, 44], 13).c); cache.sailRed = toTex(sailCloth(512, [150, 40, 34], 17).c); }],
    ['terrain', () => {
      for (const k of ['sand', 'grass', 'rock', 'dirt', 'ash']) { const r = terrainTex(k); cache[k] = toTex(r.c); cache[k + 'N'] = toTex(normalFromHeight(r.H, 512, 512, 2.5), { srgb: false }); }
    }],
    ['stone', () => { const r = bricks(); cache.bricks = toTex(r.c); cache.bricksN = toTex(normalFromHeight(r.H, 512, 512, 4), { srgb: false }); const t = thatch(); cache.thatch = toTex(t.c); const m = metal(); cache.metal = toTex(m.c); const ro = rope(); cache.rope = toTex(ro.c); }],
    ['water', () => { cache.waterN1 = toTex(waterNormal(512, 71, 6), { srgb: false }); cache.waterN2 = toTex(waterNormal(512, 73, 10), { srgb: false }); cache.foam = toTex(foam().c, { srgb: false }); cache.noise = toTex(noiseTex().c, { srgb: false }); }],
    ['foliage', () => { cache.leaf = toTex(leafTex(), { repeat: false }); cache.leafDry = toTex(leafTex(256, [120, 130, 50]), { repeat: false }); cache.bush = toTex(bushTex(), { repeat: false }); cache.bushDark = toTex(bushTex(256, [38, 80, 34]), { repeat: false }); cache.grassBlade = toTex(grassBlade(), { repeat: false }); }],
    ['flags', () => { cache.flag = toTex(flagTex(), { repeat: false }); cache.flagRed = toTex(flagTex(256, '#7a1410', '#f2e6c8'), { repeat: false }); cache.flagTrade = toTex(flagTex(256, '#1d3f6b', '#e8d8a0', 'anchor'), { repeat: false }); }],
  ];
  return (async () => {
    for (let i = 0; i < steps.length; i++) { steps[i][1](); progress((i + 1) / steps.length, steps[i][0]); await new Promise((r) => setTimeout(r, 0)); }
    return cache;
  })();
}

export { makeRng, hash2 };
