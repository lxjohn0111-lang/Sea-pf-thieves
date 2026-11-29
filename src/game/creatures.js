// Sharks that hunt pirates who linger in deep water.
import * as THREE from '../../lib/three.module.min.js';
import { waterHeight } from '../gfx/waves.js';

function sharkMesh() {
  const g = new THREE.Group();
  const prof = [];
  for (let i = 0; i <= 16; i++) { const t = i / 16; const r = Math.sin(Math.pow(t, 0.75) * Math.PI) * 0.42 * (1 - t * 0.35); prof.push(new THREE.Vector2(Math.max(0.01, r), t * 3.2 - 1.6)); }
  const body = new THREE.LatheGeometry(prof, 14);
  body.rotateX(Math.PI / 2);
  body.scale(1, 0.8, 1);
  const col = new Float32Array(body.attributes.position.count * 3);
  for (let i = 0; i < body.attributes.position.count; i++) { const y = body.attributes.position.getY(i); const c = y < -0.05 ? [0.86, 0.86, 0.82] : [0.28, 0.34, 0.4]; col.set(c, i * 3); }
  body.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  const finMat = new THREE.MeshStandardMaterial({ color: 0x3a4652, roughness: 0.6, side: THREE.DoubleSide });
  const b = new THREE.Mesh(body, mat); b.castShadow = true; g.add(b);
  const tri = (a, b2, c) => { const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b2, ...c], 3)); t.computeVertexNormals(); return new THREE.Mesh(t, finMat); };
  g.add(tri([0, 0.3, 0.3], [0, 0.95, -0.25], [0, 0.28, -0.45]));
  g.add(tri([0.3, -0.1, 0.5], [0.95, -0.35, -0.05], [0.25, -0.12, 0.05]));
  g.add(tri([-0.3, -0.1, 0.5], [-0.95, -0.35, -0.05], [-0.25, -0.12, 0.05]));
  const tail = new THREE.Group(); tail.position.z = -1.55;
  tail.add(tri([0, 0, 0.1], [0, 0.75, -0.55], [0, 0.05, -0.2]));
  tail.add(tri([0, 0, 0.1], [0, -0.5, -0.4], [0, -0.05, -0.2]));
  g.add(tail);
  g.userData.tail = tail;
  // eyes
  for (const sx of [1, -1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.2 })); e.position.set(sx * 0.2, 0.08, 1.05); g.add(e); }
  return g;
}

