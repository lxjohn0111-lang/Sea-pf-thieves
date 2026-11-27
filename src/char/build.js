// Procedural pirate anatomy. Builds a bone layout + a global list of SDF primitives
// (body, head, hands, feet, hair, clothing details) from a character spec.
import { V, rcone, ell, sphere, box, torus, region, basisY, eulerBasis, OP_ADD, OP_SUB, OP_CLIP, OP_KEEP, coneT, vnoise, fbm, primDist } from './sdf.js';

const D2R = Math.PI / 180;

export const ARCH = {
  wiry:   { height: 1.70, leg: 0.95, torso: 0.98, chestW: 0.86, chestD: 0.9, shoulderW: 0.9, hipW: 0.9, waist: 0.82, belly: 0.0, muscle: 0.35, fat: 0.0, neck: 0.82, neckLen: 1.15, head: 1.08, hand: 1.38, foot: 1.18, arm: 1.12, hunch: 0.75, spread: 1.0, limb: 0.72 },
  lean:   { height: 1.80, leg: 1.0, torso: 1.0, chestW: 1.0, chestD: 1.0, shoulderW: 1.0, hipW: 1.0, waist: 0.95, belly: 0.12, muscle: 0.55, fat: 0.1, neck: 1.0, neckLen: 1.0, head: 1.0, hand: 1.24, foot: 1.12, arm: 1.0, hunch: 0.12, spread: 1.0, limb: 1.0 },
  brawny: { height: 1.93, leg: 0.94, torso: 1.06, chestW: 1.32, chestD: 1.25, shoulderW: 1.36, hipW: 1.08, waist: 1.15, belly: 0.45, muscle: 1.0, fat: 0.3, neck: 1.5, neckLen: 0.8, head: 0.94, hand: 1.42, foot: 1.22, arm: 1.04, hunch: 0.2, spread: 1.35, limb: 1.5 },
  stout:  { height: 1.64, leg: 0.84, torso: 1.0, chestW: 1.22, chestD: 1.15, shoulderW: 1.18, hipW: 1.15, waist: 1.2, belly: 0.75, muscle: 0.55, fat: 0.55, neck: 1.35, neckLen: 0.75, head: 1.05, hand: 1.32, foot: 1.18, arm: 0.93, hunch: 0.1, spread: 1.3, limb: 1.32 },
  hefty:  { height: 1.86, leg: 0.88, torso: 1.04, chestW: 1.38, chestD: 1.35, shoulderW: 1.25, hipW: 1.28, waist: 1.45, belly: 1.0, muscle: 0.4, fat: 1.0, neck: 1.55, neckLen: 0.7, head: 1.0, hand: 1.38, foot: 1.22, arm: 0.98, hunch: 0.25, spread: 1.55, limb: 1.62 },
  lanky:  { height: 1.98, leg: 1.1, torso: 1.02, chestW: 0.9, chestD: 0.9, shoulderW: 0.96, hipW: 0.92, waist: 0.85, belly: 0.05, muscle: 0.3, fat: 0.0, neck: 0.95, neckLen: 1.25, head: 1.0, hand: 1.3, foot: 1.16, arm: 1.12, hunch: 0.4, spread: 0.95, limb: 0.82 },
  old:    { height: 1.73, leg: 0.97, torso: 0.98, chestW: 0.94, chestD: 0.95, shoulderW: 0.93, hipW: 0.95, waist: 0.95, belly: 0.3, muscle: 0.28, fat: 0.15, neck: 0.9, neckLen: 1.0, head: 1.03, hand: 1.26, foot: 1.12, arm: 1.03, hunch: 0.5, spread: 1.0, limb: 0.86 },
  lass:   { height: 1.70, leg: 1.03, torso: 0.96, chestW: 0.9, chestD: 0.95, shoulderW: 0.86, hipW: 1.12, waist: 0.8, belly: 0.05, muscle: 0.35, fat: 0.25, neck: 0.82, neckLen: 1.05, head: 0.98, hand: 1.1, foot: 1.0, arm: 0.97, hunch: 0.0, spread: 1.02, limb: 0.86, female: 1, bust: 1.0 },
  amazon: { height: 1.87, leg: 1.05, torso: 1.0, chestW: 1.05, chestD: 1.0, shoulderW: 1.06, hipW: 1.12, waist: 0.9, belly: 0.05, muscle: 0.85, fat: 0.2, neck: 1.0, neckLen: 1.0, head: 0.95, hand: 1.16, foot: 1.06, arm: 1.02, hunch: 0.0, spread: 1.12, limb: 1.12, female: 1, bust: 1.0 },
  matron: { height: 1.66, leg: 0.9, torso: 1.0, chestW: 1.15, chestD: 1.1, shoulderW: 1.0, hipW: 1.3, waist: 1.25, belly: 0.6, muscle: 0.3, fat: 0.8, neck: 1.1, neckLen: 0.85, head: 1.02, hand: 1.14, foot: 1.05, arm: 0.97, hunch: 0.15, spread: 1.35, limb: 1.32, female: 1, bust: 1.25 },
};

export const BONES = ['hips', 'spine', 'chest', 'neck', 'head',
  'clavL', 'upperArmL', 'forearmL', 'handL', 'clavR', 'upperArmR', 'forearmR', 'handR',
  'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR',
  'thumb1L', 'thumb2L', 'index1L', 'index2L', 'middle1L', 'middle2L', 'ring1L', 'ring2L', 'pinky1L', 'pinky2L',
  'thumb1R', 'thumb2R', 'index1R', 'index2R', 'middle1R', 'middle2R', 'ring1R', 'ring2R', 'pinky1R', 'pinky2R',
  'eyeL', 'eyeR', 'lidL', 'lidR', 'jaw'];
const PARENT = {
  hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', jaw: 'head',
  clavL: 'chest', upperArmL: 'clavL', forearmL: 'upperArmL', handL: 'forearmL',
  clavR: 'chest', upperArmR: 'clavR', forearmR: 'upperArmR', handR: 'forearmR',
  thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR',
  eyeL: 'head', eyeR: 'head', lidL: 'head', lidR: 'head',
};
for (const s of ['L', 'R']) for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) { PARENT[f + '1' + s] = 'hand' + s; PARENT[f + '2' + s] = f + '1' + s; }
export const BI = Object.fromEntries(BONES.map((b, i) => [b, i]));

function hexToLin(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  const c = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  return c.map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
}
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mulc = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

