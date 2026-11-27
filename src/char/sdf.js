// Signed-distance sculpting kernel used to build seamless character meshes.
// Every character is a single continuous sculpt (smooth unions of anatomical
// primitives), so limbs, joints, hands and heads are always connected.

export const T_RCONE = 0, T_ELL = 1, T_SPHERE = 2, T_PLANE = 3, T_BOX = 4, T_TORUS = 5, T_CAPREGION = 6;
export const OP_ADD = 0, OP_SUB = 1, OP_CLIP = 2, OP_KEEP = 3;

const sqrt = Math.sqrt, abs = Math.abs, max = Math.max, min = Math.min;

// ---------- small vector helpers (plain arrays) ----------
export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: (a) => sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]),
  norm: (a) => { const l = sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  // point a + u*axisU + v*axisV + w*axisW
  frame: (o, f, u, v, w) => [o[0] + f[0][0] * u + f[1][0] * v + f[2][0] * w, o[1] + f[0][1] * u + f[1][1] * v + f[2][1] * w, o[2] + f[0][2] * u + f[1][2] * v + f[2][2] * w],
};

// Build an orthonormal basis whose Y axis is `dir` and whose Z axis is as close to `fwd` as possible.
export function basisY(dir, fwd = [0, 0, 1]) {
  const y = V.norm(dir);
  let x = V.cross(y, fwd);
  if (V.len(x) < 1e-4) x = V.cross(y, [1, 0, 0]);
  x = V.norm(x);
  const z = V.norm(V.cross(x, y));
  return [x, y, z];
}
export function eulerBasis(rx, ry, rz) {
  // XYZ intrinsic rotation -> columns as axes
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  // R = Rx * Ry * Rz
  const m = [
    [cy * cz, -cy * sz, sy],
    [sx * sy * cz + cx * sz, -sx * sy * sz + cx * cz, -sx * cy],
    [-cx * sy * cz + sx * sz, cx * sy * sz + sx * cz, cx * cy],
  ];
  return [[m[0][0], m[1][0], m[2][0]], [m[0][1], m[1][1], m[2][1]], [m[0][2], m[1][2], m[2][2]]];
}

