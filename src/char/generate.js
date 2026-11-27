// Character mesh generation (runs inside a Web Worker, also usable on main thread).
import { buildCharacter, BI } from './build.js';
import { makeEvaluator, finalizePrims, primDist, buildPrimGrid, OP_ADD, OP_SUB, OP_CLIP, OP_KEEP, T_CAPREGION } from './sdf.js';
import { surfaceNets, refine, bakeAO } from './mesher.js';

const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function hexToLin(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
}

export function generateCharacter(spec) {
  const t0 = Date.now();
  const B = buildCharacter(spec);
  const prims = B.prims;
  const bodyH = B.parts.find((p) => p.name === 'body').h;
  const lodS = bodyH / 0.0155;
  const FINE = new Set(['head', 'nose', 'lip', 'ear', 'hand', 'finger', 'foot', 'toe']);
  finalizePrims(prims, (p) => {
    const fine = FINE.has(p.part) || (p.mat !== 'skin' && p.mat !== 'boot');
    return fine ? 0.007 + 0.009 * lodS : 0.03 + 0.024 * lodS;
  });
  const shared = prims.filter((p) => p.op === OP_ADD || p.op === OP_SUB || p.op === OP_CLIP);
  const grid = buildPrimGrid(prims.filter((p) => p.op === OP_ADD || p.op === OP_SUB), 0.012 * Math.sqrt(lodS));
  const addGrid = buildPrimGrid(prims.filter((p) => p.op === OP_ADD), 0.03);
  const info = {};
  const addPrims = prims.filter((p) => p.op === OP_ADD);
  const subMatPrims = prims.filter((p) => p.op === OP_SUB && p.mat && p.mat !== 'skin');
  const wPrims = addPrims.filter((p) => !p.noW);
  const G = B.garmentFns;

  // global bounds
  let bx0 = 1e9, by0 = 1e9, bz0 = 1e9, bx1 = -1e9, by1 = -1e9, bz1 = -1e9;
  for (const p of addPrims) { bx0 = Math.min(bx0, p.minX); by0 = Math.min(by0, p.minY); bz0 = Math.min(bz0, p.minZ); bx1 = Math.max(bx1, p.maxX); by1 = Math.max(by1, p.maxY); bz1 = Math.max(bz1, p.maxZ); }
  const pad = 0.035;
  const gb = [bx0 - pad, Math.max(-0.01, by0 - pad), bz0 - pad, bx1 + pad, by1 + pad, bz1 + pad];
  const fAO = makeEvaluator({ prims: shared, garment: G.garment, grid });

  const out = { pos: [], nrm: [], col: [], surf: [], si: [], sw: [], idx: [] };
  let vbase = 0;
  const lod = spec.lod || 0;

  for (const part of B.parts) {
    let model, bounds;
    if (part.name === 'body') {
      // inside each overlap band the coarse body surface sinks slightly so the fine part covers it
      const bands = B.parts.filter((q) => q.plane).map((q) => ({ pl: q.plane, cap: q.keep.cap, ov: q.ov }));
      model = {
        prims: shared.concat(part.clips), garment: G.garment, grid,
        inset: (x, y, z) => {
          let v = 0;
          for (const b of bands) {
            const s = (x - b.pl.p[0]) * b.pl.n[0] + (y - b.pl.p[1]) * b.pl.n[1] + (z - b.pl.p[2]) * b.pl.n[2];
            if (s < -b.ov) continue;
            if (primDist(b.cap, x, y, z) > 0.02) continue;
            v += 0.0009 * sstep(-b.ov, -b.ov * 0.5, s);
          }
          return v;
        },
      };
      bounds = gb;
    } else {
      const pl = part.plane, ovp = part.ov;
      model = {
        prims: shared.concat([part.keep]), garment: G.garment, grid,
        inset: (x, y, z) => {
          const s = (x - pl.p[0]) * pl.n[0] + (y - pl.p[1]) * pl.n[1] + (z - pl.p[2]) * pl.n[2];
          return 0.0013 * (1 - sstep(-ovp, -ovp * 0.5, s));
        },
      };
      const c = part.keep.cap;
      bounds = [Math.max(gb[0], c.minX), Math.max(gb[1], c.minY), Math.max(gb[2], c.minZ), Math.min(gb[3], c.maxX), Math.min(gb[4], c.maxY), Math.min(gb[5], c.maxZ)];
    }
    const f = makeEvaluator(model);
    const h = part.h;
    const mesh = surfaceNets(f, bounds, h, grid.empty);
    if (!mesh.idx.length) continue;
    refine(f, mesh, h, 1, fAO);
    const ao = bakeAO(fAO, mesh, Math.max(0.004, h * 0.9), lod ? 0.8 : 1);
    const n = mesh.pos.length / 3;
    for (let i = 0; i < n; i++) {
      const x = mesh.pos[i * 3], y = mesh.pos[i * 3 + 1], z = mesh.pos[i * 3 + 2];
      const nx = mesh.nrm[i * 3], ny = mesh.nrm[i * 3 + 1], nz = mesh.nrm[i * 3 + 2];
      // nearest add prim (via grid)
      let best = 1e9, bp = addPrims[0];
      const AG = addGrid;
      const ci = Math.floor((x - AG.x0) / AG.C), cj = Math.floor((y - AG.y0) / AG.C), ck = Math.floor((z - AG.z0) / AG.C);
      if (ci >= 0 && cj >= 0 && ck >= 0 && ci < AG.nx && cj < AG.ny && ck < AG.nz) {
        const cell = ci + cj * AG.nx + ck * AG.nx * AG.ny;
        for (let q = AG.off[cell]; q < AG.off[cell + 1]; q++) {
          const p = AG.L[AG.items[q]];
          const d = primDist(p, x, y, z);
          if (d < best) { best = d; bp = p; }
        }
      }
      let subMat = null;
      for (const p of subMatPrims) {
        if (x < p.bx0 || x > p.bx1 || y < p.by0 || y > p.by1 || z < p.bz0 || z > p.bz1) continue;
        const d = primDist(p, x, y, z);
        if (d < 0.0012 + (p.mat === 'socket' ? 0.004 : 0)) { subMat = p.mat; break; }
      }
      let c = G.color(x, y, z, bp, nx, ny, nz, subMat);
      if (!subMat) {
        // soften material boundaries (hair/brow/beard/lip vs skin)
        let b2 = 1e9, bp2 = null;
        const cls = bp.mat;
        const ci2 = Math.floor((x - addGrid.x0) / addGrid.C), cj2 = Math.floor((y - addGrid.y0) / addGrid.C), ck2 = Math.floor((z - addGrid.z0) / addGrid.C);
        if (ci2 >= 0 && cj2 >= 0 && ck2 >= 0 && ci2 < addGrid.nx && cj2 < addGrid.ny && ck2 < addGrid.nz) {
          const cell = ci2 + cj2 * addGrid.nx + ck2 * addGrid.nx * addGrid.ny;
          for (let q = addGrid.off[cell]; q < addGrid.off[cell + 1]; q++) {
            const p2 = addGrid.L[addGrid.items[q]];
            if (p2.mat === cls) continue;
            const d2 = primDist(p2, x, y, z);
            if (d2 < b2) { b2 = d2; bp2 = p2; }
          }
        }
        const gap = b2 - best;
        if (bp2 && gap < 0.0035) {
          const c2 = G.color(x, y, z, bp2, nx, ny, nz, null);
          const t = 0.5 * (1 - gap / 0.0035);
          c = { col: [c.col[0] + (c2.col[0] - c.col[0]) * t, c.col[1] + (c2.col[1] - c.col[1]) * t, c.col[2] + (c2.col[2] - c.col[2]) * t], rough: c.rough + (c2.rough - c.rough) * t, metal: c.metal + (c2.metal - c.metal) * t, emis: c.emis + (c2.emis - c.emis) * t };
        }
      }
      const a = ao[i];
      out.pos.push(x, y, z); out.nrm.push(nx, ny, nz);
      out.col.push(c.col[0] * a, c.col[1] * a, c.col[2] * a);
      out.surf.push(c.rough, c.metal, c.emis);
      // weights
      if (bp.rigid) { out.si.push(bp.bone, 0, 0, 0); out.sw.push(1, 0, 0, 0); continue; }
      const wb = new Map();
      for (const p of wPrims) {
        if (x < p.minX - 0.09 || x > p.maxX + 0.09 || y < p.minY - 0.09 || y > p.maxY + 0.09 || z < p.minZ - 0.09 || z > p.maxZ + 0.09) continue;
        const d = primDist(p, x, y, z);
        const w = Math.exp(-Math.max(d, 0) / p.sig);
        if (w < 1e-4) continue;
        const cur = wb.get(p.bone) || 0;
        if (w > cur) wb.set(p.bone, w);
      }
      const arr = [...wb.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
      if (!arr.length) arr.push([bp.bone, 1]);
      let sum = 0; for (const e of arr) sum += e[1];
      for (let k = 0; k < 4; k++) { out.si.push(arr[k] ? arr[k][0] : 0); out.sw.push(arr[k] ? arr[k][1] / sum : 0); }
    }
    for (const id of mesh.idx) out.idx.push(id + vbase);
    vbase += n;
  }

  // ---------- eyes + lids ----------
  const bony = spec.kind === 'skeleton';
  const eyeCol = hexToLin(spec.face?.eyeCol || '#4a6b3a');
  const skin = hexToLin(spec.skin || '#c99372');
  const segU = lod ? 10 : 22, segV = lod ? 8 : 16;
  function sphereMesh(c, r, bone, colorFn, surfFn, thetaMax = Math.PI, thetaMin = 0, flipPole = false) {
    const start = vbase;
    for (let j = 0; j <= segV; j++) {
      const th = thetaMin + (thetaMax - thetaMin) * (j / segV);
      for (let i = 0; i <= segU; i++) {
        const ph = (i / segU) * Math.PI * 2;
        let dx = Math.sin(th) * Math.cos(ph), dy = Math.cos(th), dz = Math.sin(th) * Math.sin(ph);
        if (flipPole) dy = -dy;
        out.pos.push(c[0] + dx * r, c[1] + dy * r, c[2] + dz * r);
        out.nrm.push(dx, dy, dz);
        const cc = colorFn(dx, dy, dz, th);
        out.col.push(cc[0], cc[1], cc[2]);
        const sf = surfFn(dx, dy, dz);
        out.surf.push(sf[0], sf[1], sf[2]);
        out.si.push(bone, 0, 0, 0); out.sw.push(1, 0, 0, 0);
      }
    }
    for (let j = 0; j < segV; j++) for (let i = 0; i < segU; i++) {
      const a = start + j * (segU + 1) + i, b = a + 1, c2 = a + segU + 1, d = c2 + 1;
      if (flipPole) out.idx.push(a, c2, b, b, c2, d);
      else out.idx.push(a, b, c2, b, d, c2);
    }
    vbase += (segV + 1) * (segU + 1);
  }
  for (const S of ['L', 'R']) {
    const c = B.eyeC[S];
    const r = B.eyeR;
    if (bony) {
      const glow = hexToLin(spec.eyeGlow || '#5dffb0');
      sphereMesh(c, r * 0.75, BI['eye' + S], () => glow, () => [0.4, 0, 1.0]);
      continue;
    }
    const irisA = 0.62 * (spec.face?.iris || 1), pupA = 0.27;
    sphereMesh(c, r, BI['eye' + S], (dx, dy, dz) => {
      const ang = Math.acos(Math.max(-1, Math.min(1, dz)));
      if (ang < pupA) return [0.01, 0.01, 0.01];
      if (ang < irisA) { const t = (ang - pupA) / (irisA - pupA); return eyeCol.map((v) => v * (0.55 + t * 0.7)); }
      if (ang < irisA + 0.06) return eyeCol.map((v) => v * 0.25);
      return [0.78, 0.74, 0.7].map((v) => v * (0.85 + 0.15 * dz));
    }, () => [0.12, 0, 0]);
    // upper lid (rotatable for blinks) and lower lid
    const squint = spec.face?.squint ?? 0.3;
    const lidCol = skin.map((v) => v * 0.82);
    const lash = spec.body?.arch && ['lass', 'amazon', 'matron'].includes(spec.body.arch) ? 0.16 : 0.07;
    const up = (62 + squint * 14) * Math.PI / 180;
    sphereMesh(c, r * 1.13, BI['lid' + S], (dx, dy, dz, th) => (th > up - lash ? [0.05, 0.03, 0.02] : lidCol), () => [0.5, 0, 0], up, 0);
    const lo = (58 + squint * 8) * Math.PI / 180;
    sphereMesh(c, r * 1.1, BI.head, (dx, dy, dz, th) => (th > lo - 0.06 ? lidCol.map((v) => v * 0.8) : lidCol), () => [0.5, 0, 0], lo, 0, true);
  }

  const res = {
    bones: B.bones, meta: B.meta,
    pos: new Float32Array(out.pos), nrm: new Float32Array(out.nrm), col: new Float32Array(out.col), surf: new Float32Array(out.surf),
    si: new Uint16Array(out.si), sw: new Float32Array(out.sw), idx: new Uint32Array(out.idx),
    ms: Date.now() - t0,
  };
  return res;
}
