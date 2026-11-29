// Procedural + keyframed animation for the pirate rig, with arm IK.
import * as THREE from '../../lib/three.module.min.js';

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const D = Math.PI / 180;
const ease = (t) => t * t * (3 - 2 * t);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const UPPER = new Set(['spine', 'chest', 'neck', 'head', 'clavL', 'upperArmL', 'forearmL', 'handL', 'clavR', 'upperArmR', 'forearmR', 'handR']);
const ARM_R = new Set(['clavR', 'upperArmR', 'forearmR', 'handR']);
const ARM_L = new Set(['clavL', 'upperArmL', 'forearmL', 'handL']);

// ---------- pose helpers ----------
// pose: { bone: [x,y,z] in degrees }, keys ending with 'L'/'R' can be given as 'X' (applied to L, mirrored to R)
function expand(p) {
  const o = {};
  for (const k in p) {
    if (k.endsWith('X')) {
      const b = k.slice(0, -1);
      o[b + 'L'] = p[k];
      o[b + 'R'] = [p[k][0], -p[k][1], -p[k][2]];
    } else o[k] = p[k];
  }
  return o;
}
const mir = (v) => [v[0], -v[1], -v[2]];

// ---------- action clips: arrays of [time, pose, grip?] ----------
// angles in degrees. Right hand holds weapons.
const CLIPS = {
  ready: { dur: 0.25, mask: 'upper', hold: true, keys: [[0, {}], [0.25, { upperArmR: [-28, 0, -12], forearmR: [-62, 0, 0], handR: [0, 0, 0] }]] },
  swing1: { dur: 0.55, mask: 'upper', keys: [
    [0, { upperArmR: [-30, 0, -72], forearmR: [-55, 0, 0], chest: [0, -30, 0], upperArmL: [-25, 0, 20], forearmL: [-40, 0, 0] }],
    [0.2, { upperArmR: [-88, 0, 28], forearmR: [-10, 0, 0], chest: [0, 32, 0], spine: [0, 10, 0], upperArmL: [5, 0, 30], forearmL: [-30, 0, 0] }],
    [0.55, { upperArmR: [-28, 0, -12], forearmR: [-62, 0, 0] }]] },
  swing2: { dur: 0.55, mask: 'upper', keys: [
    [0, { upperArmR: [-80, 0, 38], forearmR: [-75, 0, 0], chest: [0, 30, 0] }],
    [0.2, { upperArmR: [-45, 0, -82], forearmR: [-12, 0, 0], chest: [0, -32, 0], spine: [0, -12, 0] }],
    [0.55, { upperArmR: [-28, 0, -12], forearmR: [-62, 0, 0] }]] },
  swing3: { dur: 0.7, mask: 'upper', keys: [
    [0, { upperArmR: [-170, 0, -8], forearmR: [-50, 0, 0], chest: [-12, 0, 0], spine: [-8, 0, 0], upperArmL: [-60, 0, 10], forearmL: [-60, 0, 0] }],
    [0.25, { upperArmR: [-42, 0, 4], forearmR: [-12, 0, 0], chest: [22, 0, 0], spine: [12, 0, 0], upperArmL: [-20, 0, 20], forearmL: [-40, 0, 0] }],
    [0.7, { upperArmR: [-28, 0, -12], forearmR: [-62, 0, 0] }]] },
  lunge: { dur: 0.8, mask: 'full', keys: [
    [0, { upperArmR: [-60, 0, 30], forearmR: [-80, 0, 0], thighL: [-40, 0, 0], shinL: [50, 0, 0], thighR: [20, 0, 0], shinR: [20, 0, 0] }],
    [0.25, { upperArmR: [-88, 0, 8], forearmR: [-5, 0, 0], chest: [15, -10, 0], spine: [10, 0, 0], thighL: [-55, 0, 0], shinL: [60, 0, 0], footL: [0, 0, 0], thighR: [30, 0, 0], shinR: [10, 0, 0] }],
    [0.8, {}]] },
  block: { dur: 0.3, mask: 'upper', hold: true, keys: [[0, {}], [0.3, { upperArmR: [-60, 30, 50], forearmR: [-80, -40, 0], handR: [0, 0, -60], upperArmL: [-40, 0, -30], forearmL: [-80, 0, 0] }]] },
  aim: { dur: 0.2, mask: 'upper', hold: true, keys: [[0, {}], [0.2, { upperArmR: [-85, -10, 10], forearmR: [-5, 0, 0], handR: [0, 0, 0], head: [0, -10, 0], chest: [0, 20, 0], upperArmL: [-10, 0, -20], forearmL: [-40, 0, 0] }]] },
  fire: { dur: 0.35, mask: 'upper', keys: [[0, { upperArmR: [-85, -10, 10], forearmR: [-5, 0, 0], chest: [0, 20, 0] }], [0.06, { upperArmR: [-110, -10, 10], forearmR: [-25, 0, 0], chest: [-8, 20, 0] }], [0.35, { upperArmR: [-85, -10, 10], forearmR: [-5, 0, 0], chest: [0, 20, 0] }]] },
  dig: { dur: 1.0, mask: 'full', loop: true, keys: [
    [0, { upperArmR: [-70, 0, 10], forearmR: [-60, 0, 0], upperArmL: [-40, 0, -10], forearmL: [-80, 0, 0], spine: [20, 0, 0], chest: [10, 0, 0], thighX: [-20, 0, 0], shinX: [35, 0, 0], footX: [-12, 0, 0] }],
    [0.45, { upperArmR: [-20, 0, 10], forearmR: [-20, 0, 0], upperArmL: [-10, 0, -10], forearmL: [-60, 0, 0], spine: [40, 0, 0], chest: [15, 0, 0], thighX: [-35, 0, 0], shinX: [55, 0, 0], footX: [-18, 0, 0] }],
    [1.0, { upperArmR: [-70, 0, 10], forearmR: [-60, 0, 0], upperArmL: [-40, 0, -10], forearmL: [-80, 0, 0], spine: [20, 0, 0], chest: [10, 0, 0], thighX: [-20, 0, 0], shinX: [35, 0, 0], footX: [-12, 0, 0] }]] },
  carry: { dur: 0.3, mask: 'upper', hold: true, grip: 0.7, keys: [[0, {}], [0.3, { upperArmX: [-55, 0, 8], forearmX: [-55, 0, 0], handX: [0, 0, 10], spine: [-6, 0, 0] }]] },
  steer: { dur: 0.3, mask: 'upper', hold: true, grip: 0.9, keys: [[0, {}], [0.3, { upperArmX: [-60, 0, 10], forearmX: [-50, 0, 0], handX: [0, 0, 0] }]] },
  hammer: { dur: 0.5, mask: 'upper', loop: true, keys: [
    [0, { upperArmR: [-110, 0, 20], forearmR: [-100, 0, 0], upperArmL: [-60, 0, -10], forearmL: [-60, 0, 0], spine: [15, 0, 0] }],
    [0.18, { upperArmR: [-60, 0, 20], forearmR: [-30, 0, 0], upperArmL: [-60, 0, -10], forearmL: [-60, 0, 0], spine: [22, 0, 0] }],
    [0.5, { upperArmR: [-110, 0, 20], forearmR: [-100, 0, 0], upperArmL: [-60, 0, -10], forearmL: [-60, 0, 0], spine: [15, 0, 0] }]] },
  bucket: { dur: 0.9, mask: 'upper', keys: [
    [0, { upperArmX: [-30, 0, 10], forearmX: [-60, 0, 0], spine: [25, 0, 0] }],
    [0.4, { upperArmX: [-100, 0, 10], forearmX: [-40, 0, 0], spine: [-10, 0, 0] }],
    [0.9, {}]] },
  wave: { dur: 1.6, mask: 'upper', keys: [
    [0, {}], [0.25, { upperArmR: [-20, 0, 150], forearmR: [-40, 0, 0], handR: [0, 0, 20] }],
    [0.55, { upperArmR: [-20, 0, 150], forearmR: [-60, 0, 0], handR: [0, 0, -20] }],
    [0.85, { upperArmR: [-20, 0, 150], forearmR: [-30, 0, 0], handR: [0, 0, 20] }],
    [1.15, { upperArmR: [-20, 0, 150], forearmR: [-60, 0, 0], handR: [0, 0, -20] }], [1.6, {}]] },
  cheer: { dur: 1.4, mask: 'upper', keys: [[0, {}], [0.3, { upperArmX: [-10, 0, 160], forearmX: [-30, 0, 0], head: [-15, 0, 0] }], [0.7, { upperArmX: [-10, 0, 150], forearmX: [-50, 0, 0], head: [-10, 0, 0] }], [1.0, { upperArmX: [-10, 0, 160], forearmX: [-30, 0, 0], head: [-15, 0, 0] }], [1.4, {}]] },
  drink: { dur: 1.6, mask: 'upper', keys: [[0, {}], [0.4, { upperArmR: [-60, 0, 20], forearmR: [-120, 0, 0], head: [-35, 0, 0], neck: [-10, 0, 0] }], [1.2, { upperArmR: [-70, 0, 20], forearmR: [-125, 0, 0], head: [-40, 0, 0], neck: [-12, 0, 0] }], [1.6, {}]] },
  eat: { dur: 1.2, mask: 'upper', keys: [[0, {}], [0.3, { upperArmR: [-50, 0, 25], forearmR: [-125, 0, 0] }], [0.6, { upperArmR: [-55, 0, 25], forearmR: [-130, 0, 0], head: [8, 0, 0] }], [1.2, {}]] },
  hit: { dur: 0.4, mask: 'upper', keys: [[0, {}], [0.08, { spine: [-15, 10, 0], chest: [-10, 0, 0], head: [-20, 15, 0], upperArmX: [-30, 0, 30] }], [0.4, {}]] },
  death: { dur: 1.2, mask: 'full', hold: true, keys: [[0, {}], [0.3, { spine: [-20, 0, 0], head: [-30, 0, 0], thighX: [-30, 0, 0], shinX: [60, 0, 0], upperArmX: [-20, 0, 60] }], [1.2, { spine: [-10, 0, 0], head: [-10, 20, 0], thighX: [-80, 0, 0], shinX: [90, 0, 0], upperArmX: [10, 0, 70], forearmX: [-20, 0, 0] }]] },
  crossed: { dur: 0.5, mask: 'upper', hold: true, keys: [[0, {}], [0.5, { upperArmX: [-35, 0, -10], forearmX: [-100, 80, 0], handX: [0, 0, 0], head: [-4, 0, 0] }]] },
  lean: { dur: 0.5, mask: 'full', hold: true, keys: [[0, {}], [0.5, { upperArmL: [-20, 0, -5], forearmL: [-90, 60, 0], upperArmR: [-70, 0, 5], forearmR: [-40, 0, 0], hips: [0, 0, 4], thighL: [0, 0, -4], thighR: [-10, 0, 8] }]] },
  skelAttack: { dur: 0.9, mask: 'upper', keys: [
    [0, { upperArmX: [-150, 0, 15], forearmX: [-60, 0, 0], chest: [-15, 0, 0] }],
    [0.35, { upperArmX: [-160, 0, 15], forearmX: [-40, 0, 0], chest: [-20, 0, 0] }],
    [0.55, { upperArmX: [-40, 0, 15], forearmX: [-10, 0, 0], chest: [25, 0, 0], spine: [15, 0, 0] }],
    [0.9, {}]] },
  dance1: { dur: 2.0, mask: 'full', loop: true, keys: [
    [0, { upperArmX: [-10, 0, 80], forearmX: [-60, 0, 0], hips: [0, 0, 10], thighL: [-50, 0, 0], shinL: [80, 0, 0], head: [0, 20, 10] }],
    [0.5, { upperArmX: [-10, 0, 50], forearmX: [-100, 0, 0], hips: [0, 0, 0], head: [0, 0, 0] }],
    [1.0, { upperArmX: [-10, 0, 80], forearmX: [-60, 0, 0], hips: [0, 0, -10], thighR: [-50, 0, 0], shinR: [80, 0, 0], head: [0, -20, -10] }],
    [1.5, { upperArmX: [-10, 0, 50], forearmX: [-100, 0, 0], hips: [0, 0, 0] }],
    [2.0, { upperArmX: [-10, 0, 80], forearmX: [-60, 0, 0], hips: [0, 0, 10], thighL: [-50, 0, 0], shinL: [80, 0, 0], head: [0, 20, 10] }]] },
  dance2: { dur: 1.2, mask: 'full', loop: true, keys: [
    [0, { upperArmL: [-90, 0, 20], forearmL: [-90, 0, 0], upperArmR: [0, 0, 30], forearmR: [-20, 0, 0], spine: [0, 25, 0], thighX: [-15, 0, 0], shinX: [30, 0, 0] }],
    [0.3, { upperArmL: [-60, 0, 20], forearmL: [-120, 0, 0], upperArmR: [-30, 0, 30], spine: [0, 0, 0], thighX: [-35, 0, 0], shinX: [60, 0, 0] }],
    [0.6, { upperArmR: [-90, 0, 20], forearmR: [-90, 0, 0], upperArmL: [0, 0, 30], forearmL: [-20, 0, 0], spine: [0, -25, 0], thighX: [-15, 0, 0], shinX: [30, 0, 0] }],
    [0.9, { upperArmR: [-60, 0, 20], forearmR: [-120, 0, 0], upperArmL: [-30, 0, 30], spine: [0, 0, 0], thighX: [-35, 0, 0], shinX: [60, 0, 0] }],
    [1.2, { upperArmL: [-90, 0, 20], forearmL: [-90, 0, 0], upperArmR: [0, 0, 30], forearmR: [-20, 0, 0], spine: [0, 25, 0], thighX: [-15, 0, 0], shinX: [30, 0, 0] }]] },
  jig: { dur: 0.8, mask: 'full', loop: true, keys: [
    [0, { upperArmX: [-20, 0, 25], forearmX: [-110, 0, 0], thighL: [-60, 0, 0], shinL: [100, 0, 0], footL: [30, 0, 0], hips: [0, 10, 0] }],
    [0.2, { upperArmX: [-20, 0, 35], forearmX: [-100, 0, 0], hips: [0, 0, 0] }],
    [0.4, { upperArmX: [-20, 0, 25], forearmX: [-110, 0, 0], thighR: [-60, 0, 0], shinR: [100, 0, 0], footR: [30, 0, 0], hips: [0, -10, 0] }],
    [0.6, { upperArmX: [-20, 0, 35], forearmX: [-100, 0, 0], hips: [0, 0, 0] }],
    [0.8, { upperArmX: [-20, 0, 25], forearmX: [-110, 0, 0], thighL: [-60, 0, 0], shinL: [100, 0, 0], footL: [30, 0, 0], hips: [0, 10, 0] }]] },
  sit: { dur: 0.5, mask: 'full', hold: true, keys: [[0, {}], [0.5, { thighX: [-90, 0, 4], shinX: [90, 0, 0], spine: [8, 0, 0], upperArmX: [-30, 0, 0], forearmX: [-50, 0, 0] }]] },
  climb: { dur: 0.9, mask: 'full', loop: true, keys: [
    [0, { upperArmL: [-150, 0, 10], forearmL: [-30, 0, 0], upperArmR: [-100, 0, 10], forearmR: [-60, 0, 0], thighL: [-60, 0, 0], shinL: [80, 0, 0], thighR: [-20, 0, 0], shinR: [30, 0, 0] }],
    [0.45, { upperArmR: [-150, 0, 10], forearmR: [-30, 0, 0], upperArmL: [-100, 0, 10], forearmL: [-60, 0, 0], thighR: [-60, 0, 0], shinR: [80, 0, 0], thighL: [-20, 0, 0], shinL: [30, 0, 0] }],
    [0.9, { upperArmL: [-150, 0, 10], forearmL: [-30, 0, 0], upperArmR: [-100, 0, 10], forearmR: [-60, 0, 0], thighL: [-60, 0, 0], shinL: [80, 0, 0], thighR: [-20, 0, 0], shinR: [30, 0, 0] }]] },
  cannon: { dur: 0.4, mask: 'full', hold: true, grip: 0.8, keys: [[0, {}], [0.4, { upperArmX: [-50, 0, 15], forearmX: [-40, 0, 0], spine: [20, 0, 0], thighL: [-30, 0, 0], shinL: [40, 0, 0], thighR: [15, 0, 0], shinR: [20, 0, 0] }]] },
};
for (const k in CLIPS) CLIPS[k].keys = CLIPS[k].keys.map(([t, p]) => [t, expand(p)]);
export const CLIP_NAMES = Object.keys(CLIPS);

