// Island height functions + terrain meshes + splat material with caustics.
import * as THREE from '../../lib/three.module.min.js';
import { TEX } from '../gfx/textures.js';

// ---------- 2D noise ----------
function h2(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h & 0xffffff) / 0xffffff; }
export function noise2(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm2(x, y, oct = 4, s = 0) { let t = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { t += a * noise2(x * f, y * f, s + i * 17); n += a; a *= 0.5; f *= 2.02; } return t / n; }
function ridge2(x, y, oct, s) { let t = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { const v = 1 - Math.abs(noise2(x * f, y * f, s + i * 7) * 2 - 1); t += a * v * v; n += a; a *= 0.5; f *= 2.1; } return t / n; }
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const SEABED = -42;

// ---------- island height ----------
export function islandHeight(I, x, z) {
  const dx = x - I.x, dz = z - I.z;
  const dist = Math.hypot(dx, dz);
  if (dist > I.r * 1.9) return SEABED;
  const ang = Math.atan2(dz, dx);
  const s = I.seed;
  const coast = 1 + (fbm2(Math.cos(ang) * 1.6 + 5, Math.sin(ang) * 1.6 + 5, 3, s) - 0.5) * 0.5 * I.rough + (fbm2(dx * 0.012, dz * 0.012, 3, s + 3) - 0.5) * 0.35;
  let R = I.r * coast;
  if (I.crescent) { const c = Math.cos(ang - I.crescent); R *= 0.55 + 0.45 * sstep(-0.6, 0.4, c); }
  const t = dist / R;
  const land = sstep(1.08, 0.78, t);
  let h = SEABED * (1 - Math.exp(-Math.max(t - 0.96, 0) * R * 0.014));
  h += 2.7 * land - 1.25;
  // hills
  const inner = sstep(0.95, 0.2, t);
  if (I.type === 'rocky' || I.type === 'fort') {
    const rr = ridge2(dx * 0.02, dz * 0.02, 4, s);
    h += Math.pow(inner, 0.7) * I.peak * (0.35 + rr * 0.9);
    const cliff = sstep(1.0, 0.86, t);
    h += cliff * I.peak * 0.25 * (0.6 + fbm2(dx * 0.05, dz * 0.05, 2, s));
  } else if (I.type === 'volcanic') {
    const cone = Math.pow(sstep(1.0, 0.1, t), 1.6) * I.peak;
    const crater = sstep(0.18, 0.05, t) * I.peak * 0.35;
    h += cone - crater + ridge2(dx * 0.03, dz * 0.03, 3, s) * inner * 6;
  } else {
    const n = fbm2(dx * 0.011, dz * 0.011, 5, s);
    h += Math.pow(inner, 1.3) * I.peak * (0.45 + n * 0.9);
    h += (fbm2(dx * 0.06, dz * 0.06, 2, s + 9) - 0.5) * 1.2 * inner;
  }
  // flatten zones
  if (I.flats) for (const f of I.flats) {
    const d = Math.hypot(x - f.x, z - f.z);
    if (d < f.r + f.blend) { const w = sstep(f.r + f.blend, f.r, d); h = h + (f.h - h) * w; }
  }
  return h;
}

// ---------- splat weights ----------
function splatAt(I, x, z, h, slope) {
  let sand = 0, grass = 0, rock = 0, dirt = 0;
  const n = fbm2(x * 0.05, z * 0.05, 3, I.seed + 11);
  const beachTop = 1.6 + n * 1.2;
  if (I.type === 'volcanic') {
    rock = 0.5 + slope * 2; dirt = h < beachTop ? 0.3 : 0; sand = h < beachTop ? 1 : 0.1;
    return [sand * 0.6, 0, rock, dirt + 0.3, 1];
  }
  sand = sstep(beachTop + 0.6, beachTop - 0.4, h);
  grass = (1 - sand) * sstep(0.55, 0.3, slope);
  rock = sstep(0.38, 0.7, slope) + (I.type === 'rocky' || I.type === 'fort' ? (1 - sand) * 0.45 * (n > 0.45 ? 1 : 0.2) : 0);
  if (I.flats) for (const f of I.flats) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.r) dirt = Math.max(dirt, f.dirt ?? 0.8) * sstep(f.r, f.r * 0.6, d); }
  if (h < -0.5) { sand = 1; grass = 0; }
  dirt += (1 - sand) * sstep(0.55, 0.75, fbm2(x * 0.03, z * 0.03, 3, I.seed + 5)) * 0.5;
  return [sand, grass, rock, dirt, 0];
}