// ---------- primitive constructors ----------
// common options: { op, k, bone, mat, part, side, sig (skin falloff), tag }
function base(t, o) {
  return {
    t, op: o.op ?? OP_ADD, k: o.k ?? 0.02, bone: o.bone ?? 0, mat: o.mat ?? 'skin', part: o.part ?? '', side: o.side ?? 0,
    sig: o.sig ?? 0.014, tag: o.tag ?? '', noW: !!o.noW, col: o.col || null,
  };
}
export function rcone(a, b, r1, r2, o = {}) {
  const p = base(T_RCONE, o);
  p.ax = a[0]; p.ay = a[1]; p.az = a[2]; p.bx = b[0]; p.by = b[1]; p.bz = b[2];
  p.r1 = r1; p.r2 = r2;
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  p.bax = bax; p.bay = bay; p.baz = baz;
  p.l2 = bax * bax + bay * bay + baz * baz || 1e-9;
  p.rr = r1 - r2; p.a2 = p.l2 - p.rr * p.rr; p.il2 = 1 / p.l2;
  const r = max(r1, r2);
  setBox(p, min(a[0], b[0]) - r, min(a[1], b[1]) - r, min(a[2], b[2]) - r, max(a[0], b[0]) + r, max(a[1], b[1]) + r, max(a[2], b[2]) + r);
  return p;
}
// ellipsoid with optional basis [xAxis,yAxis,zAxis]
export function ell(c, r, o = {}, basis = null) {
  const p = base(T_ELL, o);
  p.cx = c[0]; p.cy = c[1]; p.cz = c[2]; p.rx = r[0]; p.ry = r[1]; p.rz = r[2];
  p.m = basis ? [basis[0][0], basis[0][1], basis[0][2], basis[1][0], basis[1][1], basis[1][2], basis[2][0], basis[2][1], basis[2][2]] : null;
  const rm = max(r[0], r[1], r[2]);
  if (basis) setBox(p, c[0] - rm, c[1] - rm, c[2] - rm, c[0] + rm, c[1] + rm, c[2] + rm);
  else setBox(p, c[0] - r[0], c[1] - r[1], c[2] - r[2], c[0] + r[0], c[1] + r[1], c[2] + r[2]);
  return p;
}
export function sphere(c, r, o = {}) {
  const p = base(T_SPHERE, o);
  p.cx = c[0]; p.cy = c[1]; p.cz = c[2]; p.r = r;
  setBox(p, c[0] - r, c[1] - r, c[2] - r, c[0] + r, c[1] + r, c[2] + r);
  return p;
}
// rounded box with half extents h, rounding rad, basis optional
export function box(c, h, rad, o = {}, basis = null) {
  const p = base(T_BOX, o);
  p.cx = c[0]; p.cy = c[1]; p.cz = c[2]; p.hx = h[0]; p.hy = h[1]; p.hz = h[2]; p.rad = rad;
  p.m = basis ? [basis[0][0], basis[0][1], basis[0][2], basis[1][0], basis[1][1], basis[1][2], basis[2][0], basis[2][1], basis[2][2]] : null;
  const rm = sqrt(h[0] * h[0] + h[1] * h[1] + h[2] * h[2]) + rad;
  setBox(p, c[0] - rm, c[1] - rm, c[2] - rm, c[0] + rm, c[1] + rm, c[2] + rm);
  return p;
}
// torus in plane perpendicular to basis Y
export function torus(c, R, r, o = {}, basis = null) {
  const p = base(T_TORUS, o);
  p.cx = c[0]; p.cy = c[1]; p.cz = c[2]; p.R = R; p.r = r;
  p.m = basis ? [basis[0][0], basis[0][1], basis[0][2], basis[1][0], basis[1][1], basis[1][2], basis[2][0], basis[2][1], basis[2][2]] : null;
  const rm = R + r;
  setBox(p, c[0] - rm, c[1] - rm, c[2] - rm, c[0] + rm, c[1] + rm, c[2] + rm);
  return p;
}
// Clip region: half-space (point, outward normal n) intersected with capsule (a,b,rad).
// OP_CLIP removes the region; OP_KEEP removes everything outside it.
export function region(pt, n, a, b, rad, op, rad2) {
  const p = base(T_CAPREGION, { op });
  const nn = V.norm(n);
  p.px = pt[0]; p.py = pt[1]; p.pz = pt[2]; p.nx = nn[0]; p.ny = nn[1]; p.nz = nn[2];
  p.cap = rcone(a, b, rad, rad2 ?? rad, {});
  p.minX = -1e9; p.minY = -1e9; p.minZ = -1e9; p.maxX = 1e9; p.maxY = 1e9; p.maxZ = 1e9;
  return p;
}
function setBox(p, x0, y0, z0, x1, y1, z1) {
  p.minX = x0; p.minY = y0; p.minZ = z0; p.maxX = x1; p.maxY = y1; p.maxZ = z1;
}
export function finalizePrims(prims, margin) {
  for (const p of prims) {
    if (p.t === T_CAPREGION) continue;
    const e = (p.k || 0) + (typeof margin === 'function' ? margin(p) : margin);
    p.bx0 = p.minX - e; p.by0 = p.minY - e; p.bz0 = p.minZ - e; p.bx1 = p.maxX + e; p.by1 = p.maxY + e; p.bz1 = p.maxZ + e;
  }
}