export class Animator {
  constructor(char) {
    this.c = char;
    this.b = char.bones;
    this.meta = char.meta;
    this.t = 0;
    this.phase = 0;
    this.speed = 0; this.speedS = 0;
    this.moving = false;
    this.state = 'ground'; // ground | air | swim
    this.actions = []; // {clip, t, w, fade}
    this.look = { yaw: 0, pitch: 0 };
    this.gripL = 0.25; this.gripR = 0.25;
    this.blink = 0; this.nextBlink = 2 + Math.random() * 3;
    this.lean = 0;
    this.drunk = 0;
    this.hipsRest = char.rest.hips.clone();
    const A = this.meta;
    this.legLen = (A.shoulderY || 1.4) * 0.65;
    this.heavy = ['hefty', 'stout', 'matron'].includes(A.arch) ? 1 : A.arch === 'brawny' ? 0.5 : 0;
    this.boneList = Object.keys(this.b);
    this.pose = {};
    this.ik = null;
    this.layerOverride = null;
    this.curl = {};
    for (const S of ['L', 'R']) {
      const ax = A.curl[S];
      this.curl[S] = new THREE.Vector3(ax[0], ax[1], ax[2]).normalize();
    }
  }
  setLoco(speed, moving, state = 'ground') { this.speed = speed; this.moving = moving; this.state = state; }
  play(name, opts = {}) {
    const clip = CLIPS[name];
    if (!clip) return;
    if (!opts.restart) {
      const ex = this.actions.find((a) => a.name === name && !a.out);
      if (ex) { if (opts.loop !== undefined) ex.loop = opts.loop; return ex; }
    }
    for (const a of this.actions) if (!opts.layer || a.layer === opts.layer) { if (!a.out) { a.out = true; } }
    const act = { name, clip, t: 0, w: 0, fadeIn: opts.fade ?? 0.12, loop: opts.loop ?? clip.loop, hold: opts.hold ?? clip.hold, speed: opts.speed || 1, out: false, mask: opts.mask || clip.mask, grip: clip.grip, layer: opts.layer };
    this.actions.push(act);
    return act;
  }
  stop(name, fade = 0.2) { for (const a of this.actions) if (!name || a.name === name) { a.out = true; a.fadeOut = fade; } }
  isPlaying(name) { return this.actions.some((a) => a.name === name && !a.out); }