// ---------- mesh ----------
export function buildTerrainMesh(I, res, material) {
  const ext = I.r * 1.45;
  const n = res;
  const step = (ext * 2) / (n - 1);
  const pos = new Float32Array(n * n * 3), spl = new Float32Array(n * n * 4), ash = new Float32Array(n * n);
  const H = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = I.x - ext + i * step, z = I.z - ext + j * step;
    H[j * n + i] = islandHeight(I, x, z);
  }
  const idx = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i;
    const x = I.x - ext + i * step, z = I.z - ext + j * step;
    const h = H[k];
    const hx = H[j * n + Math.min(n - 1, i + 1)] - H[j * n + Math.max(0, i - 1)];
    const hz = H[Math.min(n - 1, j + 1) * n + i] - H[Math.max(0, j - 1) * n + i];
    const slope = Math.min(1, Math.hypot(hx, hz) / (2 * step));
    pos[k * 3] = x - I.x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z - I.z;
    const s = splatAt(I, x, z, h, slope);
    const sum = s[0] + s[1] + s[2] + s[3] + 1e-4;
    spl[k * 4] = s[0] / sum; spl[k * 4 + 1] = s[1] / sum; spl[k * 4 + 2] = s[2] / sum; spl[k * 4 + 3] = s[3] / sum;
    ash[k] = s[4];
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    // skip deep quads far underwater
    if (H[a] < SEABED + 2 && H[b] < SEABED + 2 && H[c] < SEABED + 2 && H[d] < SEABED + 2) continue;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSplat', new THREE.BufferAttribute(spl, 4));
  g.setAttribute('aAsh', new THREE.BufferAttribute(ash, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, material);
  m.position.set(I.x, 0, I.z);
  m.receiveShadow = true;
  m.castShadow = false;
  return m;
}

export function terrainMaterial(uniformsRef) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      tSand: { value: TEX.sand }, tGrass: { value: TEX.grass }, tRock: { value: TEX.rock }, tDirt: { value: TEX.dirt }, tAsh: { value: TEX.ash },
      tSandN: { value: TEX.sandN }, tRockN: { value: TEX.rockN }, tNoise: { value: TEX.noise },
      uTime: uniformsRef.uTime,
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSplat; attribute float aAsh; varying vec4 vSplat; varying float vAsh; varying vec3 vWPos; varying vec3 vWNrm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = aSplat; vAsh = aAsh; vWPos = (modelMatrix * vec4(position,1.0)).xyz; vWNrm = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D tSand, tGrass, tRock, tDirt, tAsh, tSandN, tRockN, tNoise; uniform float uTime;
        varying vec4 vSplat; varying float vAsh; varying vec3 vWPos; varying vec3 vWNrm;
        vec3 triRock(vec3 p, vec3 n, float sc){ vec3 w = pow(abs(n), vec3(4.0)); w /= dot(w, vec3(1.0)); return texture2D(tRock, p.zy*sc).rgb*w.x + texture2D(tRock, p.xz*sc).rgb*w.y + texture2D(tRock, p.xy*sc).rgb*w.z; }`)
      .replace('#include <map_fragment>', `
        vec2 wuv = vWPos.xz;
        float far = smoothstep(40.0, 160.0, length(vWPos - cameraPosition));
        vec3 cs = mix(texture2D(tSand, wuv * 0.22).rgb, texture2D(tSand, wuv * 0.031).rgb, 0.35 + far * 0.4);
        vec3 cg = mix(texture2D(tGrass, wuv * 0.18).rgb, texture2D(tGrass, wuv * 0.027).rgb, 0.4 + far * 0.4);
        vec3 cr = triRock(vWPos, vWNrm, 0.09);
        vec3 cd = texture2D(tDirt, wuv * 0.2).rgb;
        vec4 sp = vSplat;
        // break up blend edges with noise
        float bn = texture2D(tNoise, wuv * 0.02).r;
        float g0 = sp.y;
        sp.y = min(g0, g0 * smoothstep(0.2, 0.55, g0 + (bn - 0.5) * 0.5) * 1.3);
        sp.w += g0 - sp.y;
        sp /= max(sp.x + sp.y + sp.z + sp.w, 1e-3);
        vec3 albedo = cs * sp.x + cg * sp.y + cr * sp.z + cd * sp.w;
        if (vAsh > 0.5) albedo = mix(albedo, texture2D(tAsh, wuv * 0.15).rgb, 0.65 * (1.0 - sp.x));
        // wet sand near waterline
        float wet = 1.0 - smoothstep(0.2, 1.2, vWPos.y);
        albedo *= mix(1.0, 0.62, wet * sp.x);
        // underwater tint + caustics
        if (vWPos.y < 0.0) {
          float dpt = clamp(-vWPos.y / 14.0, 0.0, 1.0);
          vec2 cu = wuv * 0.12;
          float c1 = texture2D(tNoise, cu + vec2(uTime * 0.03, uTime * 0.02)).b;
          float c2 = texture2D(tNoise, cu * 1.3 - vec2(uTime * 0.025, -uTime * 0.03)).b;
          float caus = pow(min(c1, c2) * 1.6, 3.0) * (1.0 - dpt);
          albedo = mix(albedo, vec3(0.08, 0.32, 0.34), dpt * 0.75);
          albedo += vec3(0.5, 0.75, 0.7) * caus * 0.5;
        }
        diffuseColor.rgb *= albedo;
      `);
  };
  mat.customProgramCacheKey = () => 'terrain-v1';
  return mat;
}
