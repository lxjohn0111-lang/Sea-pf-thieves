// Particles & effects: splashes, smoke, fire, sparks, splinters, wakes, rain, muzzle flashes.
import * as THREE from '../../lib/three.module.min.js';
import { TEX } from './textures.js';
import { waterHeight } from './waves.js';
import { M } from '../world/props.js';

function spriteTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); return t;
}

class PointPool {
  constructor(scene, max, blending, depthWrite = false) {
    this.max = max; this.n = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.grow = new Float32Array(max); this.drag = new Float32Array(max); this.grav = new Float32Array(max); this.base = new Float32Array(max * 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: spriteTex() }, uScale: { value: 600 } },
      transparent: true, depthWrite, blending,
      vertexShader: `attribute vec4 aCol; attribute float aSize; uniform float uScale; varying vec4 vCol;
        void main(){ vCol = aCol; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = aSize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uTex; varying vec4 vCol; void main(){ vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(vCol.rgb, vCol.a * t.a); if (gl_FragColor.a < 0.01) discard; }`,
    });
    this.mat = mat;
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, life, size, r, g, b, a, grow = 1, drag = 0.5, grav = 0) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.maxLife[i] = life; this.size[i] = size; this.grow[i] = grow; this.drag[i] = drag; this.grav[i] = grav;
    this.base[i * 4] = r; this.base[i * 4 + 1] = g; this.base[i * 4 + 2] = b; this.base[i * 4 + 3] = a;
  }
  update(dt) {
    let i = 0;
    while (i < this.n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this._kill(i); continue; }
      const d = Math.exp(-this.drag[i] * dt);
      this.vel[i * 3] *= d; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * d - this.grav[i] * dt; this.vel[i * 3 + 2] *= d;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      const t = this.life[i] / this.maxLife[i];
      const fade = Math.min(1, t * 2.5) * Math.min(1, (1 - t) * 10 + 0.2);
      this.col[i * 4] = this.base[i * 4]; this.col[i * 4 + 1] = this.base[i * 4 + 1]; this.col[i * 4 + 2] = this.base[i * 4 + 2]; this.col[i * 4 + 3] = this.base[i * 4 + 3] * fade;
      i++;
    }
    this.geo.setDrawRange(0, this.n);
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.aCol.needsUpdate = true; this.geo.attributes.aSize.needsUpdate = true;
  }
  _kill(i) {
    const j = --this.n;
    if (i === j) return;
    const cp = (arr, k) => { for (let q = 0; q < k; q++) arr[i * k + q] = arr[j * k + q]; };
    cp(this.pos, 3); cp(this.vel, 3); cp(this.col, 4); cp(this.base, 4);
    this.life[i] = this.life[j]; this.maxLife[i] = this.maxLife[j]; this.size[i] = this.size[j]; this.grow[i] = this.grow[j]; this.drag[i] = this.drag[j]; this.grav[i] = this.grav[j];
  }
}