  _sampleClip(a) {
    const keys = a.clip.keys;
    let t = a.t;
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 0; i < keys.length - 1; i++) {
      const [t0, p0] = keys[i], [t1, p1] = keys[i + 1];
      if (t >= t0 && t <= t1) {
        const u = ease((t - t0) / (t1 - t0 || 1));
        const out = {};
        const names = new Set([...Object.keys(p0), ...Object.keys(p1)]);
        for (const n of names) {
          const a0 = p0[n] || [0, 0, 0], a1 = p1[n] || [0, 0, 0];
          out[n] = [a0[0] + (a1[0] - a0[0]) * u, a0[1] + (a1[1] - a0[1]) * u, a0[2] + (a1[2] - a0[2]) * u];
        }
        return out;
      }
    }
    return keys[keys.length - 1][1];
  }

  update(dt) {
    this.t += dt;
    const b = this.b;
    const P = {}; // degrees
    const set = (n, x, y, z) => { P[n] = [x, y, z]; };
    const add = (n, x, y, z) => { const p = P[n] || (P[n] = [0, 0, 0]); p[0] += x; p[1] += y; p[2] += z; };
    this.speedS += (this.speed * (this.moving ? 1 : 0) - this.speedS) * Math.min(1, dt * 8);
    const sp = this.speedS;
    const heavy = this.heavy;
    let hipsY = 0, hipsZ = 0, hipsX = 0;
    const t = this.t;
    // breathing / idle
    const br = Math.sin(t * 1.7);
    add('chest', br * 1.2, 0, 0); add('neck', -br * 0.6, 0, 0);
    add('upperArmL', 0, 0, -3 + br * 0.8 + heavy * 6); add('upperArmR', 0, 0, 3 - br * 0.8 - heavy * 6);
    add('forearmL', -10, 0, 0); add('forearmR', -10, 0, 0);
    if (this.state === 'swim') {
      const s = Math.min(1, sp / 3);
      this.phase += dt * (2.2 + s * 2.5);
      const ph = this.phase;
      add('hips', -10 - 60 * s, 0, 0);
      add('spine', 10 + 15 * s, 0, 0);
      add('head', -10 - 30 * s, 0, 0);
      // breaststroke arms + frog kick
      const a = Math.sin(ph), c = Math.cos(ph);
      add('upperArmL', -60 - 40 * s + c * 30, 0, 30 + a * 40 * s);
      add('upperArmR', -60 - 40 * s + c * 30, 0, -30 - a * 40 * s);
      add('forearmL', -40 - a * 30, 0, 0); add('forearmR', -40 - a * 30, 0, 0);
      add('thighL', -20 + a * 25, 0, 12 + c * 10); add('thighR', -20 - a * 25, 0, -12 - c * 10);
      add('shinL', 40 + c * 30, 0, 0); add('shinR', 40 - c * 30, 0, 0);
      hipsY = Math.sin(ph * 2) * 0.02;
    } else if (this.state === 'air') {
      add('thighL', -45, 0, 6); add('thighR', -25, 0, -6); add('shinL', 70, 0, 0); add('shinR', 40, 0, 0);
      add('upperArmL', -30, 0, 35); add('upperArmR', -20, 0, -35); add('forearmL', -40, 0, 0); add('forearmR', -40, 0, 0);
      add('footL', 20, 0, 0); add('footR', 15, 0, 0);
    } else {
      // walk / run cycle
      const run = clamp((sp - 2.6) / 2.4, 0, 1);
      const walk = clamp(sp / 1.4, 0, 1);
      const stride = (0.62 + run * 0.5) * (this.legLen / 0.62) * (1 - heavy * 0.12);
      this.phase += dt * (sp / stride) * Math.PI;
      const ph = this.phase;
      const amp = walk * (1 - heavy * 0.25);
      for (const [S, off] of [['L', 0], ['R', Math.PI]]) {
        const lp = ph + off;
        const s = Math.sin(lp), c = Math.cos(lp);
        const th = -s * (26 + run * 24) * amp;
        const sh = (6 + Math.max(0, c) * (42 + run * 55) + Math.max(0, -s) * 8 * (1 - run)) * amp;
        add('thigh' + S, th, 0, 0);
        add('shin' + S, sh, 0, 0);
        add('foot' + S, (-(th + sh) * 0.55 + Math.max(0, -s) * 18 * amp - Math.max(0, s) * 8 * amp), 0, 0);
        const arm = s * (24 + run * 20) * amp;
        add('upperArm' + S, arm * (1 - heavy * 0.3), 0, 0);
        add('forearm' + S, -(10 + Math.max(0, -s) * 18 * amp + run * 70), 0, 0);
      }
      const sn = Math.sin(ph);
      add('hips', run * 8 * walk, sn * (8 + heavy * 6) * amp, Math.cos(ph) * (3 + heavy * 6) * amp);
      add('spine', run * 10, -sn * 5 * amp, 0);
      add('chest', 0, -sn * 7 * amp, -Math.cos(ph) * heavy * 3 * amp);
      add('neck', -run * 8, sn * 3 * amp, 0);
      add('head', -run * 6, sn * 4 * amp, 0);
      hipsY = -Math.abs(Math.sin(ph)) * 0.03 * walk * (1 + run) + walk * 0.012 - run * 0.02;
      if (!this.moving || sp < 0.05) {
        // subtle idle weight shift
        const ws = Math.sin(t * 0.45);
        add('hips', 0, 0, ws * 2);
        add('thighL', 0, 0, -ws * 2); add('thighR', 0, 0, -ws * 2);
        hipsZ = ws * 0.008;
      }
    }
    // look (head/neck/chest share)
    const ly = clamp(this.look.yaw, -1.3, 1.3), lpch = clamp(this.look.pitch, -1.2, 1.2);
    add('chest', -lpch / D * 0.25, ly / D * 0.3, 0);
    add('neck', -lpch / D * 0.3, ly / D * 0.3, 0);
    add('head', -lpch / D * 0.45, ly / D * 0.4, 0);
    // drunk sway
    if (this.drunk > 0) { add('spine', 0, 0, Math.sin(t * 1.3) * 6 * this.drunk); add('head', 0, 0, Math.sin(t * 1.1 + 1) * 10 * this.drunk); }

    // ---- actions ----
    let gripL = 0.25, gripR = this.holding ? 0.95 : 0.25;
    for (const a of this.actions) {
      a.t += dt * a.speed;
      const dur = a.clip.dur;
      if (a.loop) { if (a.t > dur) a.t %= dur; }
      else if (a.t >= dur) { a.t = dur; if (!a.hold) a.out = true; }
      if (a.out) a.w -= dt / (a.fadeOut || 0.18); else a.w += dt / a.fadeIn;
      a.w = clamp(a.w, 0, 1);
    }
    this.actions = this.actions.filter((a) => !(a.out && a.w <= 0));
    for (const a of this.actions) {
      const pose = this._sampleClip(a);
      const w = ease(a.w);
      const mask = a.mask;
      for (const n in pose) {
        if (mask === 'upper' && !UPPER.has(n)) continue;
        if (mask === 'armR' && !ARM_R.has(n)) continue;
        const v = pose[n];
        const cur = P[n] || [0, 0, 0];
        // upper-body actions override arm motion but add to spine
        const additive = n === 'spine' || n === 'chest' || n === 'hips' || n === 'head' || n === 'neck';
        if (additive) P[n] = [cur[0] + v[0] * w, cur[1] + v[1] * w, cur[2] + v[2] * w];
        else P[n] = [cur[0] + (v[0] - cur[0]) * w, cur[1] + (v[1] - cur[1]) * w, cur[2] + (v[2] - cur[2]) * w];
      }
      if (a.clip.grip) { gripL += (a.clip.grip - gripL) * w; gripR += (a.clip.grip - gripR) * w; }
    }
    if (this.gripOverride) { gripL = this.gripOverride[0] ?? gripL; gripR = this.gripOverride[1] ?? gripR; }

    // ---- apply ----
    for (const n of this.boneList) {
      const bone = b[n];
      if (!bone || n.startsWith('eye') || n.startsWith('lid') || /^(thumb|index|middle|ring|pinky)/.test(n)) continue;
      const p = P[n];
      if (p) bone.quaternion.setFromEuler(_e.set(p[0] * D, p[1] * D, p[2] * D, 'XYZ'));
      else bone.quaternion.identity();
    }
    b.hips.position.copy(this.hipsRest);
    b.hips.position.y += hipsY;
    b.hips.position.x += hipsZ;
    // fingers
    this._fingers('L', gripL);
    this._fingers('R', gripR);
    // blink
    this.nextBlink -= dt;
    if (this.nextBlink < 0) { this.blink = 0.16; this.nextBlink = 2 + Math.random() * 4; }
    if (this.blink > 0) this.blink -= dt;
    const bl = this.blink > 0 ? Math.sin((this.blink / 0.16) * Math.PI) : 0;
    const lidA = (bl * 60 + (this.drunk || 0) * 25) * D;
    if (b.lidL) { b.lidL.quaternion.setFromAxisAngle(_v1.set(1, 0, 0), lidA); b.lidR.quaternion.copy(b.lidL.quaternion); }
    if (b.eyeL) {
      _e.set(-lpch * 0.25, ly * 0.25, 0);
      b.eyeL.quaternion.setFromEuler(_e); b.eyeR.quaternion.copy(b.eyeL.quaternion);
    }
    if (this.ik) this._applyIK();
  }

  _fingers(S, grip) {
    const b = this.b;
    const ax = this.curl[S];
    const fingers = ['index', 'middle', 'ring', 'pinky'];
    for (let i = 0; i < 4; i++) {
      const f = fingers[i];
      const g = grip * (1 + i * 0.05);
      b[f + '1' + S].quaternion.setFromAxisAngle(ax, g * 1.25);
      b[f + '2' + S].quaternion.setFromAxisAngle(ax, g * 1.45);
    }
    b['thumb1' + S].quaternion.setFromAxisAngle(ax, grip * 0.35);
    b['thumb2' + S].quaternion.setFromAxisAngle(ax, grip * 0.75);
  }

  // ---------- IK ----------
  // targets: { L: {pos: Vector3 (world), pole: Vector3 (world dir), quat?: Quaternion (world)}, R: ... }
  setIK(targets) { this.ik = targets; }
  _applyIK() {
    const root = this.c.root;
    root.updateMatrixWorld(true);
    for (const S of ['L', 'R']) {
      const tg = this.ik[S];
      if (!tg) continue;
      solveTwoBone(this.b['upperArm' + S], this.b['forearm' + S], this.b['hand' + S], tg.pos, tg.pole, tg.quat, tg.w ?? 1);
    }
  }
}

