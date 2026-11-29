// Parametric ship builder (sloop / brigantine / galleon).
// Local frame: +Z = bow, +X = port, waterline at y = 0.
import * as THREE from '../../lib/three.module.min.js';
import { mergeGeometries } from '../../lib/addons/utils/BufferGeometryUtils.js';
import { TEX } from '../gfx/textures.js';
import { M } from '../world/props.js';

export const CLASSES = {
  sloop: { name: 'Sloop', L: 15, B: 4.8, D: 1.7, fb: 1.25, masts: [0.56], mastH: 15, cannons: 2, uQ: 0.25, qH: 2.0, uHatch: 0.66, speed: 11.5, turn: 0.34, hp: 1, crewMax: 2, sailScale: 1 },
  brig: { name: 'Brigantine', L: 21, B: 6, D: 2.1, fb: 1.45, masts: [0.38, 0.66], mastH: 19, cannons: 3, uQ: 0.22, qH: 2.05, uHatch: 0.52, speed: 12.5, turn: 0.27, hp: 1.6, crewMax: 3, sailScale: 1.15 },
  galleon: { name: 'Galleon', L: 29, B: 7.6, D: 2.6, fb: 1.8, masts: [0.28, 0.52, 0.76], mastH: 24, cannons: 4, uQ: 0.2, qH: 2.15, uHatch: 0.42, speed: 12, turn: 0.2, hp: 2.6, crewMax: 4, sailScale: 1.3 },
};

export class ShipShape {
  constructor(cls) {
    Object.assign(this, cls);
    this.zQ = (this.uQ - 0.5) * this.L;
  }
  z(u) { return (u - 0.5) * this.L; }
  u(z) { return z / this.L + 0.5; }
  halfBeam(u) {
    u = Math.max(0, Math.min(1, u));
    const B2 = this.B / 2;
    if (u < 0.45) return B2 * (0.74 + 0.26 * Math.sin((u / 0.45) * Math.PI / 2));
    return B2 * Math.pow(Math.max(0, Math.cos(((u - 0.45) / 0.55) * Math.PI / 2)), 0.72);
  }
  deckY(u) { return this.fb + 0.32 * Math.pow(2 * u - 1, 2) + (u > 0.85 ? (u - 0.85) * 2.2 : 0); }
  keelY(u) { return -this.D * (1 - 0.55 * Math.pow(Math.abs(2 * u - 1), 2.5)) + (u > 0.9 ? (u - 0.9) * this.D * 6 : 0); }
  gunY(u) { return u < this.uQ ? this.deckY(this.uQ) + this.qH + 0.95 : this.deckY(u) + 0.95; }
  qDeckY() { return this.deckY(this.uQ) + this.qH; }
  holdY() { return -this.D * 0.62; }
  // section half-width at height y
  halfWidthAt(u, y) {
    const hb = this.halfBeam(u), k = this.keelY(u), d = this.deckY(u);
    if (y <= k) return 0;
    if (y >= d) return hb * (1 - 0.05 * Math.min(1, (y - d) / 2.5));
    const t = (y - k) / (d - k);
    return hb * Math.pow(Math.sin(t * Math.PI / 2), 0.55);
  }
  innerHalf(u, y) { return Math.max(0, this.halfWidthAt(u, y) - 0.14); }
}

// ---------------------------------------------------------------------------
const HULL_COLORS = {
  default: { bottom: '#3a2418', wale: '#1f1610', band: '#2c4a72', trim: '#d6b04a' },
  red: { bottom: '#3a2418', wale: '#1a1410', band: '#7a1e1a', trim: '#e0c060' },
  green: { bottom: '#2e2418', wale: '#1a1410', band: '#2c5a3a', trim: '#d6b04a' },
  black: { bottom: '#1a1614', wale: '#0e0c0a', band: '#1e1e22', trim: '#8a8a7a' },
  ghost: { bottom: '#1a2422', wale: '#0e1412', band: '#1f3a34', trim: '#5affc0' },
  royal: { bottom: '#3a2418', wale: '#1a1410', band: '#3a2a5e', trim: '#f0d070' },
  white: { bottom: '#3a2418', wale: '#1a1410', band: '#d8d0bc', trim: '#c09040' },
};
const linC = (h) => new THREE.Color(h);

function sectionHeights(S, u) {
  const k = S.keelY(u), d = S.deckY(u), g = S.gunY(u);
  const ys = [];
  for (let i = 0; i <= 6; i++) ys.push([k + (0.12 - k) * Math.pow(i / 6, 0.8), 'bottom']);
  ys.push([0.12, 'w1'], [0.22, 'w1']);
  const wale = d - 0.35;
  for (let i = 1; i <= 3; i++) ys.push([0.22 + (wale - 0.22) * (i / 3), 'hull']);
  ys.push([wale, 'wale'], [wale + 0.16, 'wale'], [wale + 0.16, 'hull']);
  ys.push([d, 'hull']);
  const bandA = Math.max(d + 0.1, g - 0.7);
  ys.push([bandA, 'hull'], [bandA, 'band'], [g - 0.12, 'band'], [g - 0.12, 'trim'], [g - 0.04, 'trim'], [g - 0.04, 'hull'], [g, 'hull']);
  return ys;
}