// ---------------------------------------------------------------------------
export function buildCharacter(spec) {
  const A = Object.assign({}, ARCH[spec.body?.arch || 'lean'], spec.body || {});
  const bony = spec.kind === 'skeleton';
  const female = !!A.female;
  const s = A.height / 1.8;
  const L = A.leg, T = A.torso;
  const hunch = A.hunch;
  // --- joints ---
  const ankleY = 0.085 * s;
  const kneeY = ankleY + 0.415 * L * s;
  const hipJY = kneeY + 0.43 * L * s;
  const hipsY = hipJY + 0.05 * s;
  const spineY = hipsY + 0.13 * s * T;
  const chestY = hipsY + 0.30 * s * T;
  const shoulderY = hipsY + 0.455 * s * T - hunch * 0.025;
  const neckY = shoulderY + 0.035 * s - hunch * 0.01;
  const headY = neckY + 0.095 * s * A.neckLen - hunch * 0.03;
  const hs = A.head * Math.pow(s, 0.35);
  const headC = [0, headY + 0.085 * hs, 0.025 + hunch * 0.12];
  const chestZ = -0.005 + hunch * 0.02, shZ = -0.012 + hunch * 0.055, neckZ = 0.0 + hunch * 0.085, headPZ = 0.012 + hunch * 0.11;
  const hipJX = 0.093 * s * A.hipW + A.fat * 0.018;
  const shoulderX = 0.182 * s * A.shoulderW;
  const alpha = (12 + (A.spread - 1) * 22 + A.belly * 4) * D2R;
  const upperLen = 0.285 * s * A.arm, foreLen = 0.262 * s * A.arm;
  const J = {};
  J.hips = [0, hipsY, 0];
  J.spine = [0, spineY, -0.005];
  J.chest = [0, chestY, chestZ];
  J.neck = [0, neckY, neckZ];
  J.head = [0, headY, headPZ];
  J.jaw = [0, headC[1] - 0.035 * hs, headC[2] + 0.0];
  const side = (S) => (S === 'L' ? 1 : -1);
  const arms = {};
  for (const S of ['L', 'R']) {
    const sx = side(S);
    const sh = [sx * shoulderX, shoulderY, shZ];
    const elbow = V.add(sh, V.mul(V.norm([sx * Math.sin(alpha), -Math.cos(alpha), -0.07]), upperLen));
    const wrist = V.add(elbow, V.mul(V.norm([sx * Math.sin(alpha * 0.75), -Math.cos(alpha * 0.75), 0.16]), foreLen));
    J['clav' + S] = [sx * 0.03, shoulderY - 0.005, shZ + 0.02];
    J['upperArm' + S] = sh; J['forearm' + S] = elbow; J['hand' + S] = wrist;
    const hipJ = [sx * hipJX, hipJY, 0];
    const knee = [sx * (hipJX + 0.004 + A.fat * 0.012 + (A.bow || 0) * 0.03), kneeY, 0.014];
    const ankle = [sx * (hipJX + 0.008 + A.fat * 0.01), ankleY, -0.014];
    J['thigh' + S] = hipJ; J['shin' + S] = knee; J['foot' + S] = ankle;
    arms[S] = { sh, elbow, wrist, hipJ, knee, ankle };
  }
  // eyes
  const eyeS = (spec.face?.eyeS || 1) * (female ? 1.08 : 1);
  const eyeR = 0.0145 * hs * eyeS;
  const eyeSep = 0.033 * hs;
  const eyeC = { L: V.add(headC, [eyeSep, 0.006 * hs, 0.074 * hs]), R: V.add(headC, [-eyeSep, 0.006 * hs, 0.074 * hs]) };
  J.eyeL = eyeC.L; J.eyeR = eyeC.R; J.lidL = eyeC.L; J.lidR = eyeC.R;

  const prims = [];
  const P = (p) => { prims.push(p); return p; };
  const fat = A.fat, mus = A.muscle, bel = A.belly;
  const skinCol = hexToLin(spec.skin || '#c99372');

  // ======================= TORSO =======================
  if (!bony) {
    const torsoW = 1 + fat * 0.15;
    P(ell([0, hipsY - 0.025, -0.008], [0.152 * s * A.hipW + fat * 0.03, 0.105 * s, 0.108 * s + fat * 0.02], { bone: BI.hips, part: 'pelvis', k: 0.05, sig: 0.02 }));
    for (const sx of [1, -1]) P(ell([sx * 0.07 * s * A.hipW, hipsY - 0.065 * s, -0.062 * s - fat * 0.01], [0.082 * s + fat * 0.012, 0.09 * s, 0.072 * s + fat * 0.015], { bone: BI.hips, part: 'pelvis', k: 0.05, sig: 0.02 }));
    P(ell([0, spineY, 0.0], [0.13 * s * A.waist * torsoW, 0.13 * s, 0.098 * s + fat * 0.02], { bone: BI.spine, part: 'belly', k: 0.06, sig: 0.025 }));
    if (bel > 0.05) P(ell([0, spineY - 0.015 * s - bel * 0.02, 0.035 + bel * 0.06], [0.115 * s + bel * 0.075, 0.11 * s + bel * 0.05, 0.075 * s + bel * 0.085], { bone: BI.spine, part: 'belly', k: 0.07, sig: 0.03 }));
    // ribcage + chest
    P(ell([0, chestY + 0.02 * s, chestZ], [0.148 * s * A.chestW, 0.165 * s, 0.112 * s * A.chestD], { bone: BI.chest, part: 'chest', k: 0.07, sig: 0.025 }));
    P(ell([0, shoulderY - 0.055 * s, shZ - 0.01], [0.165 * s * A.shoulderW, 0.075 * s, 0.095 * s * A.chestD], { bone: BI.chest, part: 'chest', k: 0.05, sig: 0.02 }));
    P(ell([0, chestY + 0.06 * s, chestZ - 0.055 * s * A.chestD], [0.152 * s * A.shoulderW, 0.13 * s, 0.065 * s], { bone: BI.chest, part: 'chest', k: 0.05, sig: 0.02 }));
    if (female) {
      const bu = A.bust || 1;
      for (const sx of [1, -1]) P(ell([sx * 0.062 * s, chestY + 0.035 * s, chestZ + 0.085 * s * A.chestD], [0.062 * s * bu, 0.058 * s * bu, 0.05 * s * bu], { bone: BI.chest, part: 'chest', k: 0.035, sig: 0.02 }, eulerBasis(0.25, sx * 0.25, 0)));
    } else {
      for (const sx of [1, -1]) P(ell([sx * 0.07 * s * A.chestW, chestY + 0.065 * s, chestZ + 0.072 * s * A.chestD + mus * 0.012], [0.078 * s * A.chestW, 0.058 * s, 0.04 * s + mus * 0.018 + fat * 0.012], { bone: BI.chest, part: 'chest', k: 0.04, sig: 0.02 }, eulerBasis(0.1, sx * 0.3, 0)));
    }
    if (mus > 0.5 && bel < 0.5 && !female) {
      for (let r = 0; r < 3; r++) for (const sx of [1, -1]) P(ell([sx * 0.028 * s, spineY + 0.075 * s - r * 0.055 * s, 0.087 * s + fat * 0.02], [0.027 * s, 0.022 * s, 0.014 * s], { bone: BI.spine, part: 'belly', k: 0.025, sig: 0.02 }));
    }
    // trapezius slopes
    for (const S of ['L', 'R']) {
      const sx = side(S);
      P(rcone([0, neckY - 0.015, neckZ - 0.03], [sx * shoulderX * 0.85, shoulderY + 0.01, shZ - 0.01], 0.045 * s * A.neck, 0.04 * s, { bone: BI.chest, part: 'chest', k: 0.05, sig: 0.02 }));
    }
    // neck
    P(rcone([0, shoulderY - 0.05, neckZ - 0.012], [0, headY + 0.03, headPZ + 0.01], 0.056 * s * A.neck, 0.047 * Math.pow(A.neck, 0.6) * hs, { bone: BI.neck, part: 'neck', k: 0.05, sig: 0.02 }));
    if (!female) P(ell([0, (neckY + headY) * 0.5 - 0.01, neckZ + 0.045 * A.neck], [0.011, 0.016, 0.01], { bone: BI.neck, part: 'neck', k: 0.015 }));
  }

  // ======================= ARMS =======================
  const limbR = A.limb;
  for (const S of ['L', 'R']) {
    const sx = side(S);
    const { sh, elbow, wrist } = arms[S];
    const ua = V.norm(V.sub(elbow, sh)), fa = V.norm(V.sub(wrist, elbow));
    const bU = BI['upperArm' + S], bF = BI['forearm' + S];
    if (bony) continue;
    const rU1 = 0.05 * s * Math.sqrt(limbR), rU2 = 0.038 * s * Math.sqrt(limbR);
    const rF1 = 0.043 * s * Math.sqrt(limbR), rF2 = 0.03 * s * Math.pow(limbR, 0.35) * Math.pow(A.hand, 0.3);
    const lim = (t0, t1) => ({ la: sh, lb: elbow, t0, t1 });
    const limF = (t0, t1) => ({ la: elbow, lb: wrist, t0, t1 });
    Object.assign(P(rcone(sh, elbow, rU1, rU2, { bone: bU, part: 'upperarm', side: sx, k: 0.03 })), lim(0, 0.5));
    // deltoid
    Object.assign(P(ell(V.add(sh, [sx * 0.012, -0.012, 0.0]), [0.058 * s * Math.sqrt(limbR) + mus * 0.008, 0.075 * s, 0.062 * s * Math.sqrt(limbR) + mus * 0.008], { bone: bU, part: 'shoulder', side: sx, k: 0.045, sig: 0.018 }, basisY(ua))), lim(0, 0.5));
    // biceps / triceps
    const bc = V.add(V.lerp(sh, elbow, 0.5), [0, 0, 0.018 * s]);
    Object.assign(P(ell(bc, [0.036 * s * Math.sqrt(limbR) * (0.85 + mus * 0.45), 0.085 * s, 0.038 * s * Math.sqrt(limbR) * (0.85 + mus * 0.5)], { bone: bU, part: 'upperarm', side: sx, k: 0.03 }, basisY(ua))), lim(0, 0.5));
    const tc = V.add(V.lerp(sh, elbow, 0.38), [0, 0, -0.022 * s]);
    Object.assign(P(ell(tc, [0.038 * s * Math.sqrt(limbR), 0.09 * s, 0.032 * s * Math.sqrt(limbR) * (0.9 + mus * 0.3)], { bone: bU, part: 'upperarm', side: sx, k: 0.03 }, basisY(ua))), lim(0, 0.5));
    // elbow + forearm
    Object.assign(P(sphere(V.add(elbow, [0, 0, -0.012]), rU2 * 0.92, { bone: bF, part: 'forearm', side: sx, k: 0.025, sig: 0.012 })), limF(0.5, 1));
    if (spec.extras?.hook === S) {
      Object.assign(P(rcone(elbow, V.add(wrist, V.mul(fa, -0.02)), rF1, rF2 * 1.05, { bone: bF, part: 'forearm', side: sx, k: 0.03 })), limF(0.5, 0.95));
    } else {
      Object.assign(P(rcone(elbow, wrist, rF1, rF2, { bone: bF, part: 'forearm', side: sx, k: 0.03 })), limF(0.5, 1));
    }
    const fm = V.add(V.lerp(elbow, wrist, 0.27), [sx * 0.006, 0, 0.006]);
    Object.assign(P(ell(fm, [0.044 * s * Math.sqrt(limbR) * (0.85 + mus * 0.45), 0.085 * s, 0.04 * s * Math.sqrt(limbR) * (0.85 + mus * 0.35)], { bone: bF, part: 'forearm', side: sx, k: 0.04 }, basisY(fa))), limF(0.5, 1));
  }

  // ======================= LEGS =======================
  for (const S of ['L', 'R']) {
    const sx = side(S);
    const { hipJ, knee, ankle } = arms[S];
    if (bony) continue;
    const th = V.norm(V.sub(knee, hipJ)), sn = V.norm(V.sub(ankle, knee));
    const bT = BI['thigh' + S], bS = BI['shin' + S];
    const lr = Math.sqrt(limbR);
    const limT = (t0, t1) => ({ la: hipJ, lb: knee, t0, t1 });
    const limS = (t0, t1) => ({ la: knee, lb: ankle, t0, t1 });
    Object.assign(P(rcone(V.add(hipJ, [0, 0.03, 0]), knee, 0.088 * s * lr + fat * 0.02, 0.054 * s * lr, { bone: bT, part: 'thigh', side: sx, k: 0.05, sig: 0.018 })), limT(0, 0.5));
    Object.assign(P(ell(V.add(V.lerp(hipJ, knee, 0.42), [sx * 0.004, 0, 0.028 * s]), [0.068 * s * lr, 0.16 * s * L, 0.06 * s * lr * (0.9 + mus * 0.25)], { bone: bT, part: 'thigh', side: sx, k: 0.04 }, basisY(th))), limT(0, 0.5));
    if (fat > 0.3) Object.assign(P(ell(V.add(V.lerp(hipJ, knee, 0.25), [-sx * 0.02, 0, 0]), [0.07 * s * fat + 0.03, 0.13 * s, 0.07 * s * fat + 0.03], { bone: bT, part: 'thigh', side: sx, k: 0.05 }, basisY(th))), limT(0, 0.5));
    if (spec.extras?.pegLeg === S) {
      Object.assign(P(ell(V.add(knee, [0, 0.01, 0.0]), [0.052 * s * lr, 0.05, 0.05 * s * lr], { bone: bT, part: 'thigh', side: sx, k: 0.03 })), limT(0.45, 0.5));
      continue;
    }
    Object.assign(P(ell(V.add(knee, [0, 0.012, 0.024]), [0.044 * s * lr, 0.048 * s, 0.036 * s], { bone: bS, part: 'shin', side: sx, k: 0.03, sig: 0.012 })), limS(0.5, 0.55));
    Object.assign(P(rcone(knee, ankle, 0.05 * s * lr, 0.033 * s * Math.pow(lr, 0.6), { bone: bS, part: 'shin', side: sx, k: 0.03 })), limS(0.5, 1));
    Object.assign(P(ell(V.add(V.lerp(knee, ankle, 0.27), [0, 0, -0.03 * s]), [0.05 * s * lr * (0.85 + mus * 0.3), 0.1 * s * L, 0.048 * s * lr * (0.85 + mus * 0.35)], { bone: bS, part: 'shin', side: sx, k: 0.04 }, basisY(sn))), limS(0.5, 1));
  }

  // ======================= HANDS =======================
  const handInfo = {};
  for (const S of ['L', 'R']) {
    const sx = side(S);
    const { elbow, wrist } = arms[S];
    const d = V.norm(V.sub(wrist, elbow));
    const n = V.mul(V.norm(V.cross(d, [0, 0, 1])), sx); // palm normal (toward body)
    const t = V.mul(V.norm(V.cross(n, d)), sx); // toward thumb (forward)
    const curlAxis = V.norm(V.cross(d, n));
    const H = (u, v, w) => [wrist[0] + d[0] * u + t[0] * v + n[0] * w, wrist[1] + d[1] * u + t[1] * v + n[1] * w, wrist[2] + d[2] * u + t[2] * v + n[2] * w];
    const k = A.hand * s * (bony ? 0.95 : 1);
    const hb = BI['hand' + S];
    const fb = [t, d, n];
    const info = { d, n, t, curlAxis, fingers: {} };
    handInfo[S] = info;
    if (spec.extras?.hook === S) { info.hook = true; for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) { J[f + '1' + S] = wrist; J[f + '2' + S] = wrist; } continue; }
    const handPart = { part: 'hand', side: sx, la: wrist, lb: H(0.2 * k, 0, 0), t0: 1, t1: 1.6 };
    const fingerDefs = [
      ['index', 0.104, 0.029, [0.041, 0.025, 0.021], 0.0102, [12, 24, 16], 5],
      ['middle', 0.108, 0.009, [0.045, 0.028, 0.022], 0.0106, [14, 28, 18], 0],
      ['ring', 0.104, -0.011, [0.042, 0.026, 0.021], 0.0098, [18, 32, 20], -5],
      ['pinky', 0.095, -0.029, [0.033, 0.021, 0.018], 0.0087, [24, 36, 22], -11],
    ];
    if (bony) {
      Object.assign(P(rcone(H(-0.01, 0, 0), H(0.03 * k, 0, 0), 0.022 * k, 0.024 * k, { bone: hb, mat: 'bone', k: 0.01 })), handPart);
      for (const [nm, ku, kv] of fingerDefs) Object.assign(P(rcone(H(0.02 * k, kv * 0.7 * k, 0), H(ku * k, kv * k, 0), 0.007 * k, 0.008 * k, { bone: hb, mat: 'bone', k: 0.006 })), handPart);
    } else {
      Object.assign(P(rcone(H(-0.035, 0, 0), H(0.02 * k, 0, 0.002), (prims.find((p) => p.part === 'forearm' && p.side === sx && p.t === 0)?.r2) || 0.03 * s, 0.033 * k, { bone: hb, k: 0.02, part: 'hand', side: sx })), handPart);
      Object.assign(P(ell(H(0.058 * k, -0.002 * k, 0.0), [0.046 * k, 0.054 * k, 0.019 * k], { bone: hb, k: 0.02 }, fb)), handPart);
      Object.assign(P(ell(H(0.083 * k, -0.002 * k, -0.001 * k), [0.044 * k, 0.03 * k, 0.016 * k], { bone: hb, k: 0.02 }, fb)), handPart);
      Object.assign(P(ell(H(0.045 * k, 0.026 * k, 0.012 * k), [0.022 * k, 0.034 * k, 0.017 * k], { bone: hb, k: 0.02 }, fb)), handPart);
      Object.assign(P(ell(H(0.05 * k, -0.026 * k, 0.01 * k), [0.017 * k, 0.04 * k, 0.014 * k], { bone: hb, k: 0.018 }, fb)), handPart);
    }
    for (const [nm, ku, kv, segs, r0, curl, spread] of fingerDefs) {
      let p = H(ku * k, kv * k, 0);
      let ang = 0;
      const b1 = BI[nm + '1' + S], b2 = BI[nm + '2' + S];
      const pts = [p];
      const sp = spread * D2R;
      const base = V.norm(V.add(V.mul(d, Math.cos(sp)), V.mul(t, Math.sin(sp))));
      for (let i = 0; i < 3; i++) {
        ang += curl[i] * D2R;
        const dir = V.norm(V.add(V.mul(base, Math.cos(ang)), V.mul(n, Math.sin(ang))));
        const q = V.add(p, V.mul(dir, segs[i] * k));
        const ra = r0 * k * (1 - i * 0.1), rb = r0 * k * (1 - (i + 1) * 0.1) * (i === 2 ? 0.92 : 1);
        const br = bony ? 0.55 : 1;
        Object.assign(P(rcone(p, q, ra * br, rb * br, { bone: i === 0 ? b1 : b2, k: bony ? 0.002 : 0.0045, sig: 0.006, mat: bony ? 'bone' : 'skin', part: 'finger', side: sx })), { la: p, lb: q, t0: 1.3 + i * 0.1, t1: 1.4 + i * 0.1 });
        if (bony) P(sphere(q, ra * 0.62, { bone: i === 0 ? b1 : b2, k: 0.002, mat: 'bone', sig: 0.006 }));
        if (i === 2 && !bony) {
          const nc = V.add(V.lerp(p, q, 0.62), V.mul(n, -rb * 0.78));
          P(ell(nc, [rb * 0.72, segs[i] * k * 0.36, rb * 0.22], { bone: b2, k: 0.0015, mat: 'nail', sig: 0.004, rigid: true }, basisY(dir, V.mul(n, -1))));
        }
        if (i === 0 && !bony) P(sphere(V.add(p, V.mul(n, -r0 * k * 0.35)), r0 * k * 0.9, { bone: b1, k: 0.006, sig: 0.006 }));
        p = q; pts.push(q);
      }
      info.fingers[nm] = pts;
      J[nm + '1' + S] = pts[0]; J[nm + '2' + S] = pts[1];
    }
    // thumb
    {
      let p = H(0.03 * k, 0.03 * k, 0.006 * k);
      const base = V.norm(V.add(V.add(V.mul(d, 0.62), V.mul(t, 0.62)), V.mul(n, 0.38)));
      const segs = [0.036, 0.029, 0.025];
      const curl = [6, 16, 18];
      let ang = 0;
      const pts = [p];
      const tb = [BI['thumb1' + S], BI['thumb2' + S], BI['thumb2' + S]];
      for (let i = 0; i < 3; i++) {
        ang += curl[i] * D2R;
        const dir = V.norm(V.add(V.mul(base, Math.cos(ang)), V.mul(n, Math.sin(ang))));
        const q = V.add(p, V.mul(dir, segs[i] * k));
        const ra = (0.0135 - i * 0.0012) * k * (bony ? 0.55 : 1), rb = (0.0125 - i * 0.0015) * k * (bony ? 0.55 : 1);
        P(rcone(p, q, ra, rb, { bone: tb[i], k: i === 0 ? 0.014 : 0.004, sig: 0.007, mat: bony ? 'bone' : 'skin', part: 'finger', side: sx }));
        if (i === 2 && !bony) {
          const nc = V.add(V.lerp(p, q, 0.6), V.mul(V.norm(V.cross(dir, curlAxis)), -rb * 0.8 * sx));
          P(ell(nc, [rb * 0.75, segs[i] * k * 0.34, rb * 0.22], { bone: tb[i], k: 0.0015, mat: 'nail', sig: 0.004, rigid: true }, basisY(dir, V.norm(V.sub(nc, V.lerp(p, q, 0.6))))));
        }
        p = q; pts.push(q);
      }
      info.fingers.thumb = pts;
      J['thumb1' + S] = pts[0]; J['thumb2' + S] = pts[1];
    }
  }

  // ======================= FEET =======================
  const boots = (spec.outfit || []).find((g) => g.type === 'boots');
  for (const S of ['L', 'R']) {
    const sx = side(S);
    if (spec.extras?.pegLeg === S) continue;
    const { ankle, knee } = arms[S];
    const fs = A.foot * s;
    const fb = BI['foot' + S];
    const fp = (x, y, z) => [ankle[0] + sx * x * fs, y * fs, ankle[2] + z * fs];
    const fpart = { part: 'foot', side: sx, la: ankle, lb: fp(0, 0.02, 0.2), t0: 1, t1: 1.3 };
    if (bony) {
      Object.assign(P(rcone(V.add(ankle, [0, 0.0, 0]), fp(0, 0.035, 0.14), 0.02 * fs, 0.016 * fs, { bone: fb, mat: 'bone', k: 0.01 })), fpart);
      P(sphere(fp(0, 0.03, -0.035), 0.026 * fs, { bone: fb, mat: 'bone', k: 0.012 }));
      for (let i = 0; i < 4; i++) P(rcone(fp(-0.022 + i * 0.015, 0.03, 0.13), fp(-0.025 + i * 0.017, 0.012, 0.2 - i * 0.008), 0.006 * fs, 0.005 * fs, { bone: fb, mat: 'bone', k: 0.003 }));
      continue;
    }
    Object.assign(P(rcone(V.add(ankle, [0, 0.07, 0]), fp(0, 0.045, 0.0), 0.036 * fs, 0.04 * fs, { bone: fb, k: 0.03, part: 'foot', side: sx })), fpart);
    for (const ss of [1, -1]) P(sphere(V.add(ankle, [ss * 0.028 * fs, 0.0, -0.002]), 0.014 * fs, { bone: fb, k: 0.015 }));
    if (boots) {
      Object.assign(P(sphere(fp(0, 0.045, -0.045), 0.047, { bone: fb, k: 0.03, part: 'foot', side: sx, mat: 'boot' })), fpart);
      Object.assign(P(ell(fp(0.002, 0.055, 0.075), [0.058, 0.052, 0.12], { bone: fb, k: 0.04, part: 'foot', side: sx, mat: 'boot' })), fpart);
      Object.assign(P(ell(fp(0.0, 0.045, 0.165), [0.056, 0.042, 0.06], { bone: fb, k: 0.03, part: 'foot', side: sx, mat: 'boot' })), fpart);
      P(box(fp(0, 0.014, 0.06), [0.06 * fs, 0.014, 0.135 * fs], 0.012, { bone: fb, k: 0.006, mat: 'sole', rigid: true }));
      P(box(fp(0, 0.022, -0.04), [0.045 * fs, 0.022, 0.035 * fs], 0.008, { bone: fb, k: 0.006, mat: 'sole', rigid: true }));
    } else {
      Object.assign(P(sphere(fp(0, 0.04, -0.04), 0.04, { bone: fb, k: 0.03, part: 'foot', side: sx })), fpart);
      Object.assign(P(ell(fp(0.0, 0.038, 0.06), [0.047, 0.036, 0.095], { bone: fb, k: 0.035, part: 'foot', side: sx })), fpart);
      Object.assign(P(ell(fp(0.006, 0.027, 0.145), [0.053, 0.026, 0.045], { bone: fb, k: 0.025, part: 'foot', side: sx })), fpart);
      const toes = [[-0.028, 0.02, 0.022, 0.0145], [-0.008, 0.018, 0.019, 0.0105], [0.008, 0.016, 0.017, 0.0098], [0.022, 0.014, 0.015, 0.0092], [0.034, 0.012, 0.012, 0.0085]];
      for (const [tx, ty, tl, tr] of toes) {
        const a = fp(tx, ty, 0.17 - Math.abs(tx) * 0.5), b = fp(tx * 1.08, ty * 0.75, 0.17 - Math.abs(tx) * 0.5 + tl + 0.008);
        Object.assign(P(rcone(a, b, tr * fs, tr * 0.92 * fs, { bone: fb, k: 0.006, sig: 0.008, part: 'toe', side: sx })), { la: a, lb: b, t0: 1.25, t1: 1.3 });
        P(ell(V.add(b, [0, tr * fs * 0.55, -tr * 0.2]), [tr * fs * 0.7, tr * fs * 0.22, tr * fs * 0.8], { bone: fb, k: 0.0015, mat: 'nail', rigid: true }));
      }
    }
    // flat sole
    P(region([0, 0.0035, 0], [0, -1, 0], V.add(ankle, [0, -0.05, -0.12]), V.add(ankle, [0, -0.05, 0.4]), 0.12, OP_CLIP));
  }

  // ======================= SKELETON BODY (bony) =======================
  if (bony) buildBonyBody(P, J, arms, A, s, hs, headC, { hipsY, spineY, chestY, shoulderY, neckY, headY, chestZ, shZ, neckZ, headPZ, shoulderX, hipJX });

  // ======================= HEAD =======================
  if (bony) buildSkull(P, headC, hs, eyeC, spec);
  else buildHead(P, headC, hs, eyeC, eyeR, spec, A, female, J);

  // ======================= DETAILS =======================
  const out = spec.outfit || [];
  const waistY = hipsY + 0.055 * s - bel * 0.03;
  if (!bony && out.some((g) => g.type === 'shorts' || g.type === 'pants')) {
    // fly buttons
    for (let i = 0; i < 3; i++) {
      const y = waistY - 0.02 - i * 0.032 * s;
      const zf = frontZ(prims, 0, y, 0.25) + 0.012;
      P(sphere([0.0, y, zf], 0.0075, { bone: BI.hips, k: 0.003, mat: 'button', rigid: true, noW: true }));
    }
  }
  const belt = out.find((g) => g.type === 'belt');
  if (belt && !bony) {
    const zf = frontZ(prims, 0, waistY + 0.005, 0.3) + 0.016;
    P(box([0, waistY + 0.005, zf], [0.03, 0.022, 0.006], 0.004, { bone: BI.hips, k: 0.002, mat: 'metal', rigid: true, noW: true, col: belt.buckle || '#d8b050' }));
  }
  const sash = out.find((g) => g.type === 'sash');
  if (sash && !bony) {
    const sx = 1, x = 0.12 * s * A.waist + fat * 0.04, zf = frontZ(prims, x, waistY + 0.02, 0.3) - 0.02;
    P(rcone([x, waistY + 0.02, zf], [x + 0.02, waistY - 0.18 * s, zf + 0.01], 0.03, 0.02, { bone: BI.hips, k: 0.01, mat: 'sashTail', rigid: true, noW: true, col: sash.col }));
  }

  // necklace / extras as SDF
  if (spec.extras?.necklace && !bony) {
    for (let i = 0; i < 11; i++) {
      const a = (i / 10 - 0.5) * 2.2;
      const x = Math.sin(a) * 0.075 * A.neck, z = neckZ + Math.cos(a) * 0.06 * A.neck + 0.005, y = shoulderY - 0.005 - Math.cos(a) * 0.035;
      P(sphere([x, y, z], i === 5 ? 0.012 : 0.0065, { bone: BI.chest, k: 0.001, mat: i === 5 ? 'metal' : 'bead', rigid: true, noW: true, col: i === 5 ? '#e0c060' : spec.extras.necklace }));
    }
  }

  // ======================= CLIP REGIONS / PARTS =======================
  const neckClipY = shoulderY + 0.06 * s;
  const neckN = [0, 1, 0];
  const headCap = [[0, neckClipY - 0.12, neckZ], V.add(headC, [0, 0.12, 0]), 0.06 * s * A.neck + 0.05];
  const parts = [];
  const lodScale = spec.lod === 1 ? 2.1 : spec.lod === 2 ? 3.6 : 1;
  const lodFine = spec.lod === 1 ? 1.6 : spec.lod === 2 ? 2.6 : 1;
  const bodyClips = [];
  const ov = 0.034 * (spec.lod === 2 ? 1.8 : spec.lod === 1 ? 1.4 : 1);
  // head
  bodyClips.push(region([0, neckClipY, 0], neckN, ...headCap, OP_CLIP, 0.3));
  parts.push({ name: 'head', ov, h: (bony ? 0.005 : 0.0049) * lodFine, keep: region([0, neckClipY - ov, 0], neckN, ...headCap, OP_KEEP, 0.3), plane: { p: [0, neckClipY, 0], n: neckN } });
  for (const S of ['L', 'R']) {
    const sx = side(S);
    const { wrist, ankle } = arms[S];
    const hi = handInfo[S];
    if (!hi.hook) {
      const wp = V.add(wrist, V.mul(hi.d, 0.004));
      const capA = V.add(wrist, V.mul(hi.d, -0.06)), capB = V.add(wrist, V.mul(hi.d, 0.25 * A.hand * s));
      bodyClips.push(region(wp, hi.d, capA, capB, 0.085 * A.hand * s, OP_CLIP));
      parts.push({ name: 'hand' + S, ov, h: (bony ? 0.0036 : 0.0049) * lodFine * Math.sqrt(A.hand), keep: region(V.add(wp, V.mul(hi.d, -ov)), hi.d, capA, capB, 0.085 * A.hand * s, OP_KEEP), plane: { p: wp, n: hi.d } });
    }
    if (spec.extras?.pegLeg !== S) {
      const ap = V.add(ankle, [0, 0.045, 0]);
      const capA = V.add(ankle, [0, 0.1, -0.05]), capB = V.add(ankle, [0, 0.0, 0.32 * A.foot * s]);
      bodyClips.push(region(ap, [0, -1, 0], capA, capB, 0.14 * A.foot * s, OP_CLIP));
      parts.push({ name: 'foot' + S, ov, h: (bony ? 0.0045 : 0.0072) * lodFine, keep: region(V.add(ap, [0, ov, 0]), [0, -1, 0], capA, capB, 0.14 * A.foot * s, OP_KEEP), plane: { p: ap, n: [0, -1, 0] } });
    } else {
      // stump cap below the knee
      const { knee } = arms[S];
      bodyClips.push(region(V.add(knee, [0, -0.02, 0]), [0, -1, 0], V.add(knee, [0, 0, 0]), V.add(knee, [0, -0.6, 0]), 0.12, OP_CLIP));
    }
  }
  parts.unshift({ name: 'body', h: (bony ? 0.0085 : 0.0155) * lodScale * Math.pow(s, 0.5), clips: bodyClips });

  // ======================= MATERIAL / GARMENT FUNCTIONS =======================
  const ctx = { A, s, female, bony, hipsY, spineY, chestY, shoulderY, neckY, headY, headC, waistY, hs, neckZ, chestZ, skinCol, arms };
  const garmentFns = makeGarments(spec, ctx);

  return {
    bones: BONES.map((b) => ({ name: b, parent: PARENT[b], pos: J[b] || [0, 0, 0] })),
    prims, parts, garmentFns, ctx, eyeC, eyeR, handInfo,
    meta: {
      height: headC[1] + 0.11 * hs, eyeY: eyeC.L[1], headC, hs, shoulderY, hipsY, chestY,
      curl: Object.fromEntries(['L', 'R'].map((S) => [S, handInfo[S].curlAxis])),
      handN: Object.fromEntries(['L', 'R'].map((S) => [S, handInfo[S].n])),
      handD: Object.fromEntries(['L', 'R'].map((S) => [S, handInfo[S].d])),
      handT: Object.fromEntries(['L', 'R'].map((S) => [S, handInfo[S].t])),
      upperLen, foreLen, alpha, female, bony, arch: spec.body?.arch || 'lean',
      hook: spec.extras?.hook || null, pegLeg: spec.extras?.pegLeg || null,
    },
  };
}