// ---------- distance functions ----------
export function primDist(p, x, y, z) {
  switch (p.t) {
    case T_RCONE: {
      const pax = x - p.ax, pay = y - p.ay, paz = z - p.az;
      const yy = pax * p.bax + pay * p.bay + paz * p.baz;
      const zz = yy - p.l2;
      const qx = pax * p.l2 - p.bax * yy, qy = pay * p.l2 - p.bay * yy, qz = paz * p.l2 - p.baz * yy;
      const x2 = qx * qx + qy * qy + qz * qz;
      const y2 = yy * yy * p.l2, z2 = zz * zz * p.l2;
      const rr = p.rr;
      const k = Math.sign(rr) * rr * rr * x2;
      if (Math.sign(zz) * p.a2 * z2 > k) return sqrt(x2 + z2) * p.il2 - p.r2;
      if (Math.sign(yy) * p.a2 * y2 < k) return sqrt(x2 + y2) * p.il2 - p.r1;
      return (sqrt(x2 * p.a2 * p.il2) + yy * rr) * p.il2 - p.r1;
    }
    case T_ELL: {
      let px = x - p.cx, py = y - p.cy, pz = z - p.cz;
      if (p.m) {
        const m = p.m;
        const lx = px * m[0] + py * m[1] + pz * m[2];
        const ly = px * m[3] + py * m[4] + pz * m[5];
        const lz = px * m[6] + py * m[7] + pz * m[8];
        px = lx; py = ly; pz = lz;
      }
      const ax = px / p.rx, ay = py / p.ry, az = pz / p.rz;
      const k0 = sqrt(ax * ax + ay * ay + az * az);
      const bx = ax / p.rx, by = ay / p.ry, bz = az / p.rz;
      const k1 = sqrt(bx * bx + by * by + bz * bz);
      if (k1 < 1e-9) return -min(p.rx, p.ry, p.rz);
      return k0 * (k0 - 1) / k1;
    }
    case T_SPHERE: {
      const dx = x - p.cx, dy = y - p.cy, dz = z - p.cz;
      return sqrt(dx * dx + dy * dy + dz * dz) - p.r;
    }
    case T_BOX: {
      let px = x - p.cx, py = y - p.cy, pz = z - p.cz;
      if (p.m) {
        const m = p.m;
        const lx = px * m[0] + py * m[1] + pz * m[2];
        const ly = px * m[3] + py * m[4] + pz * m[5];
        const lz = px * m[6] + py * m[7] + pz * m[8];
        px = lx; py = ly; pz = lz;
      }
      const qx = abs(px) - p.hx, qy = abs(py) - p.hy, qz = abs(pz) - p.hz;
      const ox = max(qx, 0), oy = max(qy, 0), oz = max(qz, 0);
      return sqrt(ox * ox + oy * oy + oz * oz) + min(max(qx, max(qy, qz)), 0) - p.rad;
    }
    case T_TORUS: {
      let px = x - p.cx, py = y - p.cy, pz = z - p.cz;
      if (p.m) {
        const m = p.m;
        const lx = px * m[0] + py * m[1] + pz * m[2];
        const ly = px * m[3] + py * m[4] + pz * m[5];
        const lz = px * m[6] + py * m[7] + pz * m[8];
        px = lx; py = ly; pz = lz;
      }
      const qx = sqrt(px * px + pz * pz) - p.R;
      return sqrt(qx * qx + py * py) - p.r;
    }
    case T_CAPREGION: {
      const dp = (x - p.px) * p.nx + (y - p.py) * p.ny + (z - p.pz) * p.nz;
      const dc = primDist(p.cap, x, y, z);
      return max(-dp, dc); // inside region where dp>0 and inside capsule
    }
  }
  return 1e9;
}

export function smin(a, b, k) {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
}
export function smax(a, b, k) {
  const h = max(k - abs(a - b), 0) / k;
  return max(a, b) + h * h * k * 0.25;
}

// limb coordinate (0..1) along a round cone
export function coneT(p, x, y, z) {
  const t = ((x - p.ax) * p.bax + (y - p.ay) * p.bay + (z - p.az) * p.baz) * p.il2;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

// ---------- model evaluation ----------
// model: { prims, garment(x,y,z,prim,d) -> offset, inset(x,y,z) -> offset }
// Spatial grid of primitive lists (CSR) for fast evaluation.
export function buildPrimGrid(L, C = 0.024) {
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
  for (const p of L) { x0 = min(x0, p.bx0); y0 = min(y0, p.by0); z0 = min(z0, p.bz0); x1 = max(x1, p.bx1); y1 = max(y1, p.by1); z1 = max(z1, p.bz1); }
  const nx = Math.ceil((x1 - x0) / C) + 1, ny = Math.ceil((y1 - y0) / C) + 1, nz = Math.ceil((z1 - z0) / C) + 1;
  const counts = new Int32Array(nx * ny * nz + 1);
  const rng = (p) => [Math.max(0, Math.floor((p.bx0 - x0) / C)), Math.min(nx - 1, Math.floor((p.bx1 - x0) / C)), Math.max(0, Math.floor((p.by0 - y0) / C)), Math.min(ny - 1, Math.floor((p.by1 - y0) / C)), Math.max(0, Math.floor((p.bz0 - z0) / C)), Math.min(nz - 1, Math.floor((p.bz1 - z0) / C))];
  const R = L.map(rng);
  for (let i = 0; i < L.length; i++) { const r = R[i]; for (let k = r[4]; k <= r[5]; k++) for (let j = r[2]; j <= r[3]; j++) for (let ii = r[0]; ii <= r[1]; ii++) counts[ii + j * nx + k * nx * ny + 1]++; }
  for (let i = 1; i < counts.length; i++) counts[i] += counts[i - 1];
  const items = new Uint16Array(counts[counts.length - 1]);
  const fillp = counts.slice(0, counts.length - 1);
  for (let i = 0; i < L.length; i++) { const r = R[i]; for (let k = r[4]; k <= r[5]; k++) for (let j = r[2]; j <= r[3]; j++) for (let ii = r[0]; ii <= r[1]; ii++) items[fillp[ii + j * nx + k * nx * ny]++] = i; }
  const G = { x0, y0, z0, C, nx, ny, nz, off: counts, items, L };
  G.empty = (ax, ay, az, bx, by, bz) => {
    const i0 = Math.max(0, Math.floor((ax - x0) / C)), i1 = Math.min(nx - 1, Math.floor((bx - x0) / C));
    const j0 = Math.max(0, Math.floor((ay - y0) / C)), j1 = Math.min(ny - 1, Math.floor((by - y0) / C));
    const k0 = Math.max(0, Math.floor((az - z0) / C)), k1 = Math.min(nz - 1, Math.floor((bz - z0) / C));
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = i + j * nx + k * nx * ny; if (counts[c + 1] > counts[c]) return false; }
    return true;
  };
  return G;
}

