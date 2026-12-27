// Dust, grit and spray thrown up by the wheels.
import * as THREE from 'three';

const N = 140;
export class Dust {
  constructor(scene) {
    this.p = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.c = new Float32Array(N * 4); this.s = new Float32Array(N); this.life = new Float32Array(N); this.span = new Float32Array(N).fill(1); this.at = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('tone', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.s, 1));
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { high: { value: 700 } },
      vertexShader: 'attribute vec4 tone; attribute float size; uniform float high; varying vec4 vTone; void main(){ vTone = tone; vec4 q = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * q; gl_PointSize = min(size * high / max(.6, -q.z), 220.); }',
      fragmentShader: 'varying vec4 vTone; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vTone.rgb, vTone.a * smoothstep(1., .1, d)); if (gl_FragColor.a < .01) discard;\n#include <colorspace_fragment>\n}',
    }));
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  puff(x, y, z, vx, vy, vz, color, size, alpha, span) {
    const i = this.at = (this.at + 1) % N;
    this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.c.set([color.r, color.g, color.b, alpha], i * 4); this.s[i] = size; this.life[i] = this.span[i] = span; this.a ??= new Float32Array(N); this.a[i] = alpha;
  }
  update(dt, light, high) {
    this.mesh.material.uniforms.high.value = high;
    for (let i = 0; i < N; i++) {
      if (this.life[i] <= 0) { this.c[i * 4 + 3] = 0; continue; }
      this.life[i] -= dt;
      const k = i * 3, drag = Math.exp(-2.2 * dt);
      this.v[k] *= drag; this.v[k + 2] *= drag; this.v[k + 1] = this.v[k + 1] * drag + 0.15 * dt;
      for (let a = 0; a < 3; a++) this.p[k + a] += this.v[k + a] * dt;
      this.s[i] += dt * 0.9;
      this.c[i * 4 + 3] = Math.max(0, this.life[i] / this.span[i]) * this.a[i] * light;
    }
    for (const n of ['position', 'tone', 'size']) this.mesh.geometry.attributes[n].needsUpdate = true;
  }
}
const TONE = { dirt: new THREE.Color('#a58a66'), stone: new THREE.Color('#b9b2a6'), grass: new THREE.Color('#8f8a5e') };
/** What the back wheel throws up on this surface, given how hard it is being asked to work. */
export function kickUp(dust, player, dt) {
  const { pos: p, vel: v, yaw } = player, sp = player.speed, k = player.way?.k, loose = !player.way || k === 'trail' || k === 'path', tone = !player.way ? TONE.grass : loose ? TONE.dirt : TONE.stone;
  const back = [p.x - Math.sin(yaw) * 0.5, p.y + 0.12, p.z - Math.cos(yaw) * 0.5], r = () => Math.random() - 0.5;
  let rate = 0;
  if (!player.airborne && sp > 2) rate = (loose ? Math.min(22, sp * 1.5) : 0) + Math.min(45, player.slide * 14);
  player.dusty = (player.dusty ?? 0) + rate * dt;
  while (player.dusty > 1) { player.dusty--; dust.puff(back[0] + r() * 0.2, back[1], back[2] + r() * 0.2, v.x * 0.25 + r(), 0.5 + Math.random() * 0.9, v.z * 0.25 + r(), tone, 0.25 + Math.random() * 0.25, loose ? 0.34 : 0.22, 0.5 + Math.random() * 0.6); }
  const hard = Math.max(player.landed > 4 ? player.landed : 0, player.justFell ? 12 : 0);
  if (hard) for (let i = 0; i < Math.min(22, hard * 2); i++) { const a = Math.random() * 6.3; dust.puff(p.x + Math.cos(a) * 0.3, p.y + 0.1, p.z + Math.sin(a) * 0.3, Math.cos(a) * 2.2 + v.x * 0.3, 0.6 + Math.random(), Math.sin(a) * 2.2 + v.z * 0.3, tone, 0.35 + Math.random() * 0.3, 0.32, 0.6 + Math.random() * 0.5); }
  player.justFell = false;
}
