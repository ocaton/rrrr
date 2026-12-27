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
        float n(vec3); float puff(vec2 q){ return n(vec3(q * 1.3, 1.)) * .5 + n(vec3(q * 2.9 + 5., 4.)) * .27 + n(vec3(q * 6.3, 9.)) * .15 + n(vec3(q * 13.7, 2.)) * .08; }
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
          float cl = puff(q), thick = cl - puff(q + sun.xz / (abs(sun.y) + .35) * .11); // thinner towards the sun means lit
          float body = smoothstep(.47, .74, cl) * smoothstep(.02, .2, up), lit = clamp(.55 + thick * 3.4, 0., 1.);
          vec3 cloud = mix(mix(horizon, zenith, .35) * .74, mix(vec3(1.), glow, .35) * 1.06, lit) + glow * pow(max(dot(v, sun), 0.), 10.) * (1. - body * .6) * .5;
          c = mix(c, cloud * (1. - night * .84), body * .86);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }),
  );
  dome.renderOrder = -1;
  dome.frustumCulled = false;

  // Rings of real elevation, spaced wider and wider apart.
  // The first ring is the edge of the town, so the two meet; the rest thin out towards the snows.
  const { spokes: angles, close, radii, h } = hills, spokes = angles.length, rings = close + radii.length, pos = [], color = [], idx = [], c = new THREE.Color();
  const cx = (bounds.x0 + bounds.x1) / 2, cz = (bounds.z0 + bounds.z1) / 2, hx = (bounds.x1 - bounds.x0) / 2, hz = (bounds.z1 - bounds.z0) / 2;
  const rnd = dice(11), forest = [C('#40603c'), C('#35543a'), C('#4d6c43')], haze = C('#7f9aa8'), alp = C('#7d7c62'), stone = C('#6b6a6e'), snow = C('#f7fafc');
  const y = (r, s) => h[r * spokes + ((s + spokes) % spokes)];
  for (let r = 0; r < rings; r++) for (let s = 0; s < spokes; s++) {
    const ux = Math.cos(angles[s]), uz = Math.sin(angles[s]), edge = Math.min(hx / Math.max(1e-9, Math.abs(ux)), hz / Math.max(1e-9, Math.abs(uz)));
    const rad = r < close ? edge * (8300 / edge) ** ((r / close) ** 1.5) : radii[r - close], x = cx + ux * rad, z = cz + uz * rad, e = y(r, s);
    // The snow peaks stand a little taller than life, the way they feel when you're there.
    pos.push(x, e + Math.max(0, e - 3500) * 0.75 - grid.base - (r ? 1.5 : 3), z);
    // Rock shows through on the steep faces, snow lies on the rest
    const next = y(Math.min(rings - 1, r + 1), s), wide = Math.max(1, (r < close ? rad * 0.05 : (radii[Math.min(radii.length - 1, r - close + 1)] - rad) || 480)), across = (y(r, s + 1) - y(r, s - 1)) / (rad * (angles[(s + 1) % spokes] - angles[(s + spokes - 1) % spokes] || 1));
    const steep = Math.hypot((next - e) / wide, across), rough = Math.sin(s * 1.7 + r * 2.3) * 0.5 + Math.sin(s * 0.6 - r) * 0.5;
    c.copy(forest[(rnd() * 3) | 0]);
    c.lerp(alp, THREE.MathUtils.smoothstep(e, 3000, 4000)).lerp(stone, THREE.MathUtils.smoothstep(e, 3900, 4500)).lerp(snow, THREE.MathUtils.smoothstep(e + rough * 260 - Math.max(0, steep - 0.55) * 900, 4450, 5150));
    if (e > 5000) c.lerp(stone, THREE.MathUtils.smoothstep(steep + rough * 0.12, 0.95, 1.7) * 0.6);
    if (e < 4300) c.lerp(haze, THREE.MathUtils.smoothstep(rad, 2500, 26000) * 0.6); // hills turn blue with distance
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
    toSun, light,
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
      cam.fov = camera.fov; cam.aspect = camera.aspect; cam.view = camera.view;
      cam.updateProjectionMatrix();
      renderer.render(back, cam);
      renderer.clearDepth();
    },
  };
  return sky;
}