export function makeEvaluator(model) {
  const P = model.prims;
  const L = P.filter((p) => p.op === OP_ADD || p.op === OP_SUB);
  const CL = P.filter((p) => p.op === OP_CLIP || p.op === OP_KEEP);
  const G = model.grid || buildPrimGrid(L);
  const { x0, y0, z0, C, nx, ny, nz, off, items } = G;
  const LL = G.L;
  const garment = model.garment || null;
  const inset = model.inset || null;
  const ncl = CL.length;
  function f(x, y, z, info) {
    let d = 1e9, best = 1e9, bp = null;
    const ci = Math.floor((x - x0) / C), cj = Math.floor((y - y0) / C), ck = Math.floor((z - z0) / C);
    if (ci >= 0 && cj >= 0 && ck >= 0 && ci < nx && cj < ny && ck < nz) {
      const cell = ci + cj * nx + ck * nx * ny;
      const e = off[cell + 1];
      for (let q = off[cell]; q < e; q++) {
        const p = LL[items[q]];
        if (x < p.bx0 || x > p.bx1 || y < p.by0 || y > p.by1 || z < p.bz0 || z > p.bz1) continue;
        const di = primDist(p, x, y, z);
        if (p.op === OP_ADD) {
          if (di < best) { best = di; bp = p; }
          d = smin(d, di, p.k);
        } else {
          d = p.k > 0 ? smax(d, -di, p.k) : max(d, -di);
        }
      }
    }
    if (garment && bp && d < 0.03) d -= garment(x, y, z, bp, d);
    for (let i = 0; i < ncl; i++) {
      const p = CL[i];
      if (p.op === OP_CLIP) d = max(d, -primDist(p, x, y, z));
      else d = max(d, primDist(p, x, y, z));
    }
    if (inset) d += inset(x, y, z);
    if (info) info.p = bp;
    return d;
  }
  f.grid = G;
  return f;
}

// ---------- noise ----------
function hash3(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h & 0xffffff) / 0xffffff;
}
export function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const a = hash3(xi, yi, zi), b = hash3(xi + 1, yi, zi), c = hash3(xi, yi + 1, zi), d = hash3(xi + 1, yi + 1, zi);
  const e = hash3(xi, yi, zi + 1), f = hash3(xi + 1, yi, zi + 1), g = hash3(xi, yi + 1, zi + 1), h = hash3(xi + 1, yi + 1, zi + 1);
  const x1 = a + (b - a) * u, x2 = c + (d - c) * u, x3 = e + (f - e) * u, x4 = g + (h - g) * u;
  const y1 = x1 + (x2 - x1) * v, y2 = x3 + (x4 - x3) * v;
  return y1 + (y2 - y1) * w;
}
export function fbm(x, y, z, oct = 3) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f, z * f); f *= 2.03; a *= 0.5; }
  return s;
}
