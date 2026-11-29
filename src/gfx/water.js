// Ocean surface: camera-following radial grid with Gerstner displacement,
// Fresnel sky reflection, sub-surface scattering glow, crest + shore foam.
import * as THREE from '../../lib/three.module.min.js';
import { wavesGLSL, WORLD_SIZE } from './waves.js';
import { SKY_GLSL } from './sky.js';
import { TEX } from './textures.js';

function radialGrid(segs, rings, r0, r1) {
  const pos = [];
  const idx = [];
  pos.push(0, 0, 0);
  const radii = [];
  for (let i = 0; i < rings; i++) radii.push(r0 * Math.pow(r1 / r0, i / (rings - 1)));
  for (let i = 0; i < rings; i++) {
    const r = radii[i];
    for (let j = 0; j < segs; j++) {
      const a = (j / segs) * Math.PI * 2 + (i % 2) * (Math.PI / segs);
      pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
    }
  }
  for (let j = 0; j < segs; j++) idx.push(0, 1 + ((j + 1) % segs), 1 + j);
  for (let i = 0; i < rings - 1; i++) {
    const a0 = 1 + i * segs, b0 = 1 + (i + 1) * segs;
    for (let j = 0; j < segs; j++) {
      const j1 = (j + 1) % segs;
      if (i % 2 === 0) { idx.push(a0 + j, a0 + j1, b0 + j); idx.push(a0 + j1, b0 + j1, b0 + j); }
      else { idx.push(a0 + j, b0 + j1, b0 + j); idx.push(a0 + j, a0 + j1, b0 + j1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export class Ocean {
  constructor(scene, sky, quality = 'high') {
    this.sky = sky;
    const segs = quality === 'low' ? 140 : quality === 'medium' ? 200 : 260;
    const rings = quality === 'low' ? 150 : quality === 'medium' ? 190 : 230;
    this.geo = radialGrid(segs, rings, 0.35, 6000);
    const blank = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1);
    blank.needsUpdate = true;
    this.uniforms = Object.assign({}, sky.uniforms, {
      uTime: { value: 0 },
      uWaveScale: { value: 1 },
      uDepthTex: { value: blank },
      uWorldSize: { value: WORLD_SIZE },
      uN1: { value: TEX.waterN1 },
      uN2: { value: TEX.waterN2 },
      uFoam: { value: TEX.foam },
      uLightDir: { value: new THREE.Vector3(0, 1, 0) },
      uLightCol: { value: new THREE.Color(1, 1, 1) },
      uAmbient: { value: new THREE.Color(0.5, 0.6, 0.7) },
      uFogColor: { value: new THREE.Color() },
      uFogDensity: { value: 0.0005 },
      uLightning: { value: 0 },
      uUnder: { value: 0 },
    });
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: true,
      vertexShader: `
        ${wavesGLSL()}
        uniform sampler2D uDepthTex; uniform float uWorldSize;
        varying vec3 vWorld; varying vec3 vNrm; varying float vJ; varying float vDepth; varying float vH; varying float vDist;
        void main(){
          vec3 p = (modelMatrix * vec4(position, 1.0)).xyz;
          float dist = length(p.xz - cameraPosition.xz);
          vec2 duv = p.xz / uWorldSize + 0.5;
          float depth = texture2D(uDepthTex, duv).r * 60.0;
          float shore = smoothstep(0.5, 14.0, depth);
          float distFade = 1.0 - smoothstep(220.0, 700.0, dist);
          float farFade = 1.0 - smoothstep(1400.0, 3200.0, dist);
          vec3 N; float J;
          vec3 d = gerstner(p.xz, uWaveScale * shore * farFade, distFade, N, J);
          p += d;
          vWorld = p; vNrm = N; vJ = J; vDepth = depth; vH = d.y; vDist = dist;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        ${SKY_GLSL}
        uniform float uTime; uniform float uWaveScale;
        uniform sampler2D uN1, uN2, uFoam;
        uniform vec3 uLightDir, uLightCol, uAmbient, uFogColor;
        uniform float uFogDensity, uLightning, uUnder;
        varying vec3 vWorld; varying vec3 vNrm; varying float vJ; varying float vDepth; varying float vH; varying float vDist;
        vec3 blendN(vec3 a, vec3 b){ return normalize(vec3(a.xy + b.xy, a.z * b.z)); }
        void main(){
          vec3 V = normalize(cameraPosition - vWorld);
          vec2 uv = vWorld.xz;
          vec3 n1 = texture2D(uN1, uv * 0.021 + vec2(uTime * 0.012, uTime * 0.007)).xyz * 2.0 - 1.0;
          vec3 n2 = texture2D(uN2, uv * 0.067 + vec2(-uTime * 0.018, uTime * 0.022)).xyz * 2.0 - 1.0;
          vec3 n3 = texture2D(uN1, uv * 0.0035 + vec2(uTime * 0.003, -uTime * 0.002)).xyz * 2.0 - 1.0;
          vec3 dn = blendN(blendN(n1, n2), n3);
          float detail = mix(0.22, 0.06, smoothstep(20.0, 600.0, vDist)) * (0.8 + uStorm * 0.8);
          vec3 N = normalize(vNrm + vec3(dn.x, 0.0, dn.y) * detail);
          bool under = uUnder > 0.5;
          if (under) N = -N;
          vec3 L = normalize(uLightDir);
          float NdV = max(dot(N, V), 0.0);
          float fres = 0.02 + 0.98 * pow(1.0 - NdV, 5.0);
          fres = mix(fres, fres * 0.6, smoothstep(0.0, 0.5, uStorm));
          vec3 R = reflect(-V, N);
          R.y = abs(R.y) + 0.01;
          vec3 refl = skyColor(normalize(R));
          // water body
          float shallow = 1.0 - smoothstep(0.0, 9.0, vDepth);
          vec3 deep = vec3(0.012, 0.085, 0.13);
          vec3 mid = vec3(0.02, 0.24, 0.29);
          vec3 lagoon = vec3(0.07, 0.48, 0.46);
          vec3 body = mix(deep, mid, 0.35 + 0.35 * clamp(vH * 0.6, 0.0, 1.0));
          body = mix(body, lagoon, shallow * 0.9);
          float dayAmt = 1.0 - uNight * 0.85;
          vec3 lit = body * (uAmbient * 1.1 + uLightCol * (0.25 + max(dot(N, L), 0.0) * 0.35));
          // sub-surface scattering through crests
          float sss = pow(max(dot(V, -vec3(L.x, 0.0, L.z) + vec3(0.0, 0.35, 0.0)), 0.0), 4.0);
          sss *= clamp(vH * 0.55 + 0.25, 0.0, 1.4) * (1.0 - NdV * 0.5);
          lit += vec3(0.05, 0.42, 0.38) * sss * uLightCol * 0.55 * dayAmt;
          lit += vec3(0.02, 0.2, 0.18) * clamp(vH, 0.0, 2.0) * 0.12 * dayAmt;
          vec3 col = mix(lit, refl, fres);
          // sun glints
          float sp = pow(max(dot(R, L), 0.0), 700.0) * 30.0 + pow(max(dot(R, L), 0.0), 80.0) * 0.6;
          col += uLightCol * sp * (1.0 - uStorm * 0.9) * (uNight > 0.5 ? 0.35 : 1.0);
          // foam: crests (jacobian) + shoreline + storm whitecaps
          float fTex = texture2D(uFoam, uv * 0.09 + vec2(uTime * 0.01, 0.0)).r;
          float fTex2 = texture2D(uFoam, uv * 0.031 - vec2(0.0, uTime * 0.006)).r;
          float crest = smoothstep(0.62 - uStorm * 0.3, 0.2, vJ) * (0.4 + uStorm * 0.6);
          float shoreF = (1.0 - smoothstep(0.0, 2.2 + sin(uTime * 0.9 + vWorld.x * 0.05) * 0.6, vDepth)) * step(0.01, vDepth);
          float shoreBand = (1.0 - smoothstep(0.0, 5.0, vDepth)) * (0.5 + 0.5 * sin(vDepth * 3.0 - uTime * 1.6));
          float foam = clamp(crest * fTex * 1.6 + shoreF * fTex2 * 1.6 + shoreBand * fTex * 0.6, 0.0, 1.0);
          col = mix(col, vec3(0.92, 0.96, 0.98) * (uAmbient * 0.6 + uLightCol * 0.45), foam * 0.9);
          col += vec3(0.6, 0.7, 0.9) * uLightning * 0.25;
          // underwater view of surface
          if (under) {
            float tir = smoothstep(0.65, 0.15, NdV);
            col = mix(vec3(0.05, 0.3, 0.32) * dayAmt + skyColor(vec3(0.0, 1.0, 0.0)) * 0.3 * (1.0 - tir), vec3(0.01, 0.12, 0.14), tir);
          }
          // fog
          float fd = vDist;
          float fogF = 1.0 - exp(-fd * fd * uFogDensity * uFogDensity);
          col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
          float alpha = under ? 0.9 : mix(0.55, 1.0, smoothstep(0.0, 4.5, vDepth));
          alpha = max(alpha, foam);
          gl_FragColor = vec4(col, alpha);
        }`,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
  }
  setDepthTexture(t) { this.uniforms.uDepthTex.value = t; }
  update(time, camera, waveScale, sky) {
    const U = this.uniforms;
    U.uTime.value = time;
    U.uWaveScale.value = waveScale;
    const snap = 2;
    this.mesh.position.set(Math.round(camera.position.x / snap) * snap, 0, Math.round(camera.position.z / snap) * snap);
    U.uLightDir.value.copy(sky.lightDir);
    U.uLightCol.value.copy(sky.sun.color).multiplyScalar(sky.sun.intensity / 3);
    U.uAmbient.value.copy(sky.hemi.color).multiplyScalar(sky.hemi.intensity * 0.6);
    U.uFogColor.value.copy(sky.fog.color);
    U.uFogDensity.value = sky.fog.density;
    U.uLightning.value = sky.lightning;
  }
}
