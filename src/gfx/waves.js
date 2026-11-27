// Shared Gerstner wave model (GPU shader + CPU buoyancy use identical math).
export const WORLD_SIZE = 6400; // metres, square centred on origin
export const G = 9.81;

const BASE_DIR = -0.55; // radians, prevailing swell direction
const DEF = [
  // wavelength, amplitude, dir offset (rad), steepness, phase
  [68, 0.62, 0.0, 0.55, 0.0],
  [47, 0.44, 0.45, 0.55, 1.3],
  [33, 0.33, -0.38, 0.6, 2.1],
  [21, 0.2, 0.9, 0.6, 4.2],
  [14, 0.13, -0.8, 0.6, 0.7],
  [9.2, 0.075, 0.25, 0.65, 3.3],
  [6.1, 0.045, -1.2, 0.6, 5.1],
  [4.0, 0.026, 1.4, 0.55, 2.6],
];
export const WAVES = DEF.map(([L, A, dOff, q, ph], i) => {
  const k = (2 * Math.PI) / L;
  const w = Math.sqrt(G * k);
  const a = BASE_DIR + dOff;
  const Q = q / (k * A * DEF.length);
  return { dx: Math.cos(a), dz: Math.sin(a), k, A, w, Q: Math.min(Q, 1.6), ph, L };
});

export const waveState = { scale: 1.0, time: 0, depthAt: null };

// fade factors must match shader
function ampFactor(x, z) {
  if (!waveState.depthAt) return waveState.scale;
  const d = waveState.depthAt(x, z);
  const s = Math.max(0, Math.min(1, (d - 0.5) / 13.5));
  return waveState.scale * (s * s * (3 - 2 * s));
}

// displacement of a grid point (x0,z0)
function displace(x0, z0, t, amp, out) {
  let dx = 0, dy = 0, dz = 0;
  for (let i = 0; i < WAVES.length; i++) {
    const W = WAVES[i];
    const f = W.k * (W.dx * x0 + W.dz * z0) - W.w * t + W.ph;
    const a = W.A * amp;
    const c = Math.cos(f), s = Math.sin(f);
    dx += W.Q * a * W.dx * c;
    dz += W.Q * a * W.dz * c;
    dy += a * s;
  }
  out[0] = x0 + dx; out[1] = dy; out[2] = z0 + dz;
  return out;
}

const tmp = [0, 0, 0];
// water surface height at world (x,z)
export function waterHeight(x, z, t = waveState.time) {
  const amp = ampFactor(x, z);
  if (amp < 1e-4) return 0;
  let px = x, pz = z;
  for (let it = 0; it < 3; it++) {
    displace(px, pz, t, amp, tmp);
    px -= tmp[0] - x; pz -= tmp[2] - z;
  }
  displace(px, pz, t, amp, tmp);
  return tmp[1];
}

// approximate surface normal + height (for floating debris orientation)
export function waterSample(x, z, t = waveState.time, out = { h: 0, nx: 0, ny: 1, nz: 0 }) {
  const e = 0.8;
  const h = waterHeight(x, z, t), hx = waterHeight(x + e, z, t), hz = waterHeight(x, z + e, t);
  let nx = -(hx - h) / e, nz = -(hz - h) / e, ny = 1;
  const l = Math.hypot(nx, ny, nz);
  out.h = h; out.nx = nx / l; out.ny = ny / l; out.nz = nz / l;
  return out;
}

// GLSL chunk with identical maths
export function wavesGLSL() {
  const dec = (v) => v.toFixed(6);
  let s = `
uniform float uTime;
uniform float uWaveScale;
vec3 gerstner(vec2 p, float amp, float distFade, out vec3 N, out float J) {
  vec3 d = vec3(0.0);
  N = vec3(0.0, 1.0, 0.0);
  J = 1.0;
  float f; float a; float c; float s;
`;
  WAVES.forEach((W, i) => {
    const smallFade = W.L < 12 ? 'distFade' : W.L < 30 ? 'mix(1.0, distFade, 0.5)' : '1.0';
    s += `
  f = ${dec(W.k)} * dot(vec2(${dec(W.dx)}, ${dec(W.dz)}), p) - ${dec(W.w)} * uTime + ${dec(W.ph)};
  a = ${dec(W.A)} * amp * ${smallFade};
  c = cos(f); s = sin(f);
  d.x += ${dec(W.Q)} * a * ${dec(W.dx)} * c;
  d.z += ${dec(W.Q)} * a * ${dec(W.dz)} * c;
  d.y += a * s;
  N.x -= ${dec(W.dx)} * ${dec(W.k)} * a * c;
  N.z -= ${dec(W.dz)} * ${dec(W.k)} * a * c;
  N.y -= ${dec(W.Q)} * ${dec(W.k)} * a * s;
  J -= ${dec(W.Q)} * ${dec(W.k)} * a * s;`;
  });
  s += `
  N = normalize(N);
  return d;
}
`;
  return s;
}
