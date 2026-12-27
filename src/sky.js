// Time of day, weather haze, and the real hills beyond the town out to Kangchenjunga.
import * as THREE from 'three';
import { air as shine, dress } from './skins.js';
import { bounds, dice, grid, hills } from './map.js';

const C = (c) => new THREE.Color(c);
// hour: [zenith, horizon, sunlight, sun strength, ambient strength]
const KEYS = [
  [0, '#0a1230', '#1d2b4c', '#7f9bd6', 0.5, 0.75], [4.6, '#16224a', '#41476b', '#8ea4d8', 0.45, 0.8], [5.7, '#4a6ea8', '#f3b08c', '#ff9e6b', 1.3, 1.1],
  [7.5, '#4f93cf', '#d3e2e2', '#ffe2b8', 2.3, 1.45], [12, '#3f8ad0', '#cbe2ee', '#fff6e4', 2.6, 1.6], [16, '#4a8ac6', '#e4dfc9', '#ffe0ac', 2.4, 1.45],
  [17.6, '#4b659f', '#f6a86f', '#ff9450', 1.7, 1.1], [18.6, '#232f61', '#a8657a', '#c7789a', 0.6, 0.85], [19.6, '#0d1635', '#25345a', '#7f9bd6', 0.5, 0.75], [24, '#0a1230', '#1d2b4c', '#7f9bd6', 0.5, 0.75],
].map((k) => [k[0], C(k[1]), C(k[2]), C(k[3]), k[4], k[5]]);

