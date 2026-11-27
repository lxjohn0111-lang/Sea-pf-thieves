// Naive Surface Nets with sparse block evaluation + Newton projection onto the
// exact SDF surface. Produces smooth, watertight meshes (no seams at joints).

export function surfaceNets(f, bounds, h, emptyTest) {
  const [x0, y0, z0, x1, y1, z1] = bounds;
  const B0 = 16;
  const rup = (v) => Math.ceil(v / B0) * B0 + 1;
  const nx = rup(Math.ceil((x1 - x0) / h) + 2), ny = rup(Math.ceil((y1 - y0) / h) + 2), nz = rup(Math.ceil((z1 - z0) / h) + 2);
  const ox = x0 - h * 0.5, oy = y0 - h * 0.5, oz = z0 - h * 0.5;
  const N = nx * ny * nz;
  const vals = new Float32Array(N);
  const done = new Uint8Array(N);
  const sx = 1, sy = nx, sz = nx * ny;
  function getv(i, j, k) {
    const gi = i + j * nx + k * nx * ny;
    if (!done[gi]) { vals[gi] = f(ox + i * h, oy + j * h, oz + k * h); done[gi] = 1; }
    return vals[gi];
  }
  function fill(i0, j0, k0, s, v) {
    for (let k = k0; k <= k0 + s; k++) for (let j = j0; j <= j0 + s; j++) {
      let gi = i0 + j * nx + k * nx * ny;
      for (let i = 0; i <= s; i++, gi++) if (!done[gi]) vals[gi] = v;
    }
  }
  function block(i0, j0, k0, s) {
    if (emptyTest && emptyTest(ox + i0 * h, oy + j0 * h, oz + k0 * h, ox + (i0 + s) * h, oy + (j0 + s) * h, oz + (k0 + s) * h)) {
      fill(i0, j0, k0, s, h * s);
      return;
    }
    let pos = true, neg = true, mn = 1e9, sentinel = false;
    for (let c = 0; c < 8; c++) {
      const v = getv(i0 + (c & 1) * s, j0 + ((c >> 1) & 1) * s, k0 + ((c >> 2) & 1) * s);
      if (v < 0) pos = false; else neg = false;
      const a = Math.abs(v); if (a < mn) mn = a;
      if (v > 1e8) sentinel = true;
    }
    if (s === 1) return;
    if ((pos || neg) && mn > s * h * 1.7321 * 1.12) {
      if (!sentinel) {
        fill(i0, j0, k0, s, pos ? mn : -mn);
        return;
      }
    }
    const hs = s >> 1;
    for (let c = 0; c < 8; c++) block(i0 + (c & 1) * hs, j0 + ((c >> 1) & 1) * hs, k0 + ((c >> 2) & 1) * hs, hs);
  }
  for (let k = 0; k + B0 < nz; k += B0) for (let j = 0; j + B0 < ny; j += B0) for (let i = 0; i + B0 < nx; i += B0) block(i, j, k, B0);

  // cell vertices
  const cellV = new Int32Array(N).fill(-1);
  const pos = [];
  const cornerOff = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cpos = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const gi = i + j * nx + k * nx * ny;
    let mask = 0;
    for (let c = 0; c < 8; c++) { cv[c] = vals[gi + cornerOff[c]]; if (cv[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let px = 0, py = 0, pz = 0, cnt = 0;
    for (let e = 0; e < 12; e++) {
      const a = edges[e][0], b = edges[e][1];
      const va = cv[a], vb = cv[b];
      if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb);
      px += cpos[a][0] + (cpos[b][0] - cpos[a][0]) * t;
      py += cpos[a][1] + (cpos[b][1] - cpos[a][1]) * t;
      pz += cpos[a][2] + (cpos[b][2] - cpos[a][2]) * t;
      cnt++;
    }
    cellV[gi] = pos.length / 3;
    pos.push(ox + (i + px / cnt) * h, oy + (j + py / cnt) * h, oz + (k + pz / cnt) * h);
  }
  // quads
  const idx = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const gi = i + j * nx + k * nx * ny;
    const v0 = vals[gi];
    const in0 = v0 < 0;
    // x edge: cells (i, j-1..j, k-1..k)
    if (j > 0 && k > 0) {
      const v1 = vals[gi + sx];
      if (in0 !== (v1 < 0)) {
        const a = cellV[gi - sy - sz], b = cellV[gi - sz], c = cellV[gi], d = cellV[gi - sy];
        quad(idx, a, b, c, d, in0);
      }
    }
    if (i > 0 && k > 0) {
      const v1 = vals[gi + sy];
      if (in0 !== (v1 < 0)) {
        const a = cellV[gi - sx - sz], b = cellV[gi - sx], c = cellV[gi], d = cellV[gi - sz];
        quad(idx, a, b, c, d, in0);
      }
    }
    if (i > 0 && j > 0) {
      const v1 = vals[gi + sz];
      if (in0 !== (v1 < 0)) {
        const a = cellV[gi - sx - sy], b = cellV[gi - sy], c = cellV[gi], d = cellV[gi - sx];
        quad(idx, a, b, c, d, in0);
      }
    }
  }
  return { pos: new Float32Array(pos), idx };
}