export function buildShipModel(clsKey, opts = {}) {
  const C = CLASSES[clsKey];
  const S = new ShipShape(C);
  const col = HULL_COLORS[opts.hull || 'default'];
  const colors = { bottom: linC(col.bottom), w1: linC('#d8d0b8'), hull: linC('#ffffff'), wale: linC(col.wale), band: linC(col.band), trim: linC(col.trim) };
  const root = new THREE.Group();
  const parts = { hull: [], deck: [], dark: [], wood: [], iron: [], rope: [], gold: [], glow: [] };
  const NU = 56;
  // ---------- outer hull (both sides) ----------
  {
    const rows = sectionHeights(S, 0.5).length;
    for (const side of [1, -1]) {
      const pos = [], uv = [], colA = [], idx = [];
      for (let i = 0; i <= NU; i++) {
        const u = 0.005 + (i / NU) * 0.985;
        const ys = sectionHeights(S, u);
        let arc = 0, px = 0, py = ys[0][0];
        for (let j = 0; j < ys.length; j++) {
          const [y, c] = ys[j];
          let x = S.halfWidthAt(u, y);
          if (y > S.deckY(u)) x = S.halfWidthAt(u, Math.min(y, S.deckY(u))) * (1 - 0.04 * Math.min(1, (y - S.deckY(u)) / 2));
          arc += Math.hypot(x - px, y - py); px = x; py = y;
          pos.push(x * side, y, S.z(u));
          uv.push(S.z(u) / 3.2, arc / 2.2);
          const cc = colors[c];
          colA.push(cc.r, cc.g, cc.b);
        }
      }
      for (let i = 0; i < NU; i++) for (let j = 0; j < rows - 1; j++) {
        const a = i * rows + j, b = a + rows, c2 = a + 1, d = b + 1;
        if (side > 0) idx.push(a, b, c2, c2, b, d); else idx.push(a, c2, b, c2, d, b);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3));
      g.setIndex(idx); g.computeVertexNormals();
      parts.hull.push(g);
    }
    // inner bulwark + cap rail
    for (const side of [1, -1]) {
      const pos = [], uv = [], colA = [], idx = [];
      const R = 4;
      for (let i = 0; i <= NU; i++) {
        const u = 0.005 + (i / NU) * 0.985;
        const d = u < S.uQ ? S.qDeckY() : S.deckY(u), g = S.gunY(u);
        const xo = S.halfWidthAt(u, S.deckY(u)) * (1 - 0.04 * Math.min(1, (g - S.deckY(u)) / 2));
        const xi = Math.max(0.02, xo - 0.16);
        const pts = [[xi, d - 0.05], [xi, g], [xo * 0.5 + xi * 0.5, g + 0.06], [xo + 0.02, g]];
        pts.forEach(([x, y], j) => {
          pos.push(x * side, y, S.z(u)); uv.push(S.z(u) / 3.2, j < 2 ? y / 2.2 : 0.3);
          const cc = j >= 2 ? colors.wale : colors.hull; colA.push(cc.r, cc.g, cc.b);
        });
      }
      for (let i = 0; i < NU; i++) for (let j = 0; j < R - 1; j++) {
        const a = i * R + j, b = a + R, c2 = a + 1, d = b + 1;
        if (side > 0) idx.push(a, c2, b, c2, d, b); else idx.push(a, b, c2, c2, b, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3));
      g.setIndex(idx); g.computeVertexNormals();
      parts.hull.push(g);
    }
  }
  // ---------- decks ----------
  const hatchZ = S.z(C.uHatch), hatchHalfZ = 1.7, hatchHalfX = 0.75;
  const deckStrip = (u0, u1, yFn, n, cutHatch) => {
    for (let i = 0; i < n; i++) {
      const ua = u0 + (u1 - u0) * (i / n), ub = u0 + (u1 - u0) * ((i + 1) / n);
      const za = S.z(ua), zb = S.z(ub);
      const ya = yFn(ua), yb = yFn(ub);
      const xa = S.innerHalf(ua, S.deckY(ua)) + 0.02, xb = S.innerHalf(ub, S.deckY(ub)) + 0.02;
      const segs = [];
      if (cutHatch && zb > hatchZ - hatchHalfZ && za < hatchZ + hatchHalfZ) segs.push([-xa, -hatchHalfX, -xb, -hatchHalfX], [hatchHalfX, xa, hatchHalfX, xb]);
      else segs.push([-xa, xa, -xb, xb]);
      for (const [a0, a1, b0, b1] of segs) {
        const g = new THREE.BufferGeometry();
        const p = [a0, ya, za, a1, ya, za, b0, yb, zb, b1, yb, zb];
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute([a0 / 1.4, za / 1.4, a1 / 1.4, za / 1.4, b0 / 1.4, zb / 1.4, b1 / 1.4, zb / 1.4], 2));
        g.setIndex([0, 2, 1, 1, 2, 3]);
        g.computeVertexNormals();
        parts.deck.push(g);
      }
    }
  };
  deckStrip(0.006, 0.99, (u) => S.deckY(u), 60, true);
  deckStrip(0.006, S.uQ, () => S.qDeckY(), 10, false);
  // hold floor
  const holdU0 = Math.max(0.12, S.uQ - 0.05), holdU1 = 0.86;
  {
    const y = S.holdY();
    for (let i = 0; i < 24; i++) {
      const ua = holdU0 + (holdU1 - holdU0) * (i / 24), ub = holdU0 + (holdU1 - holdU0) * ((i + 1) / 24);
      const xa = S.halfWidthAt(ua, y) - 0.05, xb = S.halfWidthAt(ub, y) - 0.05;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-xa, y, S.z(ua), xa, y, S.z(ua), -xb, y, S.z(ub), xb, y, S.z(ub)], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([-xa / 1.4, S.z(ua) / 1.4, xa / 1.4, S.z(ua) / 1.4, -xb / 1.4, S.z(ub) / 1.4, xb / 1.4, S.z(ub) / 1.4], 2));
      g.setIndex([0, 2, 1, 1, 2, 3]); g.computeVertexNormals();
      parts.deck.push(g);
    }
  }
  S.holdU0 = holdU0; S.holdU1 = holdU1;
  // bulkheads (hold ends + cabin front)
  const bulkhead = (u, y0, y1, doorW = 0) => {
    const z = S.z(u);
    const n = 8;
    for (let i = 0; i < n; i++) {
      const ya = y0 + (y1 - y0) * (i / n), yb = y0 + (y1 - y0) * ((i + 1) / n);
      const xa = S.innerHalf(u, Math.min(ya, S.deckY(u))) + 0.02, xb = S.innerHalf(u, Math.min(yb, S.deckY(u))) + 0.02;
      const strips = doorW && ya < y0 + 1.95 ? [[-xa, -doorW, -xb, -doorW], [doorW, xa, doorW, xb]] : [[-xa, xa, -xb, xb]];
      for (const [a0, a1, b0, b1] of strips) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([a0, ya, z, a1, ya, z, b0, yb, z, b1, yb, z], 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute([a0 / 1.4, ya / 1.4, a1 / 1.4, ya / 1.4, b0 / 1.4, yb / 1.4, b1 / 1.4, yb / 1.4], 2));
        g.setIndex([0, 1, 2, 1, 3, 2]); g.computeVertexNormals();
        parts.wood.push(g);
      }
    }
  };
  bulkhead(holdU0, S.holdY(), S.deckY(holdU0));
  bulkhead(holdU1, S.holdY(), S.deckY(holdU1));
  bulkhead(S.uQ, S.deckY(S.uQ), S.qDeckY(), 0.55);
  // hatch frame + stairs
  parts.dark.push(box(hatchHalfX * 2 + 0.3, 0.12, 0.15, [0, S.deckY(C.uHatch) + 0.06, hatchZ + hatchHalfZ]), box(hatchHalfX * 2 + 0.3, 0.12, 0.15, [0, S.deckY(C.uHatch) + 0.06, hatchZ - hatchHalfZ]), box(0.15, 0.12, hatchHalfZ * 2, [hatchHalfX + 0.07, S.deckY(C.uHatch) + 0.06, hatchZ]), box(0.15, 0.12, hatchHalfZ * 2, [-hatchHalfX - 0.07, S.deckY(C.uHatch) + 0.06, hatchZ]));
  {
    const y0 = S.holdY(), y1 = S.deckY(C.uHatch);
    const n = Math.round((y1 - y0) / 0.25);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      parts.wood.push(box(1.2, 0.06, 0.3, [0, y0 + (y1 - y0) * t, hatchZ - hatchHalfZ + 0.2 + (hatchHalfZ * 2 - 0.4) * t]));
    }
    for (const sx of [-0.62, 0.62]) parts.dark.push(beam([sx, y0, hatchZ - hatchHalfZ + 0.1], [sx, y1, hatchZ + hatchHalfZ - 0.1], 0.06));
  }
  S.hatch = { z: hatchZ, hz: hatchHalfZ, hx: hatchHalfX };
  // quarterdeck stairs (both sides of cabin door)
  {
    const y0 = S.deckY(S.uQ), y1 = S.qDeckY();
    const n = Math.round((y1 - y0) / 0.24);
    for (const sx of [1, -1]) {
      const x = sx * Math.min(S.innerHalf(S.uQ + 0.04, y0) - 0.55, S.B * 0.3);
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; parts.wood.push(box(0.9, 0.06, 0.3, [x, y0 + (y1 - y0) * t, S.zQ + 2.2 - 2.1 * t])); }
      parts.dark.push(beam([x + 0.48, y0, S.zQ + 2.25], [x + 0.48, y1, S.zQ + 0.1], 0.05), beam([x - 0.48, y0, S.zQ + 2.25], [x - 0.48, y1, S.zQ + 0.1], 0.05));
      parts.dark.push(beam([x + 0.48, y0 + 0.9, S.zQ + 2.25], [x + 0.48, y1 + 0.9, S.zQ + 0.1], 0.03));
      S['stairX' + (sx > 0 ? 'P' : 'S')] = x;
    }
    // quarterdeck front railing with gap for stairs
    for (let i = -10; i <= 10; i++) {
      const x = (i / 10) * S.innerHalf(S.uQ, S.deckY(S.uQ));
      if (Math.abs(Math.abs(x) - Math.abs(S.stairXP)) < 0.6) continue;
      parts.wood.push(cyl(0.035, 0.035, 0.85, 6, [x, y1 + 0.43, S.zQ + 0.05]));
    }
    parts.dark.push(box(S.innerHalf(S.uQ, y0) * 2, 0.08, 0.1, [0, y1 + 0.9, S.zQ + 0.05]));
  }
  // cabin door frame + window light
  parts.dark.push(box(0.12, 2.0, 0.12, [0.6, S.deckY(S.uQ) + 1, S.zQ + 0.02]), box(0.12, 2.0, 0.12, [-0.6, S.deckY(S.uQ) + 1, S.zQ + 0.02]), box(1.3, 0.12, 0.12, [0, S.deckY(S.uQ) + 2.0, S.zQ + 0.02]));
  // transom (stern)
  {
    const u = 0.005, z = S.z(u) - 0.02;
    const n = 12;
    const y0 = S.keelY(u) + 0.3, y1 = S.gunY(u);
    const pos = [], uvs = [], idx = [], cA = [];
    for (let i = 0; i <= n; i++) {
      const y = y0 + (y1 - y0) * (i / n);
      const x = y > S.deckY(u) ? S.halfWidthAt(u, S.deckY(u)) * 0.98 : S.halfWidthAt(u, y);
      pos.push(-x, y, z, x, y, z); uvs.push(-x / 2, y / 2, x / 2, y / 2);
      const cc = y < 0.18 ? colors.bottom : y > y1 - 0.15 ? colors.trim : colors.band;
      cA.push(cc.r, cc.g, cc.b, cc.r, cc.g, cc.b);
      if (i < n) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(cA, 3));
    g.setIndex(idx); g.computeVertexNormals(); parts.hull.push(g);
    // stern windows
    const wy = S.deckY(S.uQ) + 1.1;
    const nW = C.L > 20 ? 5 : 3;
    for (let i = 0; i < nW; i++) {
      const x = (i - (nW - 1) / 2) * (S.halfBeam(0) * 1.6 / nW);
      parts.glow.push(box(0.45, 0.7, 0.05, [x, wy, z - 0.03]));
      parts.gold.push(box(0.55, 0.08, 0.06, [x, wy + 0.4, z - 0.04]), box(0.55, 0.08, 0.06, [x, wy - 0.4, z - 0.04]));
    }
    parts.gold.push(box(S.halfBeam(0) * 2, 0.1, 0.08, [0, y1 - 0.08, z - 0.04]), box(S.halfBeam(0) * 1.8, 0.08, 0.08, [0, wy + 0.65, z - 0.04]));
    // stern lanterns
    for (const sx of [1, -1]) {
      parts.iron.push(cyl(0.03, 0.03, 0.5, 6, [sx * S.halfBeam(0) * 0.85, y1 + 0.25, z + 0.1]));
      parts.glow.push(cyl(0.13, 0.13, 0.3, 8, [sx * S.halfBeam(0) * 0.85, y1 + 0.62, z + 0.1]));
      parts.iron.push(xf(new THREE.ConeGeometry(0.16, 0.18, 8), [sx * S.halfBeam(0) * 0.85, y1 + 0.85, z + 0.1]));
    }
  }
  // stem + bowsprit + figurehead
  const bowZ = S.z(0.995), bowY = S.deckY(0.99);
  parts.dark.push(beam([0, S.keelY(0.98), bowZ - 0.3], [0, bowY + 0.6, bowZ + 0.25], 0.13));
  const bsEnd = [0, bowY + 2.2, bowZ + C.L * 0.32];
  parts.dark.push(beam([0, bowY + 0.3, bowZ - 1.2], bsEnd, 0.14));
  {
    // carved sea-serpent figurehead
    const fh = [];
    let p = new THREE.Vector3(0, bowY - 0.3, bowZ + 0.15);
    const pts = [p.clone()];
    for (let i = 1; i <= 7; i++) { const t = i / 7; pts.push(new THREE.Vector3(Math.sin(t * 5) * 0.08, bowY - 0.3 + t * 0.9 + Math.sin(t * 3.5) * 0.15, bowZ + 0.15 + t * 0.9)); }
    for (let i = 0; i < pts.length - 1; i++) fh.push(beam(pts[i].toArray(), pts[i + 1].toArray(), 0.14 - i * 0.012));
    const head = pts[pts.length - 1];
    fh.push(sph(0.15, [head.x, head.y + 0.05, head.z + 0.08], [0.8, 0.75, 1.3]));
    fh.push(xf(new THREE.ConeGeometry(0.05, 0.25, 5), [head.x + 0.07, head.y + 0.2, head.z - 0.05], [-0.6, 0, 0.3]), xf(new THREE.ConeGeometry(0.05, 0.25, 5), [head.x - 0.07, head.y + 0.2, head.z - 0.05], [-0.6, 0, -0.3]));
    parts.gold.push(...fh);
    parts.glow.push(sph(0.025, [head.x + 0.06, head.y + 0.09, head.z + 0.18]), sph(0.025, [head.x - 0.06, head.y + 0.09, head.z + 0.18]));
  }
  // forestay/jib anchor point
  S.bowsprit = new THREE.Vector3(...bsEnd);
  // ---------- masts, yards, sails ----------
  const mastObjs = [];
  const mastTopY = [];
  C.masts.forEach((mu, mi) => {
    const z = S.z(mu);
    const H = C.mastH * (mi === 1 && C.masts.length === 3 ? 1.08 : mi === 0 && C.masts.length > 1 ? 0.92 : 1);
    const y0 = S.holdY(), yTop = S.deckY(mu) + H;
    mastTopY.push(yTop);
    parts.wood.push(cyl(0.16 * C.sailScale, 0.26 * C.sailScale, yTop - y0, 12, [0, (yTop + y0) / 2, z]));
    parts.iron.push(tor(0.25 * C.sailScale, 0.03, [0, S.deckY(mu) + 0.6, z], [Math.PI / 2, 0, 0]), tor(0.2, 0.03, [0, S.deckY(mu) + H * 0.4, z], [Math.PI / 2, 0, 0]));
    // crow's nest on main mast
    if (mi === Math.floor(C.masts.length / 2)) {
      const ny = S.deckY(mu) + H * 0.72;
      parts.dark.push(cyl(1.0, 0.8, 0.18, 14, [0, ny, z]));
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; parts.wood.push(cyl(0.03, 0.03, 0.9, 5, [Math.cos(a) * 0.95, ny + 0.45, z + Math.sin(a) * 0.95])); }
      parts.dark.push(tor(0.95, 0.04, [0, ny + 0.9, z], [Math.PI / 2, 0, 0]));
      S.nest = { y: ny + 0.09, z, r: 0.85 };
    }
    // cap / truck
    parts.dark.push(cyl(0.22, 0.22, 0.2, 10, [0, yTop, z]));
    // yards & sails in a rotating group
    const g = new THREE.Group();
    g.position.set(0, 0, z);
    const yardW = C.B * 1.75 * (mi === 0 && C.masts.length > 1 ? 0.9 : 1);
    const yards = [S.deckY(mu) + H * 0.46, S.deckY(mu) + H * 0.78];
    const yParts = [];
    for (let k = 0; k < yards.length; k++) {
      const w = yardW * (k ? 0.72 : 1);
      yParts.push(cyl(0.09, 0.09, w, 8, [0, yards[k], 0.3], [0, 0, Math.PI / 2]));
      for (const sx of [1, -1]) yParts.push(cyl(0.05, 0.05, 0.3, 6, [sx * w / 2, yards[k], 0.3], [0, 0, Math.PI / 2]));
    }
    const ym = new THREE.Mesh(mergeGeometries(yParts.map(clean)), M.wood); ym.castShadow = true;
    g.add(ym);
    const sails = [];
    const sailMat = opts.sailMat || makeSailMaterial(opts.sail || 'plain', opts.emblem);
    for (let k = 0; k < yards.length; k++) {
      const top = yards[k] - 0.08;
      const bottom = k ? yards[0] + 0.35 : S.deckY(mu) + 2.6;
      const wTop = yardW * (k ? 0.7 : 0.97), wBot = k ? yardW * 0.92 : yardW * 1.02;
      const geo = sailGeometry(wTop, wBot, top - bottom, 14, 10);
      const m = new THREE.Mesh(geo, sailMat);
      m.position.set(0, top, 0.36);
      m.castShadow = true;
      m.userData.h = top - bottom;
      g.add(m); sails.push(m);
    }
    root.add(g);
    mastObjs.push({ group: g, sails, z, top: yTop, yards, yardW });
  });
  // jib + spanker (fore-and-aft)
  const fm = mastObjs[mastObjs.length - 1];
  {
    const a = new THREE.Vector3(0, fm.top - 1.5, fm.z), b = S.bowsprit.clone(), c = new THREE.Vector3(0, S.deckY(0.93) + 1.6, S.z(0.93));
    const geo = triSailGeometry(a, b, c);
    const jib = new THREE.Mesh(geo, opts.sailMat || makeSailMaterial(opts.sail || 'plain', null, true));
    jib.castShadow = true;
    root.add(jib);
    S.jib = jib;
    parts.rope.push(rope(a, b), rope(new THREE.Vector3(0, fm.top, fm.z), S.bowsprit));
  }
  // rigging: shrouds + ratlines + stays
  mastObjs.forEach((m, mi) => {
    const top = new THREE.Vector3(0, m.top - 0.6, m.z);
    for (const sx of [1, -1]) {
      const pts = [];
      for (let k = -1; k <= 1; k++) {
        const u = S.u(m.z + k * 0.9);
        const base = new THREE.Vector3(sx * (S.halfWidthAt(u, S.deckY(u)) + 0.05), S.gunY(u) - 0.1, m.z + k * 0.9 - 0.8);
        parts.rope.push(rope(top.clone().add(new THREE.Vector3(sx * 0.15, 0, 0)), base));
        pts.push(base);
      }
      // ratlines
      for (let r = 1; r < 14; r++) {
        const t = r / 15;
        const a = pts[0].clone().lerp(top, t), b = pts[2].clone().lerp(top, t);
        parts.rope.push(rope(a, b, 0.012));
      }
      // chain plates
      for (const p of pts) parts.iron.push(box(0.06, 0.5, 0.08, [p.x, p.y - 0.25, p.z]));
    }
    if (mi > 0) parts.rope.push(rope(new THREE.Vector3(0, m.top - 0.3, m.z), new THREE.Vector3(0, mastObjs[mi - 1].top * 0.8, mastObjs[mi - 1].z)));
    // backstay
    if (mi === 0) parts.rope.push(rope(new THREE.Vector3(0, m.top - 0.3, m.z), new THREE.Vector3(0, S.gunY(0.03), S.z(0.03))));
  });
  // ---------- cannons ----------
  const cannons = [];
  const nC = C.cannons;
  const cu0 = S.uQ + 0.1, cu1 = Math.min(0.82, S.uQ + 0.1 + nC * (3.2 / C.L));
  const ports = [];
  for (const side of [1, -1]) {
    for (let i = 0; i < nC; i++) {
      let u = cu0 + (cu1 - cu0) * (nC === 1 ? 0.5 : i / (nC - 1));
      if (Math.abs(S.z(u) - hatchZ) < hatchHalfZ + 0.4 && Math.abs(S.z(u) - S.z(C.masts[0])) < 1) u += 0.04;
      const z = S.z(u);
      const dy = S.deckY(u);
      const x = side * (S.innerHalf(u, dy) - 0.95);
      const cg = cannonModel();
      cg.position.set(x, dy, z);
      cg.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      root.add(cg);
      cannons.push({ obj: cg, side, u, z, x, y: dy, barrel: cg.userData.barrel, pivot: cg.userData.pivot });
      ports.push(new THREE.Vector4(z, dy + 0.62, 0.42, 0.33));
    }
  }
  // gunport frames + lids
  for (const p of ports) {
    for (const side of [1, -1]) {
      const u = S.u(p.x);
      const xo = S.halfWidthAt(u, S.deckY(u)) * 0.99;
      parts.dark.push(box(0.05, 0.09, p.z * 2 + 0.1, [side * xo, p.y + p.w + 0.03, p.x]), box(0.05, 0.09, p.z * 2 + 0.1, [side * xo, p.y - p.w - 0.03, p.x]));
      const lid = box(0.06, p.w * 2.1, p.z * 2.1, [side * (xo + 0.25), p.y + p.w + 0.32, p.x], [0, 0, side * -1.1]);
      parts.hull.push(colorize(lid, colors.band));
    }
  }
  // ---------- deck furniture ----------
  // wheel on the quarterdeck
  const wheelZ = S.zQ - 1.2, wheelY = S.qDeckY();
  parts.dark.push(box(0.25, 1.05, 0.35, [0, wheelY + 0.52, wheelZ - 0.15]));
  const wheel = wheelModel();
  wheel.position.set(0, wheelY + 1.2, wheelZ + 0.05);
  root.add(wheel);
  // binnacle (compass stand)
  parts.dark.push(cyl(0.18, 0.22, 1.0, 8, [0, wheelY + 0.5, wheelZ + 0.9]));
  parts.gold.push(cyl(0.2, 0.2, 0.2, 10, [0, wheelY + 1.05, wheelZ + 0.9]));
  // capstan on foredeck
  const capU = Math.min(0.86, C.masts[C.masts.length - 1] + 0.12);
  const capZ = S.z(capU), capY = S.deckY(capU);
  const capstan = new THREE.Group();
  {
    const cp = [cyl(0.32, 0.4, 0.9, 12, [0, 0.45, 0]), cyl(0.45, 0.45, 0.12, 12, [0, 0.95, 0])];
    for (let i = 0; i < 4; i++) cp.push(cyl(0.04, 0.04, 2.2, 6, [0, 0.85, 0], [0, (i / 4) * Math.PI, Math.PI / 2]));
    const cm = new THREE.Mesh(mergeGeometries(cp.map(clean)), M.darkWood); cm.castShadow = true;
    capstan.add(cm);
  }
  capstan.position.set(0, capY, capZ);
  root.add(capstan);
  // anchor at bow (port side)
  const anchor = anchorModel();
  const anU = 0.9;
  anchor.position.set(S.halfWidthAt(anU, S.deckY(anU)) + 0.25, S.deckY(anU) - 0.6, S.z(anU));
  root.add(anchor);
  // cathead
  parts.dark.push(box(0.6, 0.18, 0.18, [S.halfWidthAt(anU, S.deckY(anU)) + 0.1, S.gunY(anU) - 0.15, S.z(anU)]));
  // supply barrels & crates
  const supply = [];
  const sU = C.masts[0] + 0.06;
  const sp = [[S.innerHalf(sU, S.deckY(sU)) - 0.45, S.z(sU)], [S.innerHalf(sU, S.deckY(sU)) - 0.45, S.z(sU) + 0.75], [-(S.innerHalf(sU, S.deckY(sU)) - 0.45), S.z(sU)]];
  const supplyKinds = ['cannonballs', 'planks', 'food'];
  sp.forEach(([x, z], i) => {
    const b = barrelMesh(i === 0 ? M.iron : null);
    b.position.set(x, S.deckY(S.u(z)), z);
    root.add(b);
    supply.push({ kind: supplyKinds[i], x, y: S.deckY(S.u(z)) + 0.9, z });
  });
  // hold props: crates & barrels, hammock, lanterns
  {
    const y = S.holdY();
    for (let i = 0; i < 4; i++) {
      const u = S.holdU0 + 0.05 + i * 0.04;
      const x = (i % 2 ? 1 : -1) * (S.halfWidthAt(u, y + 0.5) - 0.7);
      const b = barrelMesh(); b.position.set(x, y, S.z(u)); root.add(b);
    }
    parts.wood.push(box(0.7, 0.7, 0.7, [S.halfWidthAt(S.holdU1 - 0.04, y + 0.4) - 0.6, y + 0.35, S.z(S.holdU1 - 0.04)]));
    // hammock
    parts.rope.push(rope(new THREE.Vector3(-0.8, S.deckY(0.6) - 0.3, S.z(S.holdU1) - 0.2), new THREE.Vector3(0.8, S.deckY(0.6) - 0.7, S.z(S.holdU1) - 1.4), 0.15));
    // deck beams under the main deck
    for (let i = 0; i < 10; i++) {
      const u = S.holdU0 + (S.holdU1 - S.holdU0) * (i / 9);
      const dy = S.deckY(u) - 0.1;
      parts.dark.push(box(S.innerHalf(u, dy) * 2, 0.16, 0.16, [0, dy, S.z(u)]));
    }
    parts.glow.push(cyl(0.1, 0.1, 0.22, 8, [0.9, S.deckY(0.5) - 0.45, S.z((S.holdU0 + S.holdU1) / 2)]));
  }
  // cabin interior: map table + bed + lantern
  {
    const y = S.deckY(S.uQ - 0.02);
    const tz = S.z(S.uQ * 0.55);
    parts.dark.push(box(1.3, 0.08, 0.9, [0, y + 0.85, tz]), cyl(0.06, 0.08, 0.85, 6, [0.5, y + 0.42, tz + 0.35]), cyl(0.06, 0.08, 0.85, 6, [-0.5, y + 0.42, tz - 0.35]), cyl(0.06, 0.08, 0.85, 6, [0.5, y + 0.42, tz - 0.35]), cyl(0.06, 0.08, 0.85, 6, [-0.5, y + 0.42, tz + 0.35]));
    const map = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.75), M.parchment); map.rotation.x = -Math.PI / 2; map.position.set(0, y + 0.9, tz); root.add(map);
    parts.glow.push(cyl(0.1, 0.1, 0.22, 8, [0, S.qDeckY() - 0.4, tz]));
    S.mapTable = { x: 0, y: y + 0.9, z: tz };
    S.cabinZ = tz;
  }
  // boarding ladders amidships both sides
  const ladders = [];
  {
    const u = Math.max(S.uQ + 0.15, C.uHatch - 0.12);
    const z = S.z(u);
    for (const side of [1, -1]) {
      const x = side * (S.halfWidthAt(u, S.deckY(u)) + 0.12);
      parts.dark.push(box(0.06, S.gunY(u) + 1.3, 0.06, [x, (S.gunY(u) - 1.3) / 2, z - 0.32]), box(0.06, S.gunY(u) + 1.3, 0.06, [x, (S.gunY(u) - 1.3) / 2, z + 0.32]));
      for (let y = -1.2; y < S.gunY(u); y += 0.3) parts.wood.push(box(0.06, 0.05, 0.64, [x + side * 0.02, y, z]));
      ladders.push({ side, x, z, top: S.gunY(u), deck: S.deckY(u) });
    }
  }
  // mast-base lantern + flag
  parts.glow.push(cyl(0.11, 0.11, 0.24, 8, [0.4, S.deckY(C.masts[0]) + 2.2, S.z(C.masts[0]) + 0.3]));
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6, 10, 4), new THREE.MeshStandardMaterial({ map: opts.flagTex || TEX.flag, side: THREE.DoubleSide, roughness: 0.9 }));
  flag.geometry.translate(1.2, 0, 0);
  const mainMast = mastObjs[Math.floor(mastObjs.length / 2)];
  flag.position.set(0, mainMast.top + 0.5, mainMast.z);
  flag.rotation.y = Math.PI / 2;
  root.add(flag);
  parts.dark.push(cyl(0.03, 0.03, 1.6, 5, [0, mainMast.top + 0.2, mainMast.z]));

  // ---------- assemble static meshes ----------
  const hullMat = makeHullMaterial(ports);
  const hm = new THREE.Mesh(mergeGeometries(parts.hull.map(cleanKeepColor)), hullMat);
  hm.castShadow = true; hm.receiveShadow = true;
  root.add(hm);
  const addMerged = (list, mat, shadow = true) => { if (!list.length) return null; const m = new THREE.Mesh(mergeGeometries(list.map(clean)), mat); m.castShadow = shadow; m.receiveShadow = true; root.add(m); return m; };
  const deckMat = M.deckShip || (M.deckShip = new THREE.MeshStandardMaterial({ map: TEX.deck, normalMap: TEX.deckN, roughness: 0.85, side: THREE.DoubleSide }));
  addMerged(parts.deck, deckMat);
  addMerged(parts.wood, M.wood);
  addMerged(parts.dark, M.darkWood);
  addMerged(parts.iron, M.iron);
  addMerged(parts.gold, M.gold);
  addMerged(parts.glow, M.glow, false);
  const rm = addMerged(parts.rope, M.rope, false);

  root.userData = { S, C, mastObjs, cannons, wheel, capstan, anchor, flag, supply, ladders, hull: hm, ports, wheelPos: new THREE.Vector3(0, wheelY, wheelZ - 0.8), capstanPos: new THREE.Vector3(0, capY, capZ) };
  hm.userData.ports = ports;
  return root;
}

