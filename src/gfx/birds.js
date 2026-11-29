// Seagulls that circle above floating loot and shipwrecks (a visual cue for treasure at sea).
import * as THREE from '../../lib/three.module.min.js';

function gullGeometry() {
  const g = new THREE.BufferGeometry();
  // body + two wings (each wing has inner and outer segments for flapping)
  const v = [
    // body
    0, 0, 0.35, 0.06, 0, -0.1, -0.06, 0, -0.1,
    0, 0.05, -0.05, 0.06, 0, -0.1, -0.06, 0, -0.1,
    // left wing inner, outer
    0.04, 0, 0.1, 0.45, 0, 0.02, 0.04, 0, -0.08,
    0.45, 0, 0.02, 0.9, 0, -0.08, 0.45, 0, -0.12,
    // right wing inner, outer
    -0.04, 0, 0.1, -0.04, 0, -0.08, -0.45, 0, 0.02,
    -0.45, 0, 0.02, -0.45, 0, -0.12, -0.9, 0, -0.08,
    // tail
    0.05, 0, -0.1, 0, 0, -0.3, -0.05, 0, -0.1,
  ];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  // flap weight: 0 body, 0.5 inner tip, 1 outer tip
  const w = [];
  for (let i = 0; i < v.length / 3; i++) w.push(Math.min(1, Math.abs(v[i * 3]) / 0.9));
  g.setAttribute('aFlap', new THREE.Float32BufferAttribute(w, 1));
  g.computeVertexNormals();
  return g;
}

export class Birds {
  constructor(scene) {
    this.max = 60;
    const mat = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.8, side: THREE.DoubleSide });
    this.uniforms = { uTime: { value: 0 } };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = this.uniforms.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFlap; uniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = uTime * 7.0 + float(gl_InstanceID) * 1.7;
          transformed.y += sin(ph) * aFlap * 0.35;`);
    };
    this.mesh = new THREE.InstancedMesh(gullGeometry(), mat, this.max);
    this.mesh.count = 0; this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.flocks = [];
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
  }
  update(dt, t, targets, cam) {
    this.uniforms.uTime.value = t;
    let k = 0;
    for (const T of targets) {
      if (k >= this.max) break;
      if (T.distanceTo(cam) > 900) continue;
      const n = 3;
      for (let i = 0; i < n && k < this.max; i++) {
        const a = t * (0.35 + i * 0.07) + i * 2.1 + T.x * 0.01;
        const r = 7 + i * 3;
        const x = T.x + Math.cos(a) * r, z = T.z + Math.sin(a) * r, y = T.y + 14 + i * 2.5 + Math.sin(t * 0.8 + i) * 1.5;
        this._e.set(0, -a, 0.35);
        this._q.setFromEuler(this._e);
        this._m.compose(this._p.set(x, y, z), this._q, this._s);
        this.mesh.setMatrixAt(k++, this._m);
      }
    }
    this.mesh.count = k;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