function quad(idx, a, b, c, d, flip) {
  if (a < 0 || b < 0 || c < 0 || d < 0) return;
  if (flip) idx.push(a, b, c, a, c, d);
  else idx.push(a, d, c, a, c, b);
}

// tetrahedral gradient
export function grad(f, x, y, z, e, out) {
  const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e);
  let gx = a - b - c + d, gy = -a - b + c + d, gz = -a + b - c + d;
  const l = Math.hypot(gx, gy, gz) || 1;
  out[0] = gx / l; out[1] = gy / l; out[2] = gz / l;
  return out;
}

// project vertices onto the surface and compute normals; fix triangle winding to match gradient
export function refine(f, mesh, h, iters = 2, fN = null) {
  const P = mesh.pos;
  const n = P.length / 3;
  const N = new Float32Array(P.length);
  const g = [0, 0, 0];
  const e = h * 0.25;
  for (let i = 0; i < n; i++) {
    let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    for (let it = 0; it < iters; it++) {
      const d = f(x, y, z);
      grad(f, x, y, z, e, g);
      const s = Math.max(-h * 0.7, Math.min(h * 0.7, d));
      x -= g[0] * s; y -= g[1] * s; z -= g[2] * s;
    }
    if (fN) grad(fN, x, y, z, Math.min(e, 0.0015), g);
    else if (iters > 1) grad(f, x, y, z, Math.min(e, 0.0015), g);
    P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
    N[i * 3] = g[0]; N[i * 3 + 1] = g[1]; N[i * 3 + 2] = g[2];
  }
  // winding check per triangle
  const I = mesh.idx;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const nx = N[a * 3] + N[b * 3] + N[c * 3], ny = N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1], nz = N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2];
    if (fx * nx + fy * ny + fz * nz < 0) { I[t + 1] = c; I[t + 2] = b; }
  }
  mesh.nrm = N;
  return mesh;
}

// SDF ambient occlusion along the normal
export function bakeAO(f, mesh, step = 0.008, strength = 1.0) {
  const P = mesh.pos, N = mesh.nrm;
  const n = P.length / 3;
  const ao = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
    let occ = 0, w = 1;
    for (let s = 1; s <= 4; s++) {
      const hh = step * s * s * 0.75 + step * 0.4;
      const d = f(x + nx * hh, y + ny * hh, z + nz * hh);
      occ += w * Math.max(0, hh - d) / hh;
      w *= 0.6;
    }
    ao[i] = Math.max(0.25, 1 - occ * 0.55 * strength);
  }
  return ao;
}
