// What happens between drawing the town and seeing it: soft shade where things meet, light that spills, sunbeams,
// and one last pass over the colours. Weaker devices keep only the colours.
import * as THREE from 'three';

const VERT = 'varying vec2 uv0; void main(){ uv0 = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (uniforms, body, head = '') => new THREE.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }])), vertexShader: VERT, depthTest: false, depthWrite: false, fragmentShader: `precision highp float; varying vec2 uv0; ${head}\nvoid main(){ ${body} }` });
const target = (depth, o = {}) => { const t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: !!depth, ...o }); if (depth) t.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); return t; };

export class Lens {
  constructor(renderer) {
    this.r = renderer; this.level = 2;
    this.ok = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    if (!this.ok) return;
    this.main = target(true, { samples: 4 }); this.shade = [target(), target()]; this.glow = [target(), target(), target(), target()];
    this.view = new THREE.Camera(); this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); this.quad.frustumCulled = false;
    this.stage = new THREE.Scene().add(this.quad);
    const depth = this.main.depthTexture, px = new THREE.Vector2(), unproject = new THREE.Matrix4(), sun = new THREE.Vector3();
    // Corners and undersides, where less of the sky can reach
    this.ao = pass({ depth, unproject, px, reach: 1 }, `
      float z = texture2D(depth, uv0).r; vec3 p = at(uv0);
      if (z > .99999 || -p.z > 95.) { gl_FragColor = vec4(1., 1., 0., 1.); return; }
      vec2 dx = vec2(px.x, 0.), dy = vec2(0., px.y);
      vec3 r = at(uv0 + dx) - p, l = p - at(uv0 - dx), u = at(uv0 + dy) - p, d = p - at(uv0 - dy);
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
      float turn = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) * 6.2832, sum = 0., wide = min(.16, reach / -p.z);
      for (int i = 0; i < 11; i++) { float f = (float(i) + .6) / 11., a = turn + float(i) * 2.39996; vec3 v = at(uv0 + vec2(cos(a) * px.x / px.y, sin(a)) * wide * f) - p; float q = dot(v, v); sum += max(0., dot(v, n) - .012 + p.z * .0012) / (q + .06) * smoothstep(1.7, .5, sqrt(q)); }
      float k = clamp(1. - sum * .19, 0., 1.);
      gl_FragColor = vec4(mix(k, 1., smoothstep(45., 95., -p.z)), -p.z, 0., 1.);`, `
      uniform sampler2D depth; uniform mat4 unproject; uniform vec2 px; uniform float reach;
      vec3 at(vec2 u){ vec4 q = unproject * vec4(u * 2. - 1., texture2D(depth, u).r * 2. - 1., 1.); return q.xyz / q.w; }`);
    this.blur = pass({ map: this.shade[0].texture, px }, `
      vec2 c = texture2D(map, uv0).rg; float s = 0., w = 0.;
      for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec2 t = texture2D(map, uv0 + (vec2(x, y) + .5) * px).rg; float k = 1. / (.02 + abs(t.g - c.g) / (1. + c.g * .06)); s += t.r * k; w += k; }
      gl_FragColor = vec4(s / w, c.g, 0., 1.);`, 'uniform sampler2D map; uniform vec2 px;');
    // The brightest parts, and in alpha the open sky around the sun
    this.bright = pass({ map: this.main.texture, depth, sun, px, wide: 1 }, `
      vec3 c = min(texture2D(map, uv0).rgb, 4.); float l = max(c.r, max(c.g, c.b));
      vec2 d = (uv0 - sun.xy) * vec2(wide, 1.);
      gl_FragColor = vec4(c * smoothstep(.82, 1.5, l), step(.99999, texture2D(depth, uv0).r) * smoothstep(.55, 0., length(d)) * smoothstep(.45, .9, l) * sun.z);`, 'uniform sampler2D map, depth; uniform vec3 sun; uniform vec2 px; uniform float wide;');
    this.down = pass({ map: null, px }, 'vec4 s = texture2D(map, uv0) * 4.; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1. : 1., i == 0 || i == 2 ? -1. : 1.); s += texture2D(map, uv0 + o * px) * 1.6 + texture2D(map, uv0 + o * px * 2.2) * 1.4; } gl_FragColor = s / 16.;', 'uniform sampler2D map; uniform vec2 px;');
    this.last = pass({ map: this.main.texture, shade: this.shade[1].texture, g0: this.glow[1].texture, g1: this.glow[2].texture, g2: this.glow[3].texture, sun, beam: new THREE.Color(), level: 2, wide: 1 }, `
      vec3 c = texture2D(map, uv0).rgb;
      if (level > 1.5) { float k = texture2D(shade, uv0).r; c *= mix(vec3(.30, .32, .40), vec3(1.), k); }
      if (level > .5) {
        c += texture2D(g0, uv0).rgb * .10 + texture2D(g1, uv0).rgb * .13 + texture2D(g2, uv0).rgb * .16;
        if (sun.z > 0.) { vec2 d = (sun.xy - uv0) / 14.; float s = 0., f = 1., j = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))); for (int i = 0; i < 14; i++) { s += texture2D(g1, uv0 + d * (float(i) + j)).a * f; f *= .93; } c += beam * s * .026; }
      }
      // Leave the middle tones alone, warm the light and cool the shade a touch, and let the brightest parts roll off
      float l = dot(c, vec3(.2126, .7152, .0722));
      c = max(vec3(0.), mix(vec3(l), c, 1.13)) * mix(vec3(.97, .995, 1.045), vec3(1.035, 1.005, .955), smoothstep(.02, .55, l));
      vec3 x = max(c - .72, 0.); c = min(c, .72) + .28 * (1. - exp(-x / .34));
      vec2 v = (uv0 - .5) * vec2(min(1.25, wide) * .8, 1.); c *= 1.05 - .27 * smoothstep(.22, .95, dot(v, v) * 2.2);
      c = mix(c * 12.92, 1.055 * pow(max(c, .0001), vec3(1. / 2.4)) - .055, step(.0031308, c));
      gl_FragColor = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255., 1.);`, `
      uniform sampler2D map, shade, g0, g1, g2; uniform vec3 sun, beam; uniform float level, wide;`);
    Object.assign(this, { px, unproject, sun });
  }
  resize(w, h) {
    if (!this.ok) return;
    this.w = w; this.h = h; this.main.setSize(w, h);
    for (const t of this.shade) t.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
    this.glow.forEach((t, i) => t.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))));
  }
  run(mat, to, w, h) { this.px.set(1 / w, 1 / h); this.quad.material = mat; this.r.setRenderTarget(to); this.r.render(this.stage, this.view); }
  /** Where to draw the town. */
  begin() { this.r.setRenderTarget(this.ok ? this.main : null); this.r.clear(); }
  /** `sun` points at the sun; `light` is its colour; `day` runs from 0 to 1. */
  finish(camera, sunward, light, day) {
    if (!this.ok) return;
    const { w, h, sun, level } = this, wide = w / h, p = camera.projectionMatrix.elements;
    this.last.uniforms.level.value = level; this.last.uniforms.wide.value = wide;
    if (level > 1) {
      this.unproject.copy(camera.projectionMatrixInverse); this.ao.uniforms.reach.value = 0.55 * p[5];
      this.run(this.ao, this.shade[0], w >> 1, h >> 1); this.run(this.blur, this.shade[1], w >> 1, h >> 1);
    }
    if (level > 0) {
      sun.copy(sunward).multiplyScalar(1000).add(camera.position).project(camera);
      const ahead = sunward.dot(camera.getWorldDirection(this.dir ??= new THREE.Vector3())), off = Math.max(Math.abs(sun.x), Math.abs(sun.y));
      sun.set(sun.x * 0.5 + 0.5, sun.y * 0.5 + 0.5, ahead > 0 ? day * THREE.MathUtils.smoothstep(1.5 - off, 0, 0.5) : 0);
      this.last.uniforms.beam.value.copy(light); this.bright.uniforms.wide.value = wide;
      this.run(this.bright, this.glow[0], w >> 1, h >> 1);
      for (let i = 1; i < 4; i++) { this.down.uniforms.map.value = this.glow[i - 1].texture; this.run(this.down, this.glow[i], w >> i, h >> i); }
    }
    this.run(this.last, null, w, h);
  }
}