function frontZ(prims, x, y, zmax) {
  // march from front toward body to find surface z (raw union, no smoothing)
  for (let z = zmax; z > -0.2; z -= 0.002) {
    for (const p of prims) {
      if (p.op !== OP_ADD || p.mat !== 'skin') continue;
      if (x < p.minX || x > p.maxX || y < p.minY || y > p.maxY || z < p.minZ || z > p.maxZ) continue;
      if (primDist(p, x, y, z) < 0) return z;
    }
  }
  return 0.1;
}

// ---------------------------------------------------------------------------
function buildHead(P, C, hs, eyeC, eyeR, spec, A, female, J) {
  const F = Object.assign({ nose: 'bulb', noseS: 1, brow: 1, jaw: 1, chin: 1, cheek: 1, ears: 1, mouth: 'neutral', lips: 1, jowls: 0 }, spec.face || {});
  const hb = BI.head;
  const at = (x, y, z) => [C[0] + x * hs, C[1] + y * hs, C[2] + z * hs];
  const o = (extra) => Object.assign({ bone: hb, part: 'head', k: 0.02, sig: 0.03 }, extra);
  const fem = female ? 1 : 0;
  // skull + face masses
  P(ell(at(0, 0.035, -0.014), [0.087 * hs, 0.098 * hs, 0.104 * hs], o({ k: 0.03 })));
  P(ell(at(0, 0.048, 0.042), [0.074 * hs, 0.058 * hs, 0.05 * hs], o({ k: 0.03 })));
  P(ell(at(0, -0.022, 0.034), [0.076 * hs * F.cheek, 0.082 * hs, 0.068 * hs], o({ k: 0.03 })));
  for (const sx of [1, -1]) P(ell(at(sx * 0.051, -0.004, 0.06), [0.03 * hs * F.cheek, 0.021 * hs, 0.027 * hs], o({ k: 0.022 })));
  // jaw & chin
  const jw = F.jaw * (female ? 0.88 : 1);
  P(ell(at(0, -0.066, 0.028), [0.071 * hs * jw, 0.045 * hs, 0.064 * hs], o({ k: 0.03 })));
  for (const sx of [1, -1]) P(ell(at(sx * 0.058 * jw, -0.062, -0.002), [0.024 * hs, 0.034 * hs, 0.034 * hs], o({ k: 0.03 })));
  P(ell(at(0, -0.097, 0.071 + (F.chin - 1) * 0.015), [0.029 * hs * F.chin * (female ? 0.85 : 1), 0.025 * hs, 0.024 * hs], o({ k: 0.025 })));
  if (F.jowls > 0) for (const sx of [1, -1]) P(ell(at(sx * 0.052, -0.07, 0.04), [0.034 * hs * F.jowls, 0.034 * hs * F.jowls, 0.03 * hs * F.jowls], o({ k: 0.03 })));
  if (F.dimple) P(sphere(at(0, -0.1, 0.098), 0.004 * hs, { op: OP_SUB, k: 0.004 }));
  // brow ridge
  const br = F.brow * (female ? 0.45 : 1);
  P(rcone(at(-0.052, 0.03, 0.08), at(0.052, 0.03, 0.08), 0.013 * hs * (0.6 + br * 0.4), 0.013 * hs * (0.6 + br * 0.4), o({ k: 0.022 })));
  P(ell(at(0, 0.034, 0.088), [0.04 * hs, 0.014 * hs * br, 0.012 * hs], o({ k: 0.02 })));
  // eye sockets
  for (const S of ['L', 'R']) {
    const c = eyeC[S];
    P(sphere(V.add(c, [0, 0.001, 0.002]), eyeR * 1.42, { op: OP_SUB, k: 0.011 * hs, mat: 'skin' }));
  }
  // lower lid bags
  for (const S of ['L', 'R']) P(ell(V.add(eyeC[S], [0, -eyeR * 1.15, eyeR * 0.55]), [eyeR * 1.25, eyeR * 0.45, eyeR * 0.6], o({ k: 0.006 })));
  // nose
  const ns = F.noseS * (female ? 0.82 : 1);
  const N = (x, y, z) => at(x * ns, -0.005 + (y + 0.005) * ns, 0.07 + (z - 0.07) * ns);
  const no = o({ k: 0.012, part: 'nose' });
  switch (F.nose) {
    case 'hook':
      P(rcone(N(0, 0.016, 0.089), N(0, -0.004, 0.121), 0.0105 * hs, 0.0145 * hs, no));
      P(rcone(N(0, -0.004, 0.121), N(0, -0.039, 0.122), 0.0145 * hs, 0.011 * hs, no));
      for (const sx of [1, -1]) P(sphere(N(sx * 0.015, -0.041, 0.106), 0.011 * hs, no));
      break;
    case 'long':
      P(rcone(N(0, 0.016, 0.089), N(0, -0.03, 0.142), 0.0095 * hs, 0.012 * hs, no));
      P(sphere(N(0, -0.034, 0.142), 0.0135 * hs, no));
      for (const sx of [1, -1]) P(sphere(N(sx * 0.014, -0.04, 0.112), 0.0105 * hs, no));
      break;
    case 'flat':
      P(rcone(N(0, 0.012, 0.088), N(0, -0.025, 0.108), 0.012 * hs, 0.016 * hs, no));
      P(ell(N(0, -0.034, 0.111), [0.024 * hs, 0.016 * hs, 0.017 * hs], no));
      for (const sx of [1, -1]) P(sphere(N(sx * 0.021, -0.039, 0.1), 0.013 * hs, no));
      break;
    case 'small':
      P(rcone(N(0, 0.014, 0.088), N(0, -0.024, 0.11), 0.009 * hs, 0.011 * hs, no));
      P(sphere(N(0, -0.03, 0.111), 0.0125 * hs, no));
      for (const sx of [1, -1]) P(sphere(N(sx * 0.012, -0.036, 0.102), 0.009 * hs, no));
      break;
    case 'crooked':
      P(rcone(N(0, 0.016, 0.089), N(0.007, -0.008, 0.116), 0.011 * hs, 0.0135 * hs, no));
      P(rcone(N(0.007, -0.008, 0.116), N(-0.004, -0.032, 0.122), 0.0135 * hs, 0.012 * hs, no));
      P(sphere(N(-0.003, -0.036, 0.121), 0.0185 * hs, no));
      for (const sx of [1, -1]) P(sphere(N(sx * 0.016 - 0.002, -0.042, 0.107), 0.012 * hs, no));
      break;
    default: // bulb
      P(rcone(N(0, 0.016, 0.089), N(0, -0.022, 0.116), 0.0105 * hs, 0.0135 * hs, no));
      P(sphere(N(0, -0.033, 0.122), 0.0215 * hs, no));
      for (const sx of [1, -1]) P(sphere(N(sx * 0.017, -0.04, 0.107), 0.0128 * hs, no));
  }
  for (const sx of [1, -1]) P(sphere(N(sx * 0.0085, -0.049, 0.111), 0.0048 * hs, { op: OP_SUB, k: 0.003, mat: 'nostril' }));
  // mouth
  const lp = F.lips * (female ? 1.2 : 1);
  const m = F.mouth;
  const corner = m === 'grin' ? 0.007 : m === 'frown' ? -0.006 : m === 'snarl' ? 0.003 : 0;
  P(ell(at(0, -0.061, 0.092), [0.027 * hs, 0.0095 * hs * lp, 0.0135 * hs * lp], o({ k: 0.012, mat: 'lip', part: 'lip' })));
  P(ell(at(0, -0.078, 0.088), [0.024 * hs, 0.0108 * hs * lp, 0.014 * hs * lp], o({ k: 0.012, mat: 'lip', part: 'lip' })));
  if (m === 'grin' || m === 'snarl') {
    P(ell(at(0, -0.0695, 0.1), [0.025 * hs, 0.0072 * hs, 0.022 * hs], { op: OP_SUB, k: 0.007, mat: 'mouth' }, eulerBasis(0, 0, 0)));
    // teeth row
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.21;
      const gold = spec.extras?.goldTooth && i === 1;
      P(box(at(Math.sin(a) * 0.026, -0.0655, 0.073 + Math.cos(a) * 0.016), [0.0042 * hs, 0.0055 * hs, 0.003 * hs], 0.0015 * hs, { bone: hb, k: 0.001, mat: gold ? 'metal' : 'tooth', rigid: true, noW: true, col: gold ? '#e8c050' : null }, eulerBasis(0, a, 0)));
    }
  } else {
    P(ell(at(0, -0.0695, 0.104), [0.028 * hs, 0.0026 * hs, 0.013 * hs], { op: OP_SUB, k: 0.006, mat: 'mouth' }));
  }
  for (const sx of [1, -1]) P(sphere(at(sx * 0.028, -0.0695 + corner, 0.091), 0.0035 * hs, { op: OP_SUB, k: 0.008 }));
  // nasolabial folds (cheek mass)
  for (const sx of [1, -1]) P(ell(at(sx * 0.032, -0.042, 0.083), [0.016 * hs, 0.026 * hs, 0.014 * hs], o({ k: 0.012 }), eulerBasis(0, 0, sx * 0.35)));
  // ears
  const es = F.ears;
  for (const sx of [1, -1]) {
    const ec = at(sx * 0.086, -0.004, -0.006);
    const eb = eulerBasis(0, sx * 0.45, sx * 0.12);
    P(ell(ec, [0.011 * hs, 0.031 * hs * es, 0.021 * hs * es], o({ k: 0.006, part: 'ear' }), eb));
    P(sphere(V.add(ec, [0, -0.026 * hs * es, 0.004]), 0.0085 * hs * es, o({ k: 0.006, part: 'ear' })));
    P(ell(V.add(ec, [sx * 0.009 * hs, 0.002, 0.002]), [0.007 * hs, 0.021 * hs * es, 0.013 * hs * es], { op: OP_SUB, k: 0.004, mat: 'earIn' }, eb));
    if (F.pointyEars) P(rcone(V.add(ec, [0, 0.02 * hs, -0.01]), V.add(ec, [sx * 0.01, 0.045 * hs, -0.025]), 0.008 * hs, 0.002, o({ k: 0.008, part: 'ear' })));
  }
  // ----- hair -----
  const hair = spec.hair || { style: 'bald' };
  const hc = { bone: hb, mat: 'hair', rigid: true, noW: true, sig: 0.02 };
  const st = hair.style;
  if (st === 'topknot') {
    P(ell(at(0, 0.112, -0.048), [0.026 * hs, 0.024 * hs, 0.024 * hs], Object.assign({ k: 0.012 }, hc)));
    P(sphere(at(0, 0.142, -0.056), 0.022 * hs, Object.assign({ k: 0.008 }, hc)));
    P(torus(at(0, 0.126, -0.052), 0.014 * hs, 0.0045 * hs, { bone: hb, k: 0.002, mat: 'band', rigid: true, noW: true, col: hair.band || '#7a4a2a' }, eulerBasis(-0.35, 0, 0)));
  } else if (st === 'ponytail' || st === 'braid') {
    let p = at(0, 0.06, -0.105);
    const n = st === 'braid' ? 9 : 5;
    for (let i = 0; i < n; i++) {
      const q = at(st === 'braid' ? (i % 2 ? 0.006 : -0.006) : 0, 0.04 - i * 0.032, -0.118 - i * 0.004 + (i > 3 ? 0.006 * (i - 3) : 0));
      if (st === 'braid') P(sphere(q, (0.017 - i * 0.0009) * hs, Object.assign({ k: 0.006 }, hc)));
      else P(rcone(p, q, (0.022 - i * 0.002) * hs, (0.02 - i * 0.002) * hs, Object.assign({ k: 0.012 }, hc)));
      p = q;
    }
    P(torus(at(0, 0.045, -0.112), 0.016 * hs, 0.005 * hs, { bone: hb, k: 0.002, mat: 'band', rigid: true, noW: true, col: hair.band || '#3a2a1a' }, eulerBasis(0.3, 0, 0)));
  } else if (st === 'bun') {
    P(sphere(at(0, 0.085, -0.103), 0.036 * hs, Object.assign({ k: 0.012 }, hc)));
  } else if (st === 'long') {
    P(ell(at(0, -0.02, -0.06), [0.094 * hs, 0.12 * hs, 0.07 * hs], Object.assign({ k: 0.03 }, hc)));
    for (const sx of [1, -1]) P(rcone(at(sx * 0.08, 0.02, -0.02), at(sx * 0.085, -0.17, -0.06), 0.03 * hs, 0.022 * hs, Object.assign({ k: 0.03 }, hc)));
    P(rcone(at(0, 0.0, -0.09), at(0, -0.2, -0.1), 0.06 * hs, 0.035 * hs, Object.assign({ k: 0.03 }, hc)));
  } else if (st === 'mohawk') {
    for (let i = 0; i < 7; i++) {
      const a = -0.5 + i * 0.36;
      P(ell(at(0, 0.03 + Math.cos(a) * 0.1, 0.0 - Math.sin(a) * 0.1 - 0.015), [0.011 * hs, 0.032 * hs, 0.022 * hs], Object.assign({ k: 0.012 }, hc), eulerBasis(-a, 0, 0)));
    }
  } else if (st === 'tufts') {
    for (const sx of [1, -1]) {
      P(ell(at(sx * 0.082, 0.045, -0.03), [0.024 * hs, 0.032 * hs, 0.042 * hs], Object.assign({ k: 0.015 }, hc)));
      P(ell(at(sx * 0.094, 0.07, -0.01), [0.016 * hs, 0.02 * hs, 0.02 * hs], Object.assign({ k: 0.01 }, hc), eulerBasis(0, 0, sx * 0.6)));
    }
  } else if (st === 'dreads') {
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * 0.5 + (i / 8 - 0.5) * 2.6;
      const x = Math.cos(a) * 0.082, z = -Math.sin(a) * 0.08 - 0.02;
      P(rcone(at(x, 0.06, z), at(x * 1.25, -0.16 - (i % 3) * 0.02, z * 1.2 - 0.02), 0.012 * hs, 0.009 * hs, Object.assign({ k: 0.006 }, hc)));
    }
  }
  // eyebrows
  const brows = Object.assign({ thick: 1, angle: 0, col: hair.col }, spec.brows || {});
  for (const sx of [1, -1]) {
    const th = brows.thick * (female ? 0.62 : 1);
    const ang = brows.angle;
    const a = at(sx * 0.012, 0.034 - ang * 0.008, 0.092), b = at(sx * 0.036, 0.041, 0.091), c = at(sx * 0.058, 0.034 + ang * 0.006, 0.077);
    const bo = { bone: hb, mat: 'brow', rigid: true, noW: true, k: 0.009 };
    P(rcone(a, b, 0.0062 * hs * th, 0.0068 * hs * th, bo));
    P(rcone(b, c, 0.0068 * hs * th, 0.0042 * hs * th, bo));
  }
  // beards & moustaches
  const beard = spec.beard || 'none';
  const bc = { bone: hb, mat: 'beard', rigid: true, noW: true };
  if (['short', 'full', 'long', 'forked', 'chops'].includes(beard)) {
    for (const sx of [1, -1]) {
      P(rcone(at(sx * 0.078, -0.02, -0.012), at(sx * 0.068, -0.068, 0.025), 0.017 * hs, 0.022 * hs, Object.assign({ k: 0.01 }, bc)));
      if (beard !== 'chops') P(rcone(at(sx * 0.068, -0.068, 0.025), at(sx * 0.032, -0.102, 0.068), 0.022 * hs, 0.024 * hs, Object.assign({ k: 0.012 }, bc)));
    }
    if (beard !== 'chops') P(ell(at(0, -0.108, 0.072), [0.042 * hs, 0.032 * hs, 0.03 * hs], Object.assign({ k: 0.012 }, bc)));
    if (beard === 'full' || beard === 'long' || beard === 'forked') P(ell(at(0, -0.118, 0.035), [0.06 * hs, 0.035 * hs, 0.05 * hs], Object.assign({ k: 0.02 }, bc)));
    if (beard === 'long') {
      P(ell(at(0, -0.165, 0.065), [0.05 * hs, 0.075 * hs, 0.034 * hs], Object.assign({ k: 0.025 }, bc)));
      P(rcone(at(0, -0.19, 0.07), at(0, -0.27, 0.08), 0.03 * hs, 0.012 * hs, Object.assign({ k: 0.02 }, bc)));
    }
    if (beard === 'forked') for (const sx of [1, -1]) P(rcone(at(sx * 0.018, -0.14, 0.074), at(sx * 0.03, -0.24, 0.085), 0.022 * hs, 0.008 * hs, Object.assign({ k: 0.015 }, bc)));
  } else if (beard === 'goatee' || beard === 'braided') {
    P(ell(at(0, -0.112, 0.078), [0.024 * hs, 0.03 * hs, 0.022 * hs], Object.assign({ k: 0.01 }, bc)));
    if (beard === 'braided') {
      for (let i = 0; i < 5; i++) P(sphere(at(0, -0.14 - i * 0.022, 0.082 + i * 0.002), (0.013 - i * 0.0012) * hs, Object.assign({ k: 0.004 }, bc)));
      P(torus(at(0, -0.21, 0.086), 0.009 * hs, 0.0035 * hs, { bone: hb, k: 0.001, mat: 'metal', rigid: true, noW: true, col: '#d9b45a' }));
    } else P(rcone(at(0, -0.13, 0.08), at(0, -0.16, 0.084), 0.014 * hs, 0.005 * hs, Object.assign({ k: 0.01 }, bc)));
  }
  const st2 = spec.stache || 'none';
  if (st2 === 'thin') P(rcone(at(-0.026, -0.058, 0.099), at(0.026, -0.058, 0.099), 0.0035 * hs, 0.0035 * hs, Object.assign({ k: 0.003 }, bc)));
  else if (st2 === 'walrus') for (const sx of [1, -1]) P(ell(at(sx * 0.016, -0.059, 0.104), [0.022 * hs, 0.011 * hs, 0.011 * hs], Object.assign({ k: 0.006 }, bc), eulerBasis(0, 0, sx * -0.25)));
  else if (st2 === 'handlebar') {
    for (const sx of [1, -1]) {
      const pts = [at(0, -0.054, 0.108), at(sx * 0.022, -0.058, 0.106), at(sx * 0.042, -0.054, 0.094), at(sx * 0.052, -0.04, 0.088), at(sx * 0.049, -0.03, 0.09)];
      const rr = [0.0068, 0.0065, 0.0045, 0.0032, 0.002];
      for (let i = 0; i < pts.length - 1; i++) P(rcone(pts[i], pts[i + 1], rr[i] * hs, rr[i + 1] * hs, Object.assign({ k: 0.003 }, bc)));
    }
  } else if (st2 === 'full') for (const sx of [1, -1]) P(rcone(at(0, -0.054, 0.106), at(sx * 0.038, -0.066, 0.096), 0.008 * hs, 0.006 * hs, Object.assign({ k: 0.004 }, bc)));
}