const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _pq = new THREE.Quaternion();
const _S = new THREE.Vector3(), _E = new THREE.Vector3(), _W = new THREE.Vector3(), _T = new THREE.Vector3(), _DIR = new THREE.Vector3();
function rotateBoneWorld(bone, qWorld) {
  // apply world-space rotation qWorld to bone (pre-multiply in world space)
  bone.parent.getWorldQuaternion(_pq);
  bone.getWorldQuaternion(_qa);
  _qb.copy(qWorld).multiply(_qa); // new world rotation
  bone.quaternion.copy(_pq.invert().multiply(_qb));
  bone.updateMatrixWorld(true);
}
export function solveTwoBone(upper, fore, hand, target, pole, handQuat, w = 1) {
  upper.getWorldPosition(_S); fore.getWorldPosition(_E); hand.getWorldPosition(_W);
  const l1 = _S.distanceTo(_E), l2 = _E.distanceTo(_W);
  _T.copy(target);
  const toT = _v1.subVectors(_T, _S);
  let d = toT.length();
  d = clamp(d, Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.999);
  const dir = _DIR.copy(toT).normalize();
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  const pp = _v2.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
  const Enew = _v3.copy(_S).addScaledVector(dir, l1 * cosA).addScaledVector(pp, l1 * sinA);
  // rotate upper arm
  const from = _v4.subVectors(_E, _S).normalize();
  const to = _v2.subVectors(Enew, _S).normalize();
  _q.setFromUnitVectors(from, to);
  if (w < 1) _q.slerp(_q2.identity(), 1 - w);
  rotateBoneWorld(upper, _q);
  // forearm
  fore.getWorldPosition(_E); hand.getWorldPosition(_W);
  const tgt = _v1.copy(_S).addScaledVector(dir, d);
  const f2 = _v4.subVectors(_W, _E).normalize();
  const t2 = _v2.subVectors(tgt, _E).normalize();
  _q.setFromUnitVectors(f2, t2);
  if (w < 1) _q.slerp(_q2.identity(), 1 - w);
  rotateBoneWorld(fore, _q);
  if (handQuat) {
    fore.getWorldQuaternion(_pq);
    hand.quaternion.copy(_pq.invert().multiply(handQuat));
    hand.updateMatrixWorld(true);
  }
}
