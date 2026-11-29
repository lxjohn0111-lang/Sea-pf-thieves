// Procedural sky dome: atmosphere gradient, sun/moon, stars, animated clouds,
// day/night cycle, storms + lighting rig driven from it.
import * as THREE from '../../lib/three.module.min.js';
import { TEX } from './textures.js';

export const SKY_GLSL = `
uniform vec3 uSunDir;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunCol;
uniform float uNight;
uniform float uStorm;
vec3 skyColor(vec3 d) {
  float y = max(d.y, 0.0);
  vec3 c = mix(uHorizon, uZenith, pow(y, 0.45));
  float sd = max(dot(d, uSunDir), 0.0);
  c += uSunCol * (pow(sd, 8.0) * 0.35 + pow(sd, 64.0) * 0.6) * (1.0 - uStorm * 0.8);
  // horizon haze band
  c = mix(c, uHorizon * 1.05, exp(-y * 14.0) * 0.5);
  return c;
}
`;

const DAY = 60 * 18; // seconds per full cycle

function lerpColor(a, b, t) { return a.clone().lerp(b, t); }
const K = (h) => new THREE.Color(h);
// key frames over time of day (0..1, 0 = midnight, 0.5 = noon)
const KEYS = [
  { t: 0.0, z: K('#050b1c'), h: K('#13243e'), sun: K('#000000'), amb: 0.28, hemiS: K('#3a4f7a'), hemiG: K('#101418'), light: K('#9ab4ff'), li: 0.55 },
  { t: 0.2, z: K('#0b1630'), h: K('#2a3555'), sun: K('#000000'), amb: 0.3, hemiS: K('#4a5f8a'), hemiG: K('#141a20'), light: K('#9ab4ff'), li: 0.5 },
  { t: 0.25, z: K('#3a5a8a'), h: K('#f0a070'), sun: K('#ff9a50'), amb: 0.55, hemiS: K('#d0a088'), hemiG: K('#3a3028'), light: K('#ffb070'), li: 1.6 },
  { t: 0.32, z: K('#3f7fc8'), h: K('#bcd8ec'), sun: K('#fff0d0'), amb: 0.8, hemiS: K('#a8cdf0'), hemiG: K('#5a5040'), light: K('#fff0d8'), li: 2.7 },
  { t: 0.5, z: K('#2d6fc4'), h: K('#b5d6f0'), sun: K('#fff6e0'), amb: 0.9, hemiS: K('#a8d2f5'), hemiG: K('#5e5444'), light: K('#fff6e6'), li: 3.1 },
  { t: 0.68, z: K('#3a74bb'), h: K('#c8d8e0'), sun: K('#ffe8c0'), amb: 0.8, hemiS: K('#a8c8e8'), hemiG: K('#5a4e40'), light: K('#ffeed0'), li: 2.7 },
  { t: 0.75, z: K('#3a4a7a'), h: K('#f08a58'), sun: K('#ff7a3a'), amb: 0.55, hemiS: K('#d09080'), hemiG: K('#3a2c24'), light: K('#ff9858'), li: 1.6 },
  { t: 0.8, z: K('#0e1a36'), h: K('#3a3858'), sun: K('#000000'), amb: 0.32, hemiS: K('#4a5a88'), hemiG: K('#141820'), light: K('#9ab4ff'), li: 0.55 },
  { t: 1.0, z: K('#050b1c'), h: K('#13243e'), sun: K('#000000'), amb: 0.28, hemiS: K('#3a4f7a'), hemiG: K('#101418'), light: K('#9ab4ff'), li: 0.55 },
];

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.time = 0.36 * DAY; // start mid-morning
    this.tod = 0.36;
    this.storm = 0; // 0..1 at player position
    this.wind = new THREE.Vector2(1, 0.3).normalize();
    this.windAngle = Math.atan2(0.3, 1);
    this.windStrength = 1;
    this.sunDir = new THREE.Vector3();
    this.lightDir = new THREE.Vector3();
    this.uniforms = {
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uSunCol: { value: new THREE.Color() },
      uNight: { value: 0 },
      uStorm: { value: 0 },
      uTime: { value: 0 },
      uNoise: { value: TEX.noise },
      uCloudCover: { value: 0.45 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: `
        ${SKY_GLSL}
        uniform vec3 uMoonDir; uniform float uTime; uniform sampler2D uNoise; uniform float uCloudCover;
        varying vec3 vDir;
        float hash(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        void main(){
          vec3 d = normalize(vDir);
          vec3 c = skyColor(d);
          float y = d.y;
          // stars
          if (uNight > 0.01 && y > 0.0) {
            vec3 sp = floor(d * 380.0);
            float h = hash(sp);
            float st = step(0.9965, h) * (0.5 + 0.5 * sin(uTime * 3.0 + h * 50.0));
            c += vec3(0.9, 0.95, 1.0) * st * uNight * smoothstep(0.0, 0.2, y) * (1.0 - uStorm);
            // milky band
            float band = exp(-pow(dot(d, normalize(vec3(0.3, 0.6, 0.74))) * 4.0, 2.0));
            c += vec3(0.08, 0.09, 0.14) * band * uNight * texture2D(uNoise, d.xz * 2.0).r * (1.0 - uStorm);
          }
          // sun disc
          float sd = dot(d, uSunDir);
          c += uSunCol * smoothstep(0.9993, 0.9997, sd) * 6.0 * (1.0 - uStorm);
          // moon
          float md = dot(d, uMoonDir);
          c += vec3(0.85, 0.9, 1.0) * smoothstep(0.9989, 0.9993, md) * 1.6 * uNight * (1.0 - uStorm * 0.8);
          c += vec3(0.2, 0.25, 0.4) * pow(max(md, 0.0), 60.0) * 0.35 * uNight;
          // clouds on a plane
          if (y > 0.005) {
            vec2 uv = d.xz / (y + 0.12) * 0.22;
            vec2 w = vec2(uTime * 0.004, uTime * 0.0015);
            float n = texture2D(uNoise, uv + w).r * 0.6 + texture2D(uNoise, uv * 2.3 - w * 1.7).g * 0.3 + texture2D(uNoise, uv * 5.1 + w * 2.0).b * 0.15;
            float cover = mix(uCloudCover, 0.95, uStorm);
            float dens = smoothstep(1.0 - cover, 1.0 - cover + 0.32, n);
            // lighting: sample toward the sun
            vec2 so = normalize(uSunDir.xz + 1e-4) * 0.03;
            float n2 = texture2D(uNoise, uv + w + so).r * 0.6 + texture2D(uNoise, uv * 2.3 - w * 1.7 + so).g * 0.3;
            float shade = clamp(1.0 - (n2 - n) * 3.0, 0.45, 1.25);
            vec3 cl = mix(uHorizon * 0.75 + uSunCol * 0.25, vec3(1.0), 0.55) * shade;
            cl = mix(cl, uSunCol * 1.3 + 0.2, pow(max(sd, 0.0), 6.0) * 0.6 * (1.0 - dens * 0.5));
            cl *= mix(1.0, 0.35, uStorm);
            cl *= mix(1.0, 0.25, uNight);
            float fade = smoothstep(0.0, 0.18, y);
            c = mix(c, cl, dens * fade * 0.92);
          }
          // below horizon
          if (y < 0.0) c = mix(uHorizon, uHorizon * 0.6, clamp(-y * 3.0, 0.0, 1.0));
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 24), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    scene.add(this.mesh);

    // lights
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 400;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun); scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xa8d2f5, 0x5e5444, 0.9);
    scene.add(this.hemi);
    this.fog = new THREE.FogExp2(0xb5d6f0, 0.00045);
    scene.fog = this.fog;
    this.lightning = 0;
    this.lightningTimer = 4;
  }
  get timeOfDay() { return this.tod; }
  setTimeOfDay(t) { this.time = t * DAY; }
  isNight() { return this.tod < 0.235 || this.tod > 0.78; }

  update(dt, focus) {
    this.time += dt;
    this.tod = (this.time / DAY) % 1;
    const tod = this.tod;
    // sun path
    const a = (tod - 0.25) * Math.PI * 2; // 0 at sunrise
    this.sunDir.set(Math.cos(a) * 0.85, Math.sin(a), Math.cos(a) * 0.25 + 0.35).normalize();
    const moonDir = this.sunDir.clone().multiplyScalar(-1);
    moonDir.y = Math.abs(moonDir.y) * 0.8 + 0.25; moonDir.normalize();
    // interpolate keys
    let k0 = KEYS[0], k1 = KEYS[1];
    for (let i = 0; i < KEYS.length - 1; i++) if (tod >= KEYS[i].t && tod <= KEYS[i + 1].t) { k0 = KEYS[i]; k1 = KEYS[i + 1]; break; }
    const f = (tod - k0.t) / (k1.t - k0.t || 1);
    const st = this.storm;
    const grey = new THREE.Color('#4a5560');
    const U = this.uniforms;
    U.uZenith.value.copy(lerpColor(k0.z, k1.z, f)).lerp(grey.clone().multiplyScalar(0.6), st * 0.85);
    U.uHorizon.value.copy(lerpColor(k0.h, k1.h, f)).lerp(grey, st * 0.85);
    U.uSunCol.value.copy(lerpColor(k0.sun, k1.sun, f));
    const night = 1 - THREE.MathUtils.smoothstep(this.sunDir.y, -0.12, 0.08);
    U.uNight.value = night;
    U.uStorm.value = st;
    U.uSunDir.value.copy(this.sunDir);
    U.uMoonDir.value.copy(moonDir);
    U.uTime.value = this.time;
    this.night = night;
    // light from sun by day, moon by night
    const useMoon = this.sunDir.y < 0.02;
    this.lightDir.copy(useMoon ? moonDir : this.sunDir);
    this.sun.color.copy(lerpColor(k0.light, k1.light, f));
    let li = THREE.MathUtils.lerp(k0.li, k1.li, f) * (1 - st * 0.65);
    this.lightning = Math.max(0, this.lightning - dt * 3);
    if (st > 0.6) {
      this.lightningTimer -= dt;
      if (this.lightningTimer < 0) { this.lightning = 1; this.lightningTimer = 3 + Math.random() * 7; if (this.onLightning) this.onLightning(); }
    }
    this.sun.intensity = li + this.lightning * 4;
    this.hemi.color.copy(lerpColor(k0.hemiS, k1.hemiS, f)).lerp(grey, st * 0.5);
    this.hemi.groundColor.copy(lerpColor(k0.hemiG, k1.hemiG, f));
    this.hemi.intensity = THREE.MathUtils.lerp(k0.amb, k1.amb, f) * (1 - st * 0.3) + this.lightning * 1.5;
    if (focus) {
      this.mesh.position.copy(focus);
      this.sun.position.copy(focus).addScaledVector(this.lightDir, 150);
      this.sun.target.position.copy(focus);
      // stabilise shadow map (texel snapping)
      const sc = this.sun.shadow.camera;
      const texel = (sc.right - sc.left) / this.sun.shadow.mapSize.x;
      this.sun.target.position.x = Math.round(focus.x / texel) * texel;
      this.sun.target.position.z = Math.round(focus.z / texel) * texel;
      this.sun.position.copy(this.sun.target.position).addScaledVector(this.lightDir, 150);
    }
    this.fog.color.copy(U.uHorizon.value).multiplyScalar(0.95);
    this.fog.density = 0.00042 + st * 0.0016;
    // wind slowly veers
    this.windAngle += Math.sin(this.time * 0.0021) * dt * 0.004;
    this.wind.set(Math.cos(this.windAngle), Math.sin(this.windAngle));
    this.windStrength = 1 + st * 0.6;
  }
}