// ---------------------------------------------------------------------------
function buildSkull(P, C, hs, eyeC, spec) {
  const hb = BI.head;
  const at = (x, y, z) => [C[0] + x * hs, C[1] + y * hs, C[2] + z * hs];
  const o = (e) => Object.assign({ bone: hb, mat: 'bone', k: 0.012, sig: 0.03 }, e);
  P(ell(at(0, 0.035, -0.012), [0.08 * hs, 0.092 * hs, 0.1 * hs], o({ k: 0.02 })));
  P(ell(at(0, -0.01, 0.045), [0.066 * hs, 0.06 * hs, 0.05 * hs], o({ k: 0.02 })));
  for (const sx of [1, -1]) P(ell(at(sx * 0.054, -0.01, 0.045), [0.022 * hs, 0.016 * hs, 0.03 * hs], o({ k: 0.01 })));
  P(ell(at(0, -0.052, 0.06), [0.046 * hs, 0.018 * hs, 0.032 * hs], o({ k: 0.012 })));
  // eye sockets deep
  for (const S of ['L', 'R']) P(sphere(V.add(eyeC[S], [0, 0.002, 0.008]), 0.022 * hs, { op: OP_SUB, k: 0.006, mat: 'socket' }));
  // nasal cavity
  P(ell(at(0, -0.028, 0.09), [0.012 * hs, 0.018 * hs, 0.02 * hs], { op: OP_SUB, k: 0.004, mat: 'socket' }, eulerBasis(-0.2, 0, 0)));
  // upper teeth
  for (let i = -4; i <= 4; i++) {
    const a = i * 0.2;
    P(box(at(Math.sin(a) * 0.036, -0.068, 0.04 + Math.cos(a) * 0.036), [0.0045 * hs, 0.008 * hs, 0.004 * hs], 0.0015, { bone: hb, k: 0.002, mat: 'tooth', rigid: true }, eulerBasis(0, a, 0)));
  }
  // mandible (jaw bone, slightly open)
  const jb = BI.jaw;
  const jo = (e) => Object.assign({ bone: jb, mat: 'bone', k: 0.008, sig: 0.02, rigid: true }, e);
  for (const sx of [1, -1]) P(rcone(at(sx * 0.055, -0.035, -0.005), at(sx * 0.045, -0.095, 0.03), 0.009 * hs, 0.011 * hs, jo()));
  for (const sx of [1, -1]) P(rcone(at(sx * 0.045, -0.095, 0.03), at(0, -0.108, 0.078), 0.011 * hs, 0.012 * hs, jo()));
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.22;
    P(box(at(Math.sin(a) * 0.03, -0.087, 0.045 + Math.cos(a) * 0.03), [0.004 * hs, 0.007 * hs, 0.0038 * hs], 0.0015, { bone: jb, k: 0.002, mat: 'tooth', rigid: true }, eulerBasis(0, a, 0)));
  }
}