export class FX {
  constructor(scene, camera) {
    this.scene = scene; this.camera = camera;
    this.smoke = new PointPool(scene, 1500, THREE.NormalBlending);
    this.add = new PointPool(scene, 1500, THREE.AdditiveBlending);
    this.water = new PointPool(scene, 2500, THREE.NormalBlending);
    // splinter debris (instanced boxes)
    this.debrisMax = 300;
    this.debris = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.05, 0.35), M.wood, this.debrisMax);
    this.debris.count = 0; this.debris.frustumCulled = false; this.debris.castShadow = false;
    scene.add(this.debris);
    this.dlist = [];
    // foam decals on water (instanced planes)
    this.foamMax = 900;
    const fg = new THREE.PlaneGeometry(1, 1); fg.rotateX(-Math.PI / 2);
    this.foamAlpha = new Float32Array(this.foamMax);
    fg.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(this.foamAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    const fm = new THREE.ShaderMaterial({
      uniforms: { uFoam: { value: TEX.foam }, uTex: { value: spriteTex() } },
      transparent: true, depthWrite: false,
      vertexShader: `attribute float aAlpha; varying float vA; varying vec2 vUv; varying vec2 vW;
        void main(){ vA = aAlpha; vUv = uv; vec4 w = modelMatrix * instanceMatrix * vec4(position,1.0); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform sampler2D uFoam, uTex; varying float vA; varying vec2 vUv; varying vec2 vW;
        void main(){ float f = texture2D(uFoam, vW * 0.12).r; float m = texture2D(uTex, vUv).a; float a = smoothstep(0.25, 0.8, f * m * 1.6) * vA; if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.95), a * 0.85); }`,
    });
    this.foam = new THREE.InstancedMesh(fg, fm, this.foamMax);
    this.foam.count = 0; this.foam.frustumCulled = false; this.foam.renderOrder = 3;
    scene.add(this.foam);
    this.flist = [];
    // rain
    const rn = 2500;
    const rp = new Float32Array(rn * 6);
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x9ab0c0, transparent: true, opacity: 0.35 }));
    this.rain.frustumCulled = false; this.rain.visible = false;
    this.rainPos = rp; this.rainN = rn;
    for (let i = 0; i < rn; i++) { rp[i * 6] = (Math.random() - 0.5) * 60; rp[i * 6 + 1] = Math.random() * 40; rp[i * 6 + 2] = (Math.random() - 0.5) * 60; }
    scene.add(this.rain);
    // muzzle flash light
    this.flash = new THREE.PointLight(0xffb060, 0, 30, 2);
    scene.add(this.flash);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._p = new THREE.Vector3(); this._e = new THREE.Euler();
  }
  splash(p, s = 1) {
    for (let i = 0; i < 40 * s; i++) {
      const a = Math.random() * 6.28, sp = (1 + Math.random() * 3) * s;
      this.water.emit(p.x + Math.cos(a) * 0.3 * s, p.y, p.z + Math.sin(a) * 0.3 * s, Math.cos(a) * sp * 0.6, 4 + Math.random() * 7 * s, Math.sin(a) * sp * 0.6, 0.8 + Math.random() * 0.8, 0.5 + Math.random() * 0.8 * s, 0.9, 0.95, 1, 0.8, 0.6 * s, 0.3, 9.8);
    }
    for (let i = 0; i < 8 * s; i++) this.water.emit(p.x, p.y + 0.5, p.z, (Math.random() - 0.5) * 2, 1 + Math.random() * 2, (Math.random() - 0.5) * 2, 1.5, 1.5 * s, 0.85, 0.92, 0.95, 0.4, 2.5 * s, 1, 0.5);
    this.foamAt(p.x, p.z, 4 * s, 3);
  }
  smallSplash(p) { for (let i = 0; i < 10; i++) this.water.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 2, 2 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.6, 0.25, 0.9, 0.95, 1, 0.7, 0.2, 0.4, 9.8); }
  smokePuff(p, dir, s = 1, dark = 0.6) {
    for (let i = 0; i < 18 * s; i++) {
      const sp = Math.random() * 3;
      this.smoke.emit(p.x, p.y, p.z, dir.x * (6 + sp * 3) + (Math.random() - 0.5) * 1.5, dir.y * 6 + Math.random() * 1.2 + 0.5, dir.z * (6 + sp * 3) + (Math.random() - 0.5) * 1.5, 1.6 + Math.random() * 1.6, 0.6 * s, dark, dark, dark * 0.97, 0.55, 1.6 * s, 2.2, -0.3);
    }
  }
  muzzle(p, dir, s = 1) {
    this.smokePuff(p, dir, s, 0.75);
    for (let i = 0; i < 16 * s; i++) this.add.emit(p.x, p.y, p.z, dir.x * (8 + Math.random() * 10) + (Math.random() - 0.5) * 3, dir.y * 8 + (Math.random() - 0.5) * 3, dir.z * (8 + Math.random() * 10) + (Math.random() - 0.5) * 3, 0.12 + Math.random() * 0.1, 0.5 * s, 1, 0.7, 0.3, 1, 2, 3, 0);
    this.flash.position.copy(p); this.flash.intensity = 40 * s; this.flashT = 0.08;
  }
  explosion(p, s = 1) {
    for (let i = 0; i < 40 * s; i++) { const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize().multiplyScalar(4 + Math.random() * 8); this.add.emit(p.x, p.y, p.z, v.x, v.y, v.z, 0.3 + Math.random() * 0.4, 1.2 * s, 1, 0.55, 0.2, 1, 3, 2.5, 0); }
    this.smokePuff(p, new THREE.Vector3(0, 0.4, 0), 2 * s, 0.25);
    this.splinters(p, 16 * s);
    this.flash.position.copy(p); this.flash.intensity = 80 * s; this.flashT = 0.15;
  }
  sparks(p, n = 10) { for (let i = 0; i < n; i++) this.add.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 6, Math.random() * 4, (Math.random() - 0.5) * 6, 0.3 + Math.random() * 0.3, 0.08, 1, 0.8, 0.4, 1, 0, 1, 9.8); }
  dust(p, n = 8, col = [0.75, 0.65, 0.5]) { for (let i = 0; i < n; i++) this.smoke.emit(p.x + (Math.random() - 0.5) * 0.4, p.y, p.z + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 1.5, Math.random() * 1.5, (Math.random() - 0.5) * 1.5, 0.8 + Math.random() * 0.5, 0.25, col[0], col[1], col[2], 0.6, 0.6, 2, 1); }
  bones(p, n = 12) { for (let i = 0; i < n; i++) this.smoke.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 4, Math.random() * 4, (Math.random() - 0.5) * 4, 0.8, 0.12, 0.85, 0.82, 0.7, 1, 0, 1, 9.8); }
  ghost(p, n = 20) { for (let i = 0; i < n; i++) this.add.emit(p.x + (Math.random() - 0.5), p.y + Math.random() * 1.8, p.z + (Math.random() - 0.5), (Math.random() - 0.5), 1 + Math.random(), (Math.random() - 0.5), 1 + Math.random(), 0.4, 0.3, 1, 0.7, 0.8, 0.3, 1, -0.2); }
  coins(p, n = 20) { for (let i = 0; i < n; i++) this.add.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 3, 0.9, 0.12, 1, 0.8, 0.25, 1, 0, 0.5, 9.8); }
  fire(p, s = 1) {
    this.add.emit(p.x + (Math.random() - 0.5) * 0.2 * s, p.y, p.z + (Math.random() - 0.5) * 0.2 * s, (Math.random() - 0.5) * 0.3, 1 + Math.random() * 1.2, (Math.random() - 0.5) * 0.3, 0.4 + Math.random() * 0.3, 0.35 * s, 1, 0.5 + Math.random() * 0.2, 0.15, 0.8, -0.3, 1, 0);
    if (Math.random() < 0.2) this.smoke.emit(p.x, p.y + 0.5 * s, p.z, (Math.random() - 0.5) * 0.3, 1.2, (Math.random() - 0.5) * 0.3, 2, 0.3 * s, 0.2, 0.2, 0.2, 0.35, 0.6, 0.5, -0.1);
  }
  splinters(p, n = 12) {
    for (let i = 0; i < n; i++) {
      if (this.dlist.length >= this.debrisMax) this.dlist.shift();
      this.dlist.push({ p: p.clone(), v: new THREE.Vector3((Math.random() - 0.5) * 10, 3 + Math.random() * 7, (Math.random() - 0.5) * 10), r: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6), w: new THREE.Vector3((Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20), life: 4 + Math.random() * 3, s: 0.6 + Math.random() * 1.2 });
    }
  }
  foamAt(x, z, size = 2, life = 2.5) {
    if (this.flist.length >= this.foamMax) this.flist.shift();
    this.flist.push({ x, z, size, grow: size * 0.25, life, max: life, rot: Math.random() * 6.28 });
  }
  wake(ship, dt) {
    const sp = Math.abs(ship.speed);
    if (sp < 0.8) return;
    ship._wakeT = (ship._wakeT || 0) - dt;
    if (ship._wakeT > 0) return;
    ship._wakeT = 0.12;
    const S = ship.S;
    const st = ship.toWorld(this._p.set(0, 0, S.z(0.02)), new THREE.Vector3());
    this.foamAt(st.x, st.z, 1.6 + sp * 0.12, 5 + sp * 0.3);
    for (const sx of [1, -1]) {
      const bw = ship.toWorld(this._p.set(sx * S.B * 0.35, 0, S.z(0.85)), new THREE.Vector3());
      this.foamAt(bw.x, bw.z, 1 + sp * 0.08, 3.5);
      if (Math.random() < sp * 0.06) {
        const v = ship.forward(new THREE.Vector3()).multiplyScalar(sp * 0.4);
        const sd = new THREE.Vector3(Math.cos(ship.heading) * sx, 0, -Math.sin(ship.heading) * sx).multiplyScalar(2);
        for (let i = 0; i < 4; i++) this.water.emit(bw.x, waterHeight(bw.x, bw.z) + 0.3, bw.z, v.x + sd.x + (Math.random() - 0.5), 1.5 + Math.random() * 2 * (sp / 10), v.z + sd.z + (Math.random() - 0.5), 0.8, 0.5, 0.92, 0.96, 1, 0.6, 0.8, 0.8, 9.8);
      }
    }
  }
  update(dt, cam, storm) {
    this.smoke.update(dt); this.add.update(dt); this.water.update(dt);
    const sc = (window.innerHeight || 800) * 0.75;
    this.smoke.mat.uniforms.uScale.value = sc; this.add.mat.uniforms.uScale.value = sc; this.water.mat.uniforms.uScale.value = sc;
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.flash.intensity = 0; }
    // debris
    let k = 0;
    for (let i = this.dlist.length - 1; i >= 0; i--) {
      const d = this.dlist[i];
      d.life -= dt;
      if (d.life <= 0) { this.dlist.splice(i, 1); continue; }
      const wh = waterHeight(d.p.x, d.p.z);
      if (d.p.y > wh) { d.v.y -= 9.8 * dt; d.r.addScaledVector(d.w, dt); }
      else { d.v.multiplyScalar(0.9); d.v.y = (wh - d.p.y) * 3; d.w.multiplyScalar(0.95); }
      d.p.addScaledVector(d.v, dt);
    }
    for (const d of this.dlist) {
      this._q.setFromEuler(this._e.set(d.r.x, d.r.y, d.r.z));
      this._m.compose(d.p, this._q, this._s.setScalar(d.s));
      this.debris.setMatrixAt(k++, this._m);
    }
    this.debris.count = k; this.debris.instanceMatrix.needsUpdate = true;
    // foam
    k = 0;
    for (let i = this.flist.length - 1; i >= 0; i--) { const f = this.flist[i]; f.life -= dt; f.size += f.grow * dt; if (f.life <= 0) this.flist.splice(i, 1); }
    for (const f of this.flist) {
      const y = waterHeight(f.x, f.z) + 0.06;
      this._q.setFromAxisAngle(this._p.set(0, 1, 0), f.rot);
      this._m.compose(this._p.set(f.x, y, f.z), this._q, this._s.set(f.size, 1, f.size));
      this.foam.setMatrixAt(k, this._m);
      this.foamAlpha[k] = Math.min(1, f.life / f.max * 1.5);
      k++;
    }
    this.foam.count = k; this.foam.instanceMatrix.needsUpdate = true; this.foam.geometry.attributes.aAlpha.needsUpdate = true;
    // rain
    this.rain.visible = storm > 0.25;
    if (this.rain.visible) {
      const rp = this.rainPos;
      for (let i = 0; i < this.rainN; i++) {
        let y = rp[i * 6 + 1] - dt * 28;
        if (y < -5) { y = 35; rp[i * 6] = (Math.random() - 0.5) * 60; rp[i * 6 + 2] = (Math.random() - 0.5) * 60; }
        rp[i * 6 + 1] = y; rp[i * 6 + 3] = rp[i * 6] + 0.25; rp[i * 6 + 4] = y + 0.9; rp[i * 6 + 5] = rp[i * 6 + 2] + 0.1;
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
      this.rain.position.set(cam.x, cam.y - 15, cam.z);
      this.rain.material.opacity = 0.35 * storm;
    }
  }
}