export function createSky(scene) {
  const back = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(60, 1, 60, 140000);
  const zenith = C('#fff'), horizon = C('#fff'), light = C('#fff');
  const toSun = new THREE.Vector3(), dir = new THREE.Vector3();

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(120000, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: { zenith: { value: zenith }, horizon: { value: horizon }, sun: { value: toSun }, glow: { value: light }, night: { value: 0 }, time: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `
        varying vec3 d; uniform vec3 zenith, horizon, sun, glow; uniform float night, time;
        float h(vec3 p){ p = fract(p * .3183 + vec3(.1, .37, .71)); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
          return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
        void main(){
          vec3 v = normalize(d); float up = max(v.y, 0.);
          vec3 c = mix(horizon, zenith, pow(smoothstep(0., .75, up), .6));
          float s = max(dot(v, sun), 0.);
          c += glow * (pow(s, 6.) * .22 + pow(s, 60.) * .3) * (1. - night);
          c = mix(c, vec3(1., .97, .88), smoothstep(.99935, .9996, s) * (1. - night));
          float moon = max(dot(v, normalize(vec3(-.45, .5, .4))), 0.);
          c += vec3(.9, .93, 1.) * smoothstep(.9994, .9997, moon) * night + vec3(.1, .13, .2) * pow(moon, 40.) * night;
          vec3 g = floor(v * 260.);
          c += step(.9965, h(g + 7.)) * night * smoothstep(.02, .3, up) * (.4 + .6 * h(g));
          vec2 q = v.xz / (up + .12) * 1.4 + vec2(time * .006, 0.);
          float cl = n(vec3(q * 1.3, 1.)) * .55 + n(vec3(q * 3.1, 4.)) * .3 + n(vec3(q * 7., 9.)) * .15;
          cl = smoothstep(.52, .78, cl) * smoothstep(.02, .22, up);
          c = mix(c, mix(horizon, vec3(1.), .55) * (1. - night * .82), cl * .75);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }),
  );
  dome.renderOrder = -1;
  dome.frustumCulled = false;

  // Rings of real elevation, spaced wider and wider apart.
  const { spokes, rings, r0, r1, h } = hills, pos = [], color = [], idx = [], c = new THREE.Color();
  const rnd = dice(11), forest = [C('#4a7246'), C('#3f6644'), C('#587f4c')], alp = C('#7d7c62'), stone = C('#6b6a6e'), snow = C('#f7fafc');
  const y = (r, s) => h[r * spokes + ((s + spokes) % spokes)];
  for (let r = 0; r < rings; r++) for (let s = 0; s < spokes; s++) {
    const rad = r0 * (r1 / r0) ** (r / (rings - 1)), a = (s / spokes) * Math.PI * 2, x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    const inTown = x > bounds.x0 + 25 && x < bounds.x1 - 25 && z > bounds.z0 + 25 && z < bounds.z1 - 25, e = y(r, s);
    // The snow peaks stand a little taller than life, the way they feel when you're there.
    pos.push(x, e + Math.max(0, e - 3500) * 0.5 - grid.base - (inTown ? 120 : 1.5), z);
    const rough = Math.sin(s * 1.7 + r * 2.3) * 0.5 + Math.sin(s * 0.6 - r) * 0.5;
    c.copy(forest[(rnd() * 3) | 0]);
    c.lerp(alp, THREE.MathUtils.smoothstep(e, 3000, 4000)).lerp(stone, THREE.MathUtils.smoothstep(e, 3900, 4500)).lerp(snow, THREE.MathUtils.smoothstep(e + rough * 350, 4500, 5100));
    color.push(c.r, c.g, c.b);
    if (r < rings - 1) { const p = r * spokes + s, q = r * spokes + ((s + 1) % spokes); idx.push(p, q, p + spokes, q, q + spokes, p + spokes); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const land = new THREE.Mesh(g, dress(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'hills'));
  land.frustumCulled = false;
  const backSun = new THREE.DirectionalLight(), backAir = new THREE.HemisphereLight();
  back.fog = new THREE.FogExp2('#fff', 1 / 95000);
  back.add(dome, land, backSun, backAir);

  // Lights for the town itself
  const sun = new THREE.DirectionalLight(), air = new THREE.HemisphereLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.12;
  sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -85, right: 85, top: 85, bottom: -85, near: 10, far: 420 });
  scene.add(sun, sun.target, air);
  scene.fog = new THREE.FogExp2('#fff', 0.0003);

  const sky = {
    hour: 7.2,
    night: 0,
    skip() { this.goal = this.hour + 3; },
    advance(dt) {
      // A day lasts about ten minutes, with shorter nights.
      this.hour += (dt / 26) * (this.hour > 20.5 || this.hour < 4.3 ? 2.4 : 1);
      if (this.goal) { this.hour += dt * 2.2; if (this.hour >= this.goal) this.goal = 0; }
      if (this.hour >= 24) { this.hour -= 24; if (this.goal) this.goal -= 24; }
    },
    update(focus, time) {
      let i = 0;
      while (KEYS[i + 1][0] < this.hour) i++;
      const a = KEYS[i], b = KEYS[i + 1], t = (this.hour - a[0]) / (b[0] - a[0]), lerp = (k) => a[k] + (b[k] - a[k]) * t;
      zenith.lerpColors(a[1], b[1], t); horizon.lerpColors(a[2], b[2], t); light.lerpColors(a[3], b[3], t);
      const w = ((this.hour - 6) / 12) * Math.PI;
      toSun.set(Math.cos(w), Math.sin(w) * 0.95, 0.42).normalize();
      this.night = 1 - THREE.MathUtils.smoothstep(toSun.y, -0.12, 0.13);
      if (toSun.y > 0.02) dir.copy(toSun).setY(Math.max(0.16, toSun.y)).normalize(); else dir.set(-0.45, 0.6, 0.4).normalize();
      shine.zenith.value.copy(zenith); shine.horizon.value.copy(horizon);
      dome.material.uniforms.night.value = this.night;
      dome.material.uniforms.time.value = time;
      for (const l of [sun, backSun]) { l.color.copy(light); l.intensity = lerp(4) * 1.35; }
      for (const l of [air, backAir]) { l.color.copy(zenith).lerp(horizon, 0.6).lerp(C('#ffffff'), 0.35); l.groundColor.copy(horizon).multiplyScalar(0.55); l.intensity = lerp(5) * 1.55; }
      backSun.position.copy(dir);
      // Snap the shadow area to whole steps so edges don't shimmer.
      const s = 170 / 2048 * 8;
      sun.target.position.set(Math.round(focus.x / s) * s, Math.round(focus.y / s) * s, Math.round(focus.z / s) * s);
      sun.position.copy(sun.target.position).addScaledVector(dir, 210);
      back.fog.color.copy(horizon);
      scene.fog.color.copy(horizon);
      // Mist gathers around dawn and dusk.
      const mist = Math.exp(-((this.hour - 6.2) ** 2) / 1.4) + 0.5 * Math.exp(-((this.hour - 18.4) ** 2) / 1.2);
      scene.fog.density = 0.00028 + mist * 0.0009;
    },
    render(renderer, camera) {
      cam.quaternion.copy(camera.quaternion);
      cam.position.copy(camera.position);
      dome.position.copy(camera.position);
      cam.fov = camera.fov; cam.aspect = camera.aspect;
      cam.updateProjectionMatrix();
      renderer.render(back, cam);
      renderer.clearDepth();
    },
  };
  return sky;
}