// ---------------------------------------------------------------------------
const hullMatCache = new Map();
function makeHullMaterial(ports) {
  const key = ports.map((p) => p.x.toFixed(2) + ',' + p.y.toFixed(2)).join('|');
  if (hullMatCache.has(key)) return hullMatCache.get(key);
  const m = new THREE.MeshStandardMaterial({ map: TEX.hull, normalMap: TEX.hullN, roughness: 0.78, vertexColors: true, side: THREE.DoubleSide });
  const arr = [];
  for (let i = 0; i < 8; i++) arr.push(ports[i] ? ports[i].clone() : new THREE.Vector4(0, -99, 0, 0));
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPorts = { value: arr };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLocal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLocal; uniform vec4 uPorts[8];')
      .replace('void main() {', 'void main() {\n for (int i = 0; i < 8; i++) { vec4 p = uPorts[i]; if (abs(vLocal.z - p.x) < p.z && abs(vLocal.y - p.y) < p.w && abs(vLocal.x) > 0.6) discard; }');
  };
  m.customProgramCacheKey = () => 'hull-' + key;
  hullMatCache.set(key, m);
  return m;
}
export function makeSailMaterial(kind = 'plain', emblem = null, tri = false) {
  const tex = kind === 'black' ? TEX.sailBlack : kind === 'red' ? TEX.sailRed : TEX.sail;
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, side: THREE.DoubleSide, color: kind === 'gold' ? 0xf0c860 : kind === 'blue' ? 0x7a9ac8 : kind === 'green' ? 0x8ab87a : kind === 'purple' ? 0xa088c0 : kind === 'ghost' ? 0x6ad8b0 : 0xffffff });
  if (kind === 'ghost') { m.transparent = true; m.opacity = 0.75; m.emissive = new THREE.Color(0x1a6a50); }
  m.userData.uniforms = { uFill: { value: 1 }, uFurl: { value: 0 }, uTime: { value: 0 }, uLuff: { value: 0 }, uTorn: { value: 0 } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSail; uniform float uFill, uFurl, uTime, uLuff;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float su = aSail.x; float sv = aSail.y; // su 0..1 across, sv 0 top .. 1 bottom
        float furl = uFurl;
        float hgt = -position.y;
        // furl: squash towards the yard with bunched folds
        float k = 1.0 - furl * 0.93;
        transformed.y = position.y * k;
        float bunch = furl * (0.12 + 0.08 * sin(su * 31.0)) * (1.0 - sv * 0.3);
        float belly = sin(su * 3.14159) * pow(sin(sv * 3.14159 * 0.5 + 0.2), 0.9) * (1.0 - furl);
        float billow = belly * uFill * 0.9 * hgt * 0.16 + bunch;
        float flutter = sin(uTime * 9.0 + su * 12.0 + sv * 7.0) * 0.12 * uLuff * belly;
        transformed.z += billow + flutter;
        objectNormal = normalize(objectNormal + vec3(cos(su * 3.14159) * 0.5 * uFill, 0.0, 0.0));`);
  };
  m.customProgramCacheKey = () => 'sail-' + kind;
  return m;
}
function sailGeometry(wTop, wBot, h, nx, ny) {
  const pos = [], uv = [], sail = [], idx = [];
  for (let j = 0; j <= ny; j++) {
    const v = j / ny;
    const w = wTop + (wBot - wTop) * v;
    for (let i = 0; i <= nx; i++) {
      const u = i / nx;
      const curve = v > 0.97 ? Math.sin(u * Math.PI) * 0.18 : 0;
      pos.push((u - 0.5) * w, -v * h + curve, 0);
      uv.push(u, 1 - v);
      sail.push(u, v);
    }
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aSail', new THREE.Float32BufferAttribute(sail, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function triSailGeometry(a, b, c) {
  const n = 8, pos = [], uv = [], sail = [], idx = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n - j; i++) {
    const u = i / n, v = j / n;
    const p = a.clone().multiplyScalar(1 - u - v).addScaledVector(b, u).addScaledVector(c, v);
    pos.push(p.x, p.y, p.z); uv.push(u, v); sail.push(Math.min(1, u + v * 0.5), Math.min(1, v + u * 0.4));
  }
  let k = 0; const rowStart = [];
  for (let j = 0; j <= n; j++) { rowStart.push(k); k += n - j + 1; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n - j; i++) {
    const a0 = rowStart[j] + i, b0 = a0 + 1, c0 = rowStart[j + 1] + i;
    idx.push(a0, b0, c0);
    if (i < n - j - 1) idx.push(b0, rowStart[j + 1] + i + 1, c0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aSail', new THREE.Float32BufferAttribute(sail, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function cannonModel() {
  const g = new THREE.Group();
  const car = [box(0.7, 0.3, 1.2, [0, 0.35, -0.1]), box(0.1, 0.38, 1.1, [0.32, 0.55, -0.1]), box(0.1, 0.38, 1.1, [-0.32, 0.55, -0.1])];
  for (const x of [-0.38, 0.38]) for (const z of [-0.5, 0.35]) car.push(cyl(0.19, 0.19, 0.09, 12, [x, 0.19, z], [0, 0, Math.PI / 2]));
  const cm = new THREE.Mesh(mergeGeometries(car.map(clean)), M.darkWood); cm.castShadow = true;
  g.add(cm);
  const pivot = new THREE.Group();
  pivot.position.set(0, 0.68, 0);
  const barrel = new THREE.Mesh(clean(lathe([[0, -0.75], [0.2, -0.75], [0.22, -0.62], [0.19, -0.5], [0.17, 0.2], [0.14, 0.95], [0.17, 1.0], [0.16, 1.08], [0.08, 1.08], [0.08, 0.6]], 16)), M.iron);
  barrel.rotation.x = Math.PI / 2;
  barrel.castShadow = true;
  pivot.add(barrel);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 6, 16), M.iron); ring.position.z = -0.2; pivot.add(ring);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), M.iron); knob.position.z = -0.82; pivot.add(knob);
  g.add(pivot);
  g.userData.pivot = pivot; g.userData.barrel = barrel;
  return g;
}
function wheelModel() {
  const g = new THREE.Group();
  const p = [tor(0.62, 0.04, [0, 0, 0], [0, 0, 0]), tor(0.42, 0.03, [0, 0, 0], [0, 0, 0]), cyl(0.12, 0.12, 0.2, 10, [0, 0, 0], [Math.PI / 2, 0, 0])];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    p.push(cyl(0.025, 0.025, 1.0, 5, [Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0], [0, 0, a + Math.PI / 2]));
    p.push(cyl(0.03, 0.04, 0.25, 6, [Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0], [0, 0, a + Math.PI / 2]));
  }
  const m = new THREE.Mesh(mergeGeometries(p.map(clean)), M.darkWood); m.castShadow = true;
  g.add(m);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.24, 10), M.brass); hub.rotation.x = Math.PI / 2; g.add(hub);
  return g;
}
function anchorModel() {
  const g = new THREE.Group();
  const p = [cyl(0.06, 0.06, 1.8, 8, [0, -0.9, 0]), box(0.9, 0.1, 0.1, [0, -0.15, 0]), tor(0.6, 0.06, [0, -1.25, 0], [0, 0, Math.PI], Math.PI), tor(0.14, 0.04, [0, 0.05, 0], [0, Math.PI / 2, 0])];
  for (const sx of [1, -1]) p.push(xf(new THREE.ConeGeometry(0.12, 0.3, 4), [sx * 0.6, -1.15, 0], [0, 0, sx * 0.6]));
  const m = new THREE.Mesh(mergeGeometries(p.map(clean)), M.iron); m.castShadow = true;
  g.add(m);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), M.iron);
  chain.geometry.translate(0, 0.5, 0);
  chain.visible = false;
  g.add(chain);
  g.userData.chain = chain;
  return g;
}
function barrelMesh(lidMat) {
  const g = new THREE.Group();
  for (const p of [['wood'], ['iron']]) { /* placeholder to keep material order */ }
  const prof = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; prof.push(new THREE.Vector2(0.3 + Math.sin(t * Math.PI) * 0.05, t * 0.9)); }
  const body = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0, 0.02), ...prof, new THREE.Vector2(0, 0.88)], 14), M.wood);
  body.castShadow = true; g.add(body);
  for (const y of [0.12, 0.78]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.014, 4, 18), M.iron); h.rotation.x = Math.PI / 2; h.position.y = y; g.add(h); }
  if (lidMat) { for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), M.iron); b.position.set(Math.cos(i * 1.3) * 0.12, 0.93, Math.sin(i * 1.3) * 0.12); g.add(b); } }
  return g;
}

// ---------- geometry helpers ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
function xf(g, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) { _m.compose(_p.set(...p), _q.setFromEuler(_e.set(...r)), _s.set(...s)); g.applyMatrix4(_m); return g; }
function box(w, h, d, p, r) { const g = xf(new THREE.BoxGeometry(w, h, d), p, r); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(w, d), uv.getY(i) * h); return g; }
function cyl(rt, rb, h, seg, p, r) { const g = xf(new THREE.CylinderGeometry(rt, rb, h, seg, 1), p, r); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * h * 0.5); return g; }
function sph(r, p, s) { return xf(new THREE.SphereGeometry(r, 10, 8), p, [0, 0, 0], s); }
function tor(R, r, p, rot, arc = Math.PI * 2) { return xf(new THREE.TorusGeometry(R, r, 6, 20, arc), p, rot); }
function lathe(profile, seg) { return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), seg); }
function beam(a, b, r) {
  const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b);
  const g = new THREE.CylinderGeometry(r, r, A.distanceTo(Bv), 8, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), Bv.clone().sub(A).normalize()));
  g.translate((A.x + Bv.x) / 2, (A.y + Bv.y) / 2, (A.z + Bv.z) / 2);
  return g;
}
function rope(a, b, r = 0.022) { return beam(a.toArray(), b.toArray(), r); }
function colorize(g, c) { const n = g.attributes.position.count; const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
function clean(g) {
  const ng = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(ng.attributes)) if (!['position', 'normal', 'uv'].includes(k)) ng.deleteAttribute(k);
  if (!ng.attributes.normal) ng.computeVertexNormals();
  if (!ng.attributes.uv) ng.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2));
  return ng;
}
function cleanKeepColor(g) {
  const ng = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(ng.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) ng.deleteAttribute(k);
  if (!ng.attributes.color) colorize(ng, new THREE.Color(1, 1, 1));
  if (!ng.attributes.uv) ng.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2));
  return ng;
}
