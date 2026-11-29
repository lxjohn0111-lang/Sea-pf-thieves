// Three.js side of the character system: worker pool, skinned meshes, materials.
import * as THREE from '../../lib/three.module.min.js';

// ---------------- worker pool + cache ----------------
class CharFactory {
  constructor(n = Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 4) - 1))) {
    this.workers = [];
    this.queue = [];
    this.pending = new Map();
    this.cache = new Map();
    this.nextId = 1;
    this.mainThread = false; // fallback when workers are unavailable (sandboxed pages)
    this.anyWorked = false;
    try {
      // single-file builds inline the worker as <script type="text/plain" id="charworker">
      const inl = typeof document !== 'undefined' && document.getElementById('charworker');
      const blobURL = inl ? URL.createObjectURL(new Blob([inl.textContent], { type: 'text/javascript' })) : null;
      for (let i = 0; i < n; i++) {
        const w = blobURL ? new Worker(blobURL) : new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
        w.busy = false;
        w.onmessage = (e) => {
          const { id, r, error } = e.data;
          this.anyWorked = true;
          const p = this.pending.get(id);
          this.pending.delete(id);
          w.busy = false; w.job = null;
          if (p) { if (error) { console.error('char gen error', error); p.reject(error); } else p.resolve(r); }
          this._pump();
        };
        w.onerror = (e) => { e.preventDefault?.(); this._workerFailed(w); };
        this.workers.push(w);
      }
    } catch (e) { this.mainThread = true; }
    // if nothing comes back for a long time, assume workers are blocked
    this._watch = setTimeout(() => { if (!this.anyWorked && this.pending.size) this._goMain(); }, 20000);
  }
  _workerFailed(w) {
    const job = w.job;
    w.dead = true; w.busy = false;
    if (job) { this.pending.delete(job.id); this.queue.unshift(job); }
    if (this.workers.every((x) => x.dead)) this._goMain(); else this._pump();
  }
  _goMain() {
    if (this.mainThread) return;
    this.mainThread = true;
    for (const w of this.workers) { try { w.terminate(); } catch (e) { /* ignore */ } }
    for (const job of this.pending.values()) this.queue.unshift(job);
    this.pending.clear();
    this._pump();
  }
  async _runMain() {
    if (this._mainBusy) return;
    this._mainBusy = true;
    const { generateCharacter } = await import('./generate.js');
    while (this.queue.length) {
      this.queue.sort((a, b) => b.prio - a.prio);
      const job = this.queue.shift();
      await new Promise((r) => setTimeout(r, 0));
      try { job.resolve(generateCharacter(job.spec)); } catch (e) { job.reject(e); }
    }
    this._mainBusy = false;
  }
  _pump() {
    if (this.mainThread) { this._runMain(); return; }
    for (const w of this.workers) {
      if (w.dead || w.busy || !this.queue.length) continue;
      this.queue.sort((a, b) => b.prio - a.prio);
      const job = this.queue.shift();
      w.busy = true; w.job = job;
      this.pending.set(job.id, job);
      w.postMessage({ id: job.id, spec: job.spec });
    }
  }
  get(spec, lod = 0, prio = 0) {
    const key = (spec.id || JSON.stringify(spec)) + '|' + lod;
    if (this.cache.has(key)) return this.cache.get(key);
    const pr = new Promise((resolve, reject) => {
      this.queue.push({ id: this.nextId++, spec: Object.assign({}, spec, { lod }), resolve, reject, prio });
      this._pump();
    }).then((r) => buildGeometry(r));
    this.cache.set(key, pr);
    return pr;
  }
}
let factory = null;
export function charFactory() { if (!factory) factory = new CharFactory(); return factory; }

function buildGeometry(r) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(r.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(r.nrm, 3));
  g.setAttribute('color', new THREE.BufferAttribute(r.col, 3));
  g.setAttribute('surf', new THREE.BufferAttribute(r.surf, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(r.si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(r.sw, 4));
  g.setIndex(new THREE.BufferAttribute(r.idx, 1));
  g.computeBoundingSphere();
  g.boundingSphere.radius += 0.6;
  return { geometry: g, bones: r.bones, meta: r.meta, ms: r.ms };
}

// ---------------- material ----------------
let sharedMat = null;
export function characterMaterial() {
  if (sharedMat) return sharedMat;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 surf;\nvarying vec3 vSurf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSurf;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * vSurf.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * vSurf.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vSurf.z * 4.0;')
      // soft wrap + rim for the sculpted, painterly look
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          vec3 nV = normalize(vNormal);
          float rim = pow(1.0 - saturate(dot(nV, normalize(vViewPosition))), 3.0);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * rim * 0.35 * (1.0 - vSurf.y);
          reflectedLight.indirectDiffuse *= 1.0 + 0.25 * (1.0 - vSurf.x);
        }`);
  };
  sharedMat = m;
  return m;
}

// ---------------- skinned character instance ----------------
export function createCharacter(data) {
  const root = new THREE.Group();
  const bones = {};
  const list = [];
  for (const b of data.bones) {
    const bone = new THREE.Bone();
    bone.name = b.name;
    bones[b.name] = bone;
    list.push(bone);
  }
  for (const b of data.bones) {
    const bone = bones[b.name];
    if (b.parent) {
      const pb = data.bones.find((x) => x.name === b.parent);
      bone.position.set(b.pos[0] - pb.pos[0], b.pos[1] - pb.pos[1], b.pos[2] - pb.pos[2]);
      bones[b.parent].add(bone);
    } else {
      bone.position.set(b.pos[0], b.pos[1], b.pos[2]);
    }
  }
  const mesh = new THREE.SkinnedMesh(data.geometry, characterMaterial());
  mesh.add(bones.hips);
  mesh.bind(new THREE.Skeleton(list));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = true;
  root.add(mesh);
  const rest = {};
  for (const n in bones) rest[n] = bones[n].position.clone();
  return { root, mesh, bones, rest, meta: data.meta, bindPos: Object.fromEntries(data.bones.map((b) => [b.name, new THREE.Vector3(...b.pos)])) };
}