function buildBonyBody(P, J, arms, A, s, hs, headC, k) {
  const b = (n) => BI[n];
  const o = (bone, e) => Object.assign({ bone, mat: 'bone', k: 0.006, sig: 0.012 }, e || {});
  // spine
  const sp = [[0, k.hipsY - 0.02, -0.06], [0, k.spineY, -0.07], [0, k.chestY, k.chestZ - 0.08], [0, k.shoulderY, k.shZ - 0.06], [0, k.neckY, k.neckZ - 0.03], [0, k.headY + 0.01, k.headPZ - 0.01]];
  const spb = [b('hips'), b('spine'), b('chest'), b('chest'), b('neck'), b('neck')];
  for (let i = 0; i < sp.length - 1; i++) {
    for (let j = 0; j < 4; j++) {
      const p = V.lerp(sp[i], sp[i + 1], j / 4);
      P(ell(p, [0.02, 0.011, 0.018], o(spb[i], { k: 0.004 })));
      P(rcone(p, V.add(p, [0, 0, -0.03]), 0.006, 0.004, o(spb[i], { k: 0.004 })));
    }
  }
  // ribcage
  const rc = [0, k.chestY + 0.02, k.chestZ - 0.01];
  for (let r = 0; r < 6; r++) {
    const y = rc[1] + 0.09 - r * 0.034;
    const w = 0.125 * A.chestW - Math.abs(r - 2.3) * 0.007;
    for (const sx of [1, -1]) {
      let prev = [0, y + 0.01, k.chestZ - 0.075];
      for (let i = 1; i <= 7; i++) {
        const a = (i / 7) * Math.PI * 0.95;
        const q = [sx * Math.sin(a) * w, y - Math.sin(a) * 0.02 - (i / 7) * 0.03, rc[2] - Math.cos(a) * 0.085 * A.chestD];
        P(rcone(prev, q, 0.0065, 0.0065, o(b('chest'), { k: 0.003 })));
        prev = q;
      }
    }
  }
  P(rcone([0, rc[1] + 0.1, rc[2] + 0.075], [0, rc[1] - 0.08, rc[2] + 0.08], 0.012, 0.009, o(b('chest'))));
  // clavicles + shoulder blades
  for (const S of ['L', 'R']) {
    const sx = S === 'L' ? 1 : -1;
    P(rcone([sx * 0.02, k.shoulderY + 0.005, k.shZ + 0.06], arms[S].sh, 0.008, 0.01, o(b('chest'))));
    P(ell([sx * 0.08, k.chestY + 0.07, k.chestZ - 0.09], [0.045, 0.06, 0.008], o(b('chest'), { k: 0.004 }), eulerBasis(0.1, sx * 0.4, 0)));
  }
  // pelvis
  for (const sx of [1, -1]) {
    P(ell([sx * 0.07, k.hipsY + 0.02, -0.02], [0.055, 0.05, 0.02], o(b('hips')), eulerBasis(0, sx * 0.8, 0)));
    P(torus([sx * 0.045, k.hipsY - 0.07, 0.02], 0.03, 0.008, o(b('hips')), eulerBasis(0, 0, Math.PI / 2)));
  }
  // limbs
  for (const S of ['L', 'R']) {
    const a = arms[S];
    const limb = (p, q, r, bone) => {
      P(rcone(p, q, r, r * 0.85, o(bone)));
      P(sphere(p, r * 1.6, o(bone, { k: 0.008 })));
      P(sphere(q, r * 1.5, o(bone, { k: 0.008 })));
    };
    limb(V.add(a.sh, [0, -0.02, 0]), V.add(a.elbow, [0, 0.015, 0]), 0.012, b('upperArm' + S));
    P(rcone(V.add(a.elbow, [0, -0.01, 0]), a.wrist, 0.009, 0.008, o(b('forearm' + S))));
    P(rcone(V.add(a.elbow, [0, -0.01, 0.012]), V.add(a.wrist, [0, 0, 0.012]), 0.007, 0.009, o(b('forearm' + S))));
    limb(V.add(a.hipJ, [0, -0.01, 0]), V.add(a.knee, [0, 0.025, 0]), 0.016, b('thigh' + S));
    P(sphere(V.add(a.knee, [0, 0.0, 0.025]), 0.014, o(b('shin' + S))));
    limb(V.add(a.knee, [0, -0.025, 0]), V.add(a.ankle, [0, 0.02, 0]), 0.013, b('shin' + S));
    P(rcone(V.add(a.knee, [0.012, -0.03, -0.012]), V.add(a.ankle, [0.012, 0.03, -0.01]), 0.006, 0.006, o(b('shin' + S))));
  }
}