export class Creatures {
  constructor(game) {
    this.game = game;
    this.sharks = [];
    this.deepT = 0;
    game.events.on('melee', ({ pos, fwd, range }) => { for (const s of this.sharks) { const to = s.pos.clone().sub(pos); if (to.length() < range + 1.2 && to.setY(0).normalize().dot(fwd) > 0) this._hurt(s, 40); } });
    game.events.on('shot', ({ origin, dir }) => { for (const s of this.sharks) { const t = s.pos.clone().sub(origin).dot(dir); if (t > 0 && origin.clone().addScaledVector(dir, t).distanceTo(s.pos) < 0.8) this._hurt(s, 55); } });
  }
  _hurt(s, d) {
    if (s.dead) return;
    s.hp -= d; s.state = 'flee'; s.t = 0;
    this.game.fx.smallSplash(s.pos);
    this.game.ui.hitMarker(s.hp <= 0);
    this.game.audio.play('hit', s.pos);
    if (s.hp <= 0) { s.dead = true; s.t = 0; this.game.stats.kills = (this.game.stats.kills || 0) + 1; this.game.ui.toast('The shark retreats to the deep for good.'); }
  }
  update(dt) {
    const g = this.game, P = g.player;
    const pw = P.worldPos(new THREE.Vector3());
    const swimming = P.mode === 'swim' && g.world.depthAt(pw.x, pw.z) > 9 && g.save.tutorialDone;
    this.deepT = swimming ? this.deepT + dt : Math.max(0, this.deepT - dt * 2);
    if (this.deepT > 9 && this.sharks.length < 1 + (g.settings.difficulty === 'hard' ? 1 : 0)) {
      const a = Math.random() * 6.28;
      const m = sharkMesh();
      g.scene.add(m);
      this.sharks.push({ mesh: m, pos: pw.clone().add(new THREE.Vector3(Math.cos(a) * 30, -2, Math.sin(a) * 30)), yaw: 0, hp: 110, state: 'circle', t: 0, ang: a, cd: 0 });
      g.ui.toast('🦈 A fin cuts through the water... get out of the sea!');
    }
    for (const s of [...this.sharks]) {
      s.t += dt; s.cd -= dt;
      const wh = waterHeight(s.pos.x, s.pos.z);
      let target;
      if (s.dead) {
        s.pos.y -= dt * 1.5; s.mesh.rotation.z = Math.min(Math.PI, s.mesh.rotation.z + dt * 2);
        if (s.t > 6) { g.scene.remove(s.mesh); this.sharks.splice(this.sharks.indexOf(s), 1); }
        s.mesh.position.copy(s.pos); continue;
      }
      if (!swimming && this.deepT <= 0) s.state = 'leave';
      if (s.state === 'circle') {
        s.ang += dt * 0.45;
        target = pw.clone().add(new THREE.Vector3(Math.cos(s.ang) * 9, 0, Math.sin(s.ang) * 9)); target.y = wh - 0.35;
        if (s.t > 5 + Math.random() * 3) { s.state = 'charge'; s.t = 0; }
      } else if (s.state === 'charge') {
        target = pw.clone(); target.y = wh - 0.7;
        if (s.pos.distanceTo(new THREE.Vector3(pw.x, wh - 0.7, pw.z)) < 1.7 && s.cd <= 0 && P.mode === 'swim') {
          P.damage(18, 'shark', s.pos); s.cd = 2; s.state = 'flee'; s.t = 0; g.fx.smallSplash(s.pos); g.audio.play('splash', s.pos, 0.6);
        }
        if (s.t > 6) { s.state = 'circle'; s.t = 0; }
      } else if (s.state === 'flee') {
        const away = s.pos.clone().sub(pw).setY(0).normalize();
        target = s.pos.clone().addScaledVector(away, 10); target.y = wh - 1.5;
        if (s.t > 2.5) { s.state = 'circle'; s.t = 0; s.ang = Math.atan2(s.pos.z - pw.z, s.pos.x - pw.x); }
      } else {
        const away = s.pos.clone().sub(pw).setY(0).normalize();
        target = s.pos.clone().addScaledVector(away, 10); target.y = wh - 5;
        if (s.pos.distanceTo(pw) > 80) { g.scene.remove(s.mesh); this.sharks.splice(this.sharks.indexOf(s), 1); continue; }
      }
      const to = target.sub(s.pos);
      const sp = s.state === 'charge' ? 8 : 5;
      const want = Math.atan2(to.x, to.z);
      let dy = want - s.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      s.yaw += dy * Math.min(1, dt * 2.5);
      s.pos.x += Math.sin(s.yaw) * sp * dt; s.pos.z += Math.cos(s.yaw) * sp * dt;
      s.pos.y += THREE.MathUtils.clamp(to.y, -2, 2) * dt * 2;
      if (s.pos.y > wh - 0.25) s.pos.y = wh - 0.25;
      s.mesh.position.copy(s.pos);
      s.mesh.rotation.set(0, s.yaw, -dy * 0.4);
      s.mesh.userData.tail.rotation.y = Math.sin(g.time * (s.state === 'charge' ? 12 : 6)) * 0.4;
      if (Math.random() < dt * 2 && s.pos.y > wh - 0.5) g.fx.foamAt(s.pos.x, s.pos.z, 1.2, 1.2);
    }
  }
}
