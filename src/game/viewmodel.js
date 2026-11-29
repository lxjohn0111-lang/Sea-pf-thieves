// First-person arms: an instance of the player's own character rig, posed with IK
// so the hands hold tools in front of the camera.
import * as THREE from '../../lib/three.module.min.js';
import { createCharacter } from '../char/rig.js';
import { Animator, solveTwoBone } from '../char/anim.js';
import { makeItem, attachToHand } from './items.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _qa = new THREE.Quaternion(), _m = new THREE.Matrix4();

export class ViewModel {
  constructor(game) {
    this.game = game;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.01, 20);
    this.hemi = new THREE.HemisphereLight(0xbfdfff, 0x40362a, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 2);
    this.sun.position.set(0.5, 1, 0.3);
    this.scene.add(this.hemi, this.sun);
    this.lantern = new THREE.PointLight(0xffb060, 0, 6, 1.5);
    this.lantern.position.set(-0.3, -0.2, -0.4);
    this.scene.add(this.lantern);
    this.char = null;
    this.items = {};
    this.t = 0;
    this.bob = 0; this.swayX = 0; this.swayY = 0;
    this.action = null; this.actionT = 0;
    this.visible = true;
  }
  setCharacter(data, spec) {
    if (this.char) this.scene.remove(this.char.root);
    const c = createCharacter(data);
    c.mesh.castShadow = false; c.mesh.receiveShadow = false;
    c.mesh.frustumCulled = false;
    this.scene.add(c.root);
    this.char = c;
    c.anim = new Animator(c);
    // hide head & legs
    for (const n of ['head', 'thighL', 'thighR']) c.bones[n].scale.setScalar(0.0001);
    const m = c.meta;
    const eye = c.bindPos.head.clone(); eye.y = m.eyeY; eye.z = m.headC[2] + 0.05;
    c.root.rotation.y = Math.PI;
    c.root.position.set(0, -eye.y - 0.05, eye.z - 0.17);
    this.eye = eye;
    // items
    this.items = {};
    for (const [k, S] of [['sword', 'R'], ['pistol', 'R'], ['shovel', 'R'], ['bucket', 'R'], ['planks', 'L'], ['hammer', 'R'], ['banana', 'R'], ['spyglass', 'R'], ['lantern', 'L'], ['tankard', 'R']]) {
      const it = makeItem(k);
      it.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
      attachToHand(c, it, S, k === 'bucket' || k === 'lantern' ? 'handle' : 'fist');
      it.visible = false;
      this.items[k] = it;
    }
    this.restShoulder = {};
  }
  resize(aspect) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }

  // desired hand orientation: thumb (item up) direction + finger direction in camera space
  _handQuat(S, up, fingers) {
    const m = this.char.meta;
    const t0 = V(...m.handT[S]).normalize(), d0 = V(...m.handD[S]).normalize();
    const n0 = new THREE.Vector3().crossVectors(t0, d0).normalize();
    const d0o = new THREE.Vector3().crossVectors(n0, t0).normalize();
    const t1 = up.clone().normalize();
    const n1 = new THREE.Vector3().crossVectors(t1, fingers).normalize();
    const d1 = new THREE.Vector3().crossVectors(n1, t1).normalize();
    const B0 = new THREE.Matrix4().makeBasis(t0, d0o, n0), B1 = new THREE.Matrix4().makeBasis(t1, d1, n1);
    return new THREE.Quaternion().setFromRotationMatrix(B1.multiply(B0.invert()));
  }
  play(action) { this.action = action; this.actionT = 0; }

  update(dt, st) {
    if (!this.char) return;
    this.t += dt;
    const c = this.char;
    const P = this.game.player;
    const item = st.item;
    for (const k in this.items) this.items[k].visible = false;
    this.lantern.intensity = st.lantern ? 1.2 : 0;
    if (this.items.lantern) this.items.lantern.visible = !!st.lantern;
    // movement bob & sway
    const sp = st.moveSpeed;
    this.bob += dt * (sp > 0.2 ? sp * 2.1 : 0);
    const bobA = Math.min(1, sp / 5);
    const bx = Math.sin(this.bob) * 0.012 * bobA, by = -Math.abs(Math.cos(this.bob)) * 0.014 * bobA;
    this.swayX += (-st.mouseDX * 0.0006 - this.swayX) * Math.min(1, dt * 8);
    this.swayY += (st.mouseDY * 0.0006 - this.swayY) * Math.min(1, dt * 8);
    const breathe = Math.sin(this.t * 1.6) * 0.004;
    const off = V(bx + this.swayX, by + this.swayY + breathe - (st.pitch || 0) * 0.03, 0);
    if (this.action) this.actionT += dt;
    const a = this.action, at = this.actionT;
    const done = (d) => { if (a && at > d) { this.action = null; } };
    let R = null, L = null; // {pos, pole, up, fingers}
    let gripR = 0.95, gripL = 0.9;
    const lerp = (p, q, t) => p.clone().lerp(q, THREE.MathUtils.smoothstep(t, 0, 1));
    if (st.carrying) {
      R = { pos: V(0.2, -0.3, -0.45), pole: V(1, -0.6, 0.4), up: V(0, 0, -1), fingers: V(-0.3, 1, 0) };
      L = { pos: V(-0.2, -0.3, -0.45), pole: V(-1, -0.6, 0.4), up: V(0, 0, -1), fingers: V(0.3, 1, 0) };
      gripR = gripL = 0.55;
    } else if (st.station === 'helm') {
      const w = st.wheel || 0;
      R = { pos: V(0.22 + Math.sin(w) * 0.05, -0.28 + Math.cos(w) * 0.04, -0.5), pole: V(1, -1, 0.3), up: V(0, 1, 0.2), fingers: V(-1, 0, -0.3) };
      L = { pos: V(-0.22 + Math.sin(w) * 0.05, -0.28 - Math.cos(w) * 0.04, -0.5), pole: V(-1, -1, 0.3), up: V(0, 1, 0.2), fingers: V(1, 0, -0.3) };
    } else if (st.station === 'capstan') {
      const k = Math.sin(this.t * 4) * 0.05;
      R = { pos: V(0.18, -0.35 + k, -0.45), pole: V(1, -1, 0.3), up: V(0, 0, -1), fingers: V(-0.2, -1, 0) };
      L = { pos: V(-0.18, -0.35 + k, -0.45), pole: V(-1, -1, 0.3), up: V(0, 0, -1), fingers: V(0.2, -1, 0) };
    } else if (st.station === 'cannon') {
      R = { pos: V(0.25, -0.38, -0.42), pole: V(1, -1, 0.3), up: V(0, 0.3, -1), fingers: V(-0.2, -1, 0) };
      L = { pos: V(-0.25, -0.38, -0.42), pole: V(-1, -1, 0.3), up: V(0, 0.3, -1), fingers: V(0.2, -1, 0) };
    } else if (st.swimming) {
      const s = this.t * 3;
      R = { pos: V(0.25 + Math.sin(s) * 0.12, -0.32, -0.45 - Math.cos(s) * 0.12), pole: V(1, -1, 0), up: V(0, 0, -1), fingers: V(0.5, -0.4, -1) };
      L = { pos: V(-0.25 - Math.sin(s) * 0.12, -0.32, -0.45 - Math.cos(s) * 0.12), pole: V(-1, -1, 0), up: V(0, 0, -1), fingers: V(-0.5, -0.4, -1) };
      gripR = gripL = 0.2;
    } else if (item === 'sword') {
      this.items.sword.visible = true;
      let pos = V(0.3, -0.35, -0.48), up = V(0.24, 0.62, -0.75), fingers = V(-0.7, -0.4, -0.3);
      if (st.blocking) { pos = V(0.05, -0.12, -0.45); up = V(-1, 0.15, -0.2); fingers = V(0, -0.6, -1); }
      if (a === 'swing1') { const t = at / 0.42; pos = lerp(V(0.45, -0.05, -0.35), V(-0.35, -0.3, -0.45), t); up = lerp(V(0.5, 0.6, -0.6), V(-0.9, -0.1, -0.4), t); done(0.45); }
      if (a === 'swing2') { const t = at / 0.42; pos = lerp(V(-0.35, -0.05, -0.4), V(0.45, -0.35, -0.4), t); up = lerp(V(-0.6, 0.6, -0.5), V(0.9, -0.2, -0.4), t); done(0.45); }
      if (a === 'swing3') { const t = at / 0.55; pos = lerp(V(0.15, 0.15, -0.3), V(0.05, -0.45, -0.55), t); up = lerp(V(0, 0.9, 0.4), V(0, -0.5, -1), t); done(0.58); }
      if (a === 'lunge') { const t = Math.min(1, at / 0.25); pos = lerp(V(0.2, -0.28, -0.4), V(0.08, -0.2, -0.85), t); up = V(0, 0.1, -1); done(0.6); }
      R = { pos, pole: V(1, -1, 0.5), up, fingers };
      L = { pos: V(-0.32, -0.48, -0.36), pole: V(-1, -1, 0.3), up: V(0, 0.6, -1), fingers: V(0.5, -0.5, -0.4) };
      gripL = 0.35;
    } else if (item === 'pistol') {
      this.items.pistol.visible = true;
      const ads = st.aiming;
      let pos = ads ? V(0.0, -0.13, -0.42) : V(0.22, -0.24, -0.48);
      let up = V(0, 0.05, -1);
      if (a === 'fire') { const t = at / 0.3; const k = Math.sin(Math.min(1, t) * Math.PI); pos = pos.clone().add(V(0, k * 0.05, k * 0.08)); up = V(0, 0.05 + k * 0.7, -1); done(0.32); }
      if (a === 'reload') { const t = at / 1.2; const k = Math.sin(Math.min(1, t) * Math.PI); pos = pos.clone().add(V(-0.1 * k, -0.12 * k, 0)); up = V(0.4 * k, 0.6 * k + 0.05, -1); done(1.25); }
      R = { pos, pole: V(1, -1, 0.2), up, fingers: V(0, -1, 0) };
      L = ads ? { pos: V(-0.06, -0.19, -0.38), pole: V(-1, -1, 0.3), up: V(0.3, 0.2, -1), fingers: V(1, -0.3, 0) } : { pos: V(-0.32, -0.5, -0.36), pole: V(-1, -1, 0.3), up: V(0, 0.6, -1), fingers: V(0.5, -0.5, -0.4) };
      gripL = ads ? 0.8 : 0.35;
    } else if (item === 'shovel') {
      this.items.shovel.visible = true;
      let k = 0;
      if (a === 'dig') { const t = at / 0.7; k = Math.sin(Math.min(1, t) * Math.PI); done(0.72); }
      const base = V(0.12, -0.5 + k * 0.22, -0.42 - k * 0.1);
      R = { pos: base, pole: V(1, -1, 0.4), up: V(0.15, -0.2 - k * 0.6, -1).normalize(), fingers: V(-1, 0, 0) };
      L = { pos: base.clone().add(V(-0.08, 0.2 - k * 0.05, -0.25)), pole: V(-1, -1, 0.3), up: V(0.15, -0.2 - k * 0.6, -1), fingers: V(1, 0, 0) };
    } else if (item === 'bucket') {
      this.items.bucket.visible = true;
      this.items.bucket.userData.water.visible = !!st.bucketFull;
      let pos = V(0.24, -0.45, -0.42);
      if (a === 'scoop') { const t = at / 0.6; const k = Math.sin(Math.min(1, t) * Math.PI); pos = pos.clone().add(V(0, -0.25 * k, -0.1 * k)); done(0.62); }
      if (a === 'throw') { const t = at / 0.6; const k = Math.sin(Math.min(1, t) * Math.PI); pos = pos.clone().add(V(-0.1 * k, 0.25 * k, -0.15 * k)); done(0.62); }
      R = { pos, pole: V(1, -1, 0.4), up: V(0, 0, -1), fingers: V(0, -1, 0) };
      L = a === 'throw' ? { pos: pos.clone().add(V(-0.15, -0.05, 0)), pole: V(-1, -1, 0.3), up: V(0, 0, -1), fingers: V(0, -1, 0) } : null;
    } else if (item === 'planks') {
      this.items.planks.visible = true; this.items.hammer.visible = true;
      let k = 0;
      if (a === 'hammer') { const t = (at % 0.35) / 0.35; k = Math.sin(t * Math.PI); if (at > 0.36) this.action = null; }
      R = { pos: V(0.22, -0.22 + k * 0.1, -0.48), pole: V(1, -1, 0.3), up: V(0.2, 0.7 - k * 1.2, -0.6), fingers: V(-1, 0, 0) };
      L = { pos: V(-0.2, -0.32, -0.5), pole: V(-1, -1, 0.3), up: V(1, 0, -0.2), fingers: V(0, -1, 0) };
    } else if (item === 'banana') {
      this.items.banana.visible = true;
      let pos = V(0.2, -0.3, -0.42);
      if (a === 'eat') { const t = at / 1.0; const k = Math.sin(Math.min(1, t) * Math.PI); pos = lerp(pos, V(0.04, -0.12, -0.18), k); done(1.0); }
      R = { pos, pole: V(1, -1, 0.3), up: V(-0.4, 0.8, -0.3), fingers: V(-1, 0, 0) };
    } else if (item === 'spyglass') {
      this.items.spyglass.visible = true;
      const ads = st.aiming;
      R = { pos: ads ? V(0.03, -0.1, -0.2) : V(0.22, -0.32, -0.45), pole: V(1, -1, 0.3), up: ads ? V(0, 0, -1) : V(-0.2, 0.3, -1), fingers: V(-1, 0, 0) };
      L = ads ? { pos: V(-0.03, -0.11, -0.36), pole: V(-1, -1, 0.3), up: V(0, 0, -1), fingers: V(1, 0, 0) } : null;
    } else if (item === 'tankard') {
      this.items.tankard.visible = true;
      let pos = V(0.2, -0.3, -0.42), up = V(0, 1, 0);
      if (a === 'drink') { const t = at / 1.4; const k = Math.sin(Math.min(1, t) * Math.PI); pos = lerp(pos, V(0.02, -0.08, -0.14), k); up = lerp(V(0, 1, 0), V(0, -0.3, -1), k); done(1.4); }
      R = { pos, pole: V(1, -1, 0.3), up, fingers: V(-1, 0, 0) };
    } else {
      // empty hands relaxed
      R = { pos: V(0.3, -0.55, -0.35), pole: V(1, -1, 0.3), up: V(0, 0.5, -1), fingers: V(-0.3, -1, 0) };
      gripR = 0.3;
    }
    if (st.lantern && !st.carrying && !L) L = { pos: V(-0.28, -0.3, -0.42), pole: V(-1, -1, 0.2), up: V(0, 1, 0), fingers: V(1, 0, -0.3) };
    if (!L) L = { pos: V(-0.34, -0.62, -0.3), pole: V(-1, -1, 0.3), up: V(0, 0.6, -1), fingers: V(0.5, -0.5, -0.4) };
    c.anim.gripOverride = [gripL, gripR];
    c.anim.ik = null;
    c.anim.update(dt);
    c.root.updateMatrixWorld(true);
    for (const [S, tg] of [['R', R], ['L', L]]) {
      if (!tg) continue;
      const pos = tg.pos.clone().add(off);
      solveTwoBone(c.bones['upperArm' + S], c.bones['forearm' + S], c.bones['hand' + S], pos, tg.pole.clone().normalize(), this._handQuat(S, tg.up, tg.fingers.clone().normalize()));
    }
  }
}