// ---------------------------------------------------------------------------
// Garment & surface coloring
function makeGarments(spec, c) {
  const out = (spec.outfit || []).map((g) => Object.assign({}, g, { c1: hexToLin(g.col || '#ddd2b0'), c2: hexToLin(g.col2 || g.col || '#ddd2b0') }));
  const tattoos = spec.tattoo || [];
  const tatCol = hexToLin(spec.tatCol || '#1f2f4a');
  const hairCol = hexToLin(spec.hair?.col || '#2a1c12');
  const browCol = hexToLin(spec.brows?.col || spec.hair?.col || '#2a1c12');
  const beardCol = hexToLin(spec.beardCol || spec.hair?.col || '#2a1c12');
  const skin = c.skinCol;
  const { waistY, chestY, shoulderY, hipsY, neckY, headC, hs } = c;

  function limbT(p, x, y, z) {
    if (!p.la) return -1;
    const ax = p.lb[0] - p.la[0], ay = p.lb[1] - p.la[1], az = p.lb[2] - p.la[2];
    const l2 = ax * ax + ay * ay + az * az || 1;
    let t = ((x - p.la[0]) * ax + (y - p.la[1]) * ay + (z - p.la[2]) * az) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return p.t0 + (p.t1 - p.t0) * t;
  }
  const isArm = (pt) => pt === 'upperarm' || pt === 'forearm' || pt === 'shoulder';
  const isLeg = (pt) => pt === 'thigh' || pt === 'shin';
  const isTorso = (pt) => pt === 'chest' || pt === 'belly' || pt === 'pelvis';

  // soft coverage: returns best garment {g, off, w, lt}
  const EW = 0.0065; // limb-coordinate edge softness
  const below = (v, t, e = EW) => 1 - sstep(t - e, t + e, v); // 1 when v < t
  const above = (v, t, e = EW) => sstep(t - e, t + e, v); // 1 when v > t
  function cover(x, y, z, p) {
    const pt = p.part;
    let best = null, bestOff = 0, bestW = 0, bestScore = 0;
    const lt = limbT(p, x, y, z);
    for (let gi = 0; gi < out.length; gi++) {
      const g = out[gi];
      let w = 0, off = 0;
      switch (g.type) {
        case 'shorts': {
          const hem = (g.len ?? 0.62) * 0.5 + (vnoise(x * 55, y * 9, z * 55) - 0.5) * (g.ragged === false ? 0.0 : 0.07);
          const wy = waistY + (g.high || 0);
          if (pt === 'pelvis') w = 1;
          else if (pt === 'belly') w = below(y, wy, 0.004);
          else if (pt === 'thigh') w = below(lt, hem);
          off = 0.0105;
          if (pt === 'thigh') off += 0.004 * above(lt, hem - 0.03);
          if (!isLeg(pt)) off += 0.004 * above(y, wy - 0.02, 0.004) * below(y, wy + 0.004, 0.003);
          break;
        }
        case 'pants': {
          const len = g.len ?? 0.95;
          if (pt === 'pelvis') w = 1;
          else if (pt === 'belly') w = below(y, waistY, 0.004);
          else if (isLeg(pt)) w = below(lt, len);
          off = 0.0115 + (pt === 'shin' ? 0.004 * sstep(0.7, 0.95, lt) : 0) + (isLeg(pt) ? 0.003 * above(lt, len - 0.03) : 0);
          break;
        }
        case 'shirt': case 'coat': case 'vest': case 'wrap': case 'rags': {
          const sleeve = g.type === 'vest' || g.type === 'wrap' ? -1 : (g.sleeve ?? (g.type === 'coat' ? 0.93 : 0.45));
          const bottom = g.type === 'coat' ? waistY - 0.12 : g.type === 'wrap' ? chestY - 0.03 : g.tucked === false ? waistY - 0.06 : waistY - 0.01;
          const top = g.type === 'wrap' ? chestY + 0.11 : 99;
          const tors = isTorso(pt) || (pt === 'neck' && g.collar);
          if (tors) {
            w = above(y, bottom, 0.004) * below(y, top, 0.004);
            const open = g.open ?? (g.type === 'vest' || g.type === 'coat' ? 0.07 : 0.0);
            if (open > 0 && z > 0) {
              const vb = g.type === 'vest' ? waistY - 0.1 : g.type === 'coat' ? waistY - 0.2 : chestY - 0.02;
              const ow = open * clamp01((y - vb) / (shoulderY + 0.05 - vb) + 0.25);
              w *= above(Math.abs(x), ow, 0.004);
            }
            if (g.type === 'rags') w *= below(vnoise(x * 30, y * 30, z * 30), 0.62, 0.03);
          } else if (sleeve > 0 && isArm(pt)) {
            const sl = sleeve * (g.type === 'rags' ? 0.6 + vnoise(x * 40, y * 40, z * 40) * 0.4 : 1);
            w = below(lt, sl);
            if (pt === 'shoulder') w = Math.max(w, 1);
          } else if (pt === 'shoulder' && g.type === 'vest') {
            w = below(lt, 0.03) * above(y, shoulderY - 0.01, 0.006) * 0;
          }
          off = g.type === 'coat' ? 0.019 : g.type === 'vest' ? 0.015 : g.type === 'wrap' ? 0.008 : 0.0085;
          if (isArm(pt)) {
            if (g.type === 'coat') off += 0.009 * above(lt, 0.8);
            else off += 0.003 * above(lt, sleeve - 0.04);
          }
          break;
        }
        case 'bandWrist': {
          if (pt === 'forearm') w = above(lt, 0.84);
          else if (pt === 'hand') w = below(lt, 1.07, 0.008);
          off = 0.0055;
          break;
        }
        case 'bandAnkle': {
          if (pt === 'shin') w = above(lt, g.from ?? 0.82);
          else if (pt === 'foot') w = below(lt, 1.12, 0.008);
          off = 0.0058;
          break;
        }
        case 'boots': {
          const top = g.top ?? 0.62;
          if (pt === 'shin') w = above(lt, top);
          else if (pt === 'foot' || pt === 'toe') w = 1;
          off = 0.013 + (pt === 'shin' ? 0.008 * below(lt, top + 0.05) : 0);
          break;
        }
        case 'gloves': {
          if (pt === 'forearm') w = above(lt, 0.9);
          else if (pt === 'hand' || pt === 'finger') w = 1;
          off = pt === 'finger' ? 0.0015 : pt === 'forearm' ? 0.01 : 0.003;
          break;
        }
        case 'belt': {
          if (isTorso(pt)) w = above(y, waistY - 0.02, 0.003) * below(y, waistY + 0.028, 0.003);
          off = 0.0145;
          break;
        }
        case 'sash': {
          if (isTorso(pt)) w = above(y, waistY - 0.005, 0.005) * below(y, waistY + 0.075, 0.005);
          off = 0.017 + vnoise(x * 40, y * 90, z * 40) * 0.004;
          break;
        }
        case 'crop': {
          if (p.part === 'head') {
            const fr = z > headC[2] + 0.04 * hs ? 0.055 : 0.0;
            const line = headC[1] + (0.02 + fr) * hs - (z < headC[2] - 0.03 ? 0.05 * hs : 0);
            w = above(y, line, 0.004) * below(Math.abs(x - headC[0]), 0.095 * hs, 0.004);
          }
          off = (g.thick ?? 0.006) + vnoise(x * 300, y * 60, z * 60) * 0.0025;
          break;
        }
      }
      if (w <= 0.001) continue;
      const score = off * w;
      if (score >= bestScore) { best = g; bestOff = off; bestW = w; bestScore = score; }
    }
    return best ? { g: best, off: bestOff * bestW, w: bestW, lt } : null;
  }

  function garment(x, y, z, p) {
    if (p.mat !== 'skin') {
      if (p.mat === 'hair' || p.mat === 'beard') return 0.0012 * Math.abs(Math.sin((x * 3 + z * 2) * 520 + vnoise(x * 80, y * 80, z * 80) * 9));
      return 0;
    }
    const cv = cover(x, y, z, p);
    if (!cv) return 0;
    const g = cv.g;
    let off = cv.off;
    const t = g.type;
    if (t === 'bandWrist' || t === 'bandAnkle') off += 0.0006 * Math.abs(Math.sin(cv.lt * 210 + (x + z) * 70));
    else if (t === 'crop') { /* already noisy */ }
    else off += (vnoise(x * 26, y * 34, z * 26) - 0.5) * 0.006 + (vnoise(x * 70, y * 12, z * 70) - 0.5) * 0.0025;
    return off;
  }

  // 2D shape helpers for tattoos
  const segD = (px, py, ax, ay, bx, by) => { const pax = px - ax, pay = py - ay, bax = bx - ax, bay = by - ay; const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay))); return Math.hypot(pax - bax * h, pay - bay * h); };
  function anchor(u, v) { // in unit space ~[-1,1]
    let d = segD(u, v, 0, 0.7, 0, -0.75);
    d = Math.min(d, segD(u, v, -0.35, 0.45, 0.35, 0.45));
    d = Math.min(d, Math.abs(Math.hypot(u, v - 0.85) - 0.15));
    const ang = Math.atan2(v + 0.2, u);
    if (v < -0.2) d = Math.min(d, Math.abs(Math.hypot(u, v + 0.2) - 0.58));
    d = Math.min(d, segD(u, v, -0.58, -0.2, -0.45, -0.05), segD(u, v, 0.58, -0.2, 0.45, -0.05));
    return d < 0.09;
  }
  function skull(u, v) {
    const head = Math.hypot(u, (v - 0.15) * 1.1) < 0.55;
    const jaw = Math.abs(u) < 0.3 && v < -0.25 && v > -0.6;
    const eye = Math.hypot(Math.abs(u) - 0.22, v - 0.12) < 0.15;
    const nose = Math.abs(u) < 0.06 && v < -0.05 && v > -0.2;
    const bones = segD(u, v, -0.75, -0.75, 0.75, 0.55) < 0.07 || segD(u, v, 0.75, -0.75, -0.75, 0.55) < 0.07;
    return ((head || jaw) && !eye && !nose) || (bones && !head && !jaw);
  }
  function heart(u, v) { const a = Math.atan2(u, v); const r = Math.hypot(u, v); const x = u, y = -v + 0.15; return Math.pow(x * x + y * y - 0.35, 3) - x * x * y * y * y < 0; }
  function swirl(u, v) { const r = Math.hypot(u, v), a = Math.atan2(v, u); return r < 1 && Math.abs(((a / (Math.PI * 2) + r * 1.6) % 0.5) - 0.25) < 0.07; }

  function tattooAt(x, y, z, p) {
    if (!tattoos.length) return false;
    const pt = p.part, lt = limbT(p, x, y, z);
    for (const tt of tattoos) {
      switch (tt) {
        case 'forearmBands': if (pt === 'forearm' && ((lt > 0.62 && lt < 0.655) || (lt > 0.68 && lt < 0.695) || (lt > 0.71 && lt < 0.72))) return true; break;
        case 'armBands': if ((pt === 'upperarm') && lt > 0.18 && lt < 0.25 && (Math.sin((x + z) * 200) > -0.2 || lt < 0.2)) return true; break;
        case 'chestAnchor': if ((pt === 'chest') && z > 0.03 && anchor((x - 0.075 * Math.sign(p.side || 1)) / 0.05, (y - chestY - 0.06) / 0.05) && x > 0) return true; break;
        case 'chestSkull': if (pt === 'chest' && z > 0.03 && skull(x / 0.055, (y - chestY - 0.05) / 0.055)) return true; break;
        case 'heartArm': if (pt === 'upperarm' && p.side < 0 && Math.abs(lt - 0.25) < 0.1 && heart((z) / 0.035, (y - (shoulderY - 0.15)) / 0.035)) return true; break;
        case 'swirlShoulder': if ((pt === 'shoulder' || pt === 'upperarm' || pt === 'chest') && x > 0.12 && swirl((x - 0.2) / 0.06 * 1.0, (y - shoulderY + 0.02) / 0.06)) return true; break;
        case 'backSwirl': if ((pt === 'chest') && z < -0.03 && swirl(x / 0.1, (y - chestY - 0.03) / 0.1)) return true; break;
        case 'dots': if (isArm(pt) && Math.abs(x * Math.sign(p.side || 1) - 0.0) >= 0 && (Math.abs(Math.sin(lt * 120)) > 0.92) && Math.abs(z - (p.la ? p.la[2] : 0) - 0.03) < 0.015) return true; break;
        case 'legBand': if (pt === 'shin' && lt > 0.6 && lt < 0.63) return true; break;
        case 'tribalArm': if (pt === 'upperarm' && lt > 0.12 && lt < 0.4 && Math.sin(lt * 90 + Math.atan2(z, x) * 3) > 0.55) return true; break;
      }
    }
    return false;
  }
  function paintAt(x, y, z, p) {
    if (!spec.facePaint) return null;
    const lx = (x - headC[0]) / hs, ly = (y - headC[1]) / hs, lz = (z - headC[2]) / hs;
    if (lz < 0.03) return null;
    if (spec.facePaint === 'stripes') {
      for (const yy of [-0.012, -0.026]) if (Math.abs(ly - yy - Math.abs(lx) * 0.1) < 0.0045 && Math.abs(lx) > 0.022 && Math.abs(lx) < 0.07) return hexToLin(spec.paintCol || '#2a4fa8');
    } else if (spec.facePaint === 'mask') {
      if (ly > -0.02 && ly < 0.03 && Math.abs(lx) < 0.075) return hexToLin(spec.paintCol || '#141414');
    } else if (spec.facePaint === 'skull') {
      if (Math.hypot(Math.abs(lx) - 0.033, ly - 0.005) < 0.025) return hexToLin('#111111');
      if (ly < -0.058 && ly > -0.085 && Math.abs(Math.sin(lx * 260)) > 0.75) return hexToLin('#111111');
      return hexToLin('#e6e0d2');
    }
    return null;
  }
  const scars = spec.scars || [];
  function scarAt(x, y, z, p) {
    for (const sc of scars) {
      if (sc.part && sc.part !== p.part) continue;
      const d = segD(x, y, sc.a[0], sc.a[1], sc.b[0], sc.b[1]);
      if (d < 0.004 && (sc.front ? z > 0 : true)) return true;
    }
    return false;
  }

  // final vertex color
  function color(x, y, z, p, nx, ny, nz, subMat) {
    let col, rough = 0.62, metal = 0, emis = 0;
    const mat = subMat || p.mat;
    if (mat === 'hair') { col = mulc(hairCol, 0.85 + vnoise(x * 200, y * 40, z * 200) * 0.3); rough = 0.55; }
    else if (mat === 'beard') { col = mulc(beardCol, 0.85 + vnoise(x * 200, y * 60, z * 200) * 0.3); rough = 0.6; }
    else if (mat === 'brow') { col = mulc(browCol, 0.9); rough = 0.7; }
    else if (mat === 'nail') { col = mix(skin, [0.85, 0.72, 0.68], 0.45); rough = 0.35; }
    else if (mat === 'lip') { col = mix(mulc(skin, 0.8), [0.42, 0.14, 0.12], 0.32); rough = 0.4; }
    else if (mat === 'lipc') { col = mix(mulc(skin, 0.65), [0.3, 0.08, 0.07], 0.3); }
    else if (mat === 'mouth') { col = [0.12, 0.03, 0.03]; rough = 0.5; }
    else if (mat === 'nostril' || mat === 'earIn') { col = mulc(skin, 0.55); }
    else if (mat === 'tooth') { col = [0.78, 0.72, 0.56]; rough = 0.3; }
    else if (mat === 'metal') { col = hexToLin(p.col || '#d4af55'); metal = 1; rough = 0.3; }
    else if (mat === 'button') { col = [0.45, 0.33, 0.2]; rough = 0.45; }
    else if (mat === 'bead') { col = hexToLin(p.col || '#a33'); rough = 0.3; }
    else if (mat === 'band') { col = hexToLin(p.col || '#6b4428'); rough = 0.8; }
    else if (mat === 'sole') { col = [0.04, 0.03, 0.025]; rough = 0.8; }
    else if (mat === 'sashTail') { col = hexToLin(p.col || '#8a1a1a'); rough = 0.85; }
    else if (mat === 'bone') {
      const g = vnoise(x * 60, y * 60, z * 60);
      col = mix([0.72, 0.66, 0.5], [0.42, 0.36, 0.24], g * 0.6 + vnoise(x * 13, y * 13, z * 13) * 0.3);
      rough = 0.7;
    } else if (mat === 'socket') { col = [0.04, 0.03, 0.02]; }
    else { // skin / garments
      let cv = (mat === 'skin' || mat === 'boot') ? cover(x, y, z, p) : null;
      if (cv && cv.w < 0.5) cv = null;
      if (cv) {
        const g = cv.g;
        col = g.c1;
        rough = 0.85;
        const pat = g.pattern || 'plain';
        if (pat === 'stripes' && Math.sin(y * 150) > 0.25) col = g.c2;
        else if (pat === 'vstripes' && Math.sin((Math.atan2(x, z)) * 18) > 0.3) col = g.c2;
        else if (pat === 'checks' && (Math.sin(x * 90) > 0) !== (Math.sin(y * 90) > 0)) col = mix(g.c1, g.c2, 0.85);
        else if (pat === 'patched' && vnoise(x * 14 + 3, y * 14, z * 14) > 0.68) col = g.c2;
        // trims
        if ((g.type === 'coat' || g.type === 'vest') && g.col2) {
          if (cv.lt > 0.8 && cv.lt < 1.0) col = g.c2;
        }
        if (g.type === 'belt') { col = g.c1; rough = 0.55; }
        if (g.type === 'boots') { col = mulc(g.c1, 0.8 + vnoise(x * 40, y * 40, z * 40) * 0.35); rough = 0.5; }
        if (g.type === 'bandWrist' || g.type === 'bandAnkle') {
          col = mulc(g.c1, 0.86 + 0.14 * Math.abs(Math.sin(cv.lt * 210 + (x + z) * 70)));
          col = mix(col, [0.35, 0.28, 0.2], vnoise(x * 50, y * 50, z * 50) * 0.35);
        }
        // grime / wear near hems
        const grime = vnoise(x * 18, y * 18, z * 18);
        col = mix(col, mulc(col, 0.62), Math.max(0, grime - 0.45) * 0.9);
        if (g.type === 'crop') { col = mulc(hairCol, 0.85 + vnoise(x * 300, y * 50, z * 60) * 0.35); rough = 0.55; }
      } else {
        // bare skin
        col = skin.slice();
        const nse = vnoise(x * 45, y * 45, z * 45);
        col = mulc(col, 0.93 + nse * 0.12);
        // flush areas: nose, cheeks, ears, knuckles, elbows, knees
        let flush = 0;
        if (p.part === 'nose') flush = 0.5;
        if (p.part === 'ear') flush = 0.35;
        if (p.part === 'head') {
          const lx = (x - headC[0]) / hs, ly = (y - headC[1]) / hs, lz = (z - headC[2]) / hs;
          flush += Math.max(0, 1 - Math.hypot(Math.abs(lx) - 0.05, ly + 0.03, lz - 0.065) / 0.03) * 0.4;
          // stubble / shaved beard shadow
          if (spec.stubble || spec.beard === 'stubble') { const m = sstep(-0.035, -0.06, ly) * sstep(-0.01, 0.04, lz + 0.03 - Math.abs(lx) * 0.2); col = mix(col, mulc(beardCol, 1.4), m * 0.45 * (0.7 + vnoise(x * 900, y * 900, z * 900) * 0.6)); }
          if (spec.hair?.style === 'shaved' || spec.hair?.style === 'topknot' || spec.hair?.style === 'mohawk') { const m = sstep(0.0, 0.03, ly) * sstep(-0.1, -0.02, -Math.abs(lx) + 0.12) ; col = mix(col, mulc(hairCol, 1.3), m * 0.35 * (0.7 + vnoise(x * 700, y * 700, z * 700) * 0.6)); }
          const pc = paintAt(x, y, z, p);
          if (pc) col = mix(col, pc, 0.92);
        }
        if (p.part === 'finger' || p.part === 'toe') flush = 0.25;
        if (p.part === 'hand') {
          // palms lighter
          const hi = c.arms;
          flush = 0.1;
        }
        if (flush > 0) col = mix(col, mix(col, [0.55, 0.12, 0.1], 0.4), flush * 0.5);
        if (tattooAt(x, y, z, p)) col = mix(col, tatCol, 0.75);
        if (scarAt(x, y, z, p)) col = mix(col, [0.62, 0.32, 0.3], 0.55);
        rough = 0.5;
      }
    }
    return { col, rough, metal, emis };
  }

  return { garment, color, cover };
}
