// Surface textures, all painted in code: small tiling pictures of tarmac, stone, plaster and so on, stacked in one array.
import * as THREE from 'three';
import { dice } from './map.js';

export const SKIN = { plain: 0, asphalt: 1, paver: 2, stone: 3, concrete: 4, dirt: 5, grass: 6, plaster: 7, tin: 8, wood: 9, leaf: 10, slab: 11, paint: 12, glass: 13, metal: 14, slate: 15 };
// How many metres one picture covers, and how strongly it shows, in the order above
const METRES = [3, 5, 2.4, 3.4, 4.5, 4, 3.2, 5, 2.2, 1.6, 1.5, 2.6, 3, 3, 1, 2.6], FORCE = [0.5, 1, 1, 1, 0.9, 1, 1, 0.75, 0.9, 1, 1, 0.9, 0.08, 0, 0.4, 1];
const N = 256, LAYERS = 12;

const rnd = dice(808), clamp = (v) => Math.max(0, Math.min(1, v)), ease = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
/** Smooth noise that repeats, with nx by ny bumps across the picture. */
function noise(nx, ny = nx) {
  const g = Float32Array.from({ length: nx * ny }, rnd), out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    const fy = (y / N) * ny, j = fy | 0, ty = ease(0, 1, fy - j), r0 = (j % ny) * nx, r1 = ((j + 1) % ny) * nx;
    for (let x = 0; x < N; x++) {
      const fx = (x / N) * nx, i = fx | 0, tx = ease(0, 1, fx - i), i1 = (i + 1) % nx, a = g[r0 + i], b = g[r0 + i1], c = g[r1 + i], d = g[r1 + i1];
      out[y * N + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    }
  }
  return out;
}
const layered = (n) => { const a = noise(n), b = noise(n * 2), c = noise(n * 4), d = noise(n * 8); return a.map((v, i) => v * 0.45 + b[i] * 0.28 + c[i] * 0.17 + d[i] * 0.1); };
/** Rounded stones that repeat: for each spot, which stone it is on and how far from the joint. */
function stones(n) {
  const px = [], out = new Float32Array(N * N * 2);
  for (let i = 0; i < n * n; i++) px.push([((i % n) + 0.15 + rnd() * 0.7) / n, (((i / n) | 0) + 0.2 + rnd() * 0.6) / n, rnd()]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let d1 = 9, d2 = 9, id = 0;
    const cx = ((x / N) * n) | 0, cy = ((y / N) * n) | 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const p = px[((cy + j + n) % n) * n + ((cx + i + n) % n)];
      let dx = Math.abs(p[0] - x / N), dy = Math.abs(p[1] - y / N); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy) * 1.3;
      const d = Math.hypot(dx, dy) * n;
      if (d < d1) { d2 = d1; d1 = d; id = p[2]; } else if (d < d2) d2 = d;
    }
    out[(y * N + x) * 2] = id; out[(y * N + x) * 2 + 1] = d2 - d1;
  }
  return out;
}
function paintSkins() {
  const data = new Uint8Array(N * N * 4 * LAYERS), soft = layered(4), mid = layered(8), fine = noise(128), grit = Float32Array.from({ length: N * N }, rnd), broad = noise(3), streak = noise(48, 3), streak2 = noise(110, 5), grain = noise(4, 90);
  const rock = stones(6), pebble = stones(38), leaves = stones(16), blades = new Float32Array(N * N).fill(0.35);
  for (let k = 0; k < 5200; k++) { // grass, one blade at a time
    const x0 = rnd() * N, y0 = rnd() * N, l = 6 + rnd() * 14, lean = (rnd() - 0.5) * 0.9, v = 0.28 + rnd() * 0.55;
    for (let s = 0; s < l; s++) blades[((y0 + s) & 255) * N + ((x0 + s * lean) & 255)] = v * (0.65 + (0.5 * s) / l);
  }
  const tiles = (x, y, cols, rows, shift) => { // a grid of tiles: [tone, how far into the tile, 0 at the joint]
    const v = (y / N) * rows, r = v | 0, u = (x / N) * cols + (r % 2) * shift, c = (u | 0) % cols, fu = u % 1, fv = v % 1;
    return [((Math.sin(c * 12.9 + r * 78.2) * 43758.5) % 1 + 1) % 1, Math.min(Math.min(fu, 1 - fu) * (N / cols), Math.min(fv, 1 - fv) * (N / rows))];
  };
  const recipes = [
    (i) => 0.5 + (soft[i] - 0.5) * 0.4 + (grit[i] - 0.5) * 0.06,
    (i) => { const crack = Math.abs(mid[i] - 0.5) < 0.006 && broad[i] > 0.5 ? -0.16 : 0; return 0.5 + (soft[i] - 0.5) * 0.36 + (fine[i] - 0.5) * 0.14 + (grit[i] - 0.5) * 0.24 + crack; },
    (i, x, y) => { const [t, d] = tiles(x, y, 6, 12, 0.5), v = 0.5 + (t - 0.5) * 0.16 + (soft[i] - 0.5) * 0.25 + (grit[i] - 0.5) * 0.07 - (d < 1.2 ? 0.2 : d < 2.2 ? -0.05 : 0); return [v * 1.02, v, v * 0.97]; },
    (i) => { const id = rock[i * 2], d = rock[i * 2 + 1], v = d < 0.07 ? 0.25 + mid[i] * 0.14 : 0.44 + id * 0.18 + (mid[i] - 0.5) * 0.3 + (grit[i] - 0.5) * 0.07 - ease(0.24, 0.07, d) * 0.12, moss = ease(0.5, 0.72, broad[i] * 0.6 + soft[i] * 0.4) * 0.16; return [v * (1.02 - moss), v * (1 + moss * 0.3), v * (0.95 - moss)]; },
    (i, x, y) => { const joint = x % 128 < 1.5 || y % 128 < 1.5 ? -0.14 : 0, v = 0.5 + (soft[i] - 0.5) * 0.4 + (mid[i] - 0.5) * 0.12 + (grit[i] - 0.5) * 0.08 + joint; return [v, v, v * 0.98]; },
    (i) => { const d = pebble[i * 2 + 1], id = pebble[i * 2], stone = id > 0.86 && d > 0.3 ? 0.13 : 0, v = 0.46 + (soft[i] - 0.5) * 0.6 + (mid[i] - 0.5) * 0.3 + (fine[i] - 0.5) * 0.18 + (grit[i] - 0.5) * 0.14 + stone; return [v * 1.04, v, v * (0.92 + stone * 0.6)]; },
    (i) => { const v = blades[i] * 0.85 + (soft[i] - 0.5) * 0.4 + 0.08, dry = ease(0.52, 0.7, soft[i]) * 0.2; return [v * (0.96 + dry), v, v * (0.88 - dry)]; },
    (i, x, y) => { const run = ease(0.55, 0.95, streak[i]) * 0.13 + ease(0.6, 1, streak2[i]) * 0.07, v = 0.53 + (soft[i] - 0.5) * 0.24 + (grit[i] - 0.5) * 0.04 - run * (0.5 + broad[i]); return [v, v * 0.995, v * (0.985 - run * 0.2)]; },
    (i, x) => { const v = 0.5 + Math.sin((x / N) * Math.PI * 2 * 16) * 0.13 + (soft[i] - 0.5) * 0.25, rust = ease(0.56, 0.74, mid[i] * 0.5 + streak[i] * 0.5) * 0.35; return [v * (1 + rust * 0.4), v * (1 - rust * 0.35), v * (1 - rust * 0.7)]; },
    (i, x, y) => { const p = (y / 64) | 0, v = 0.5 + (grain[(i + p * 37 * N) % (N * N)] - 0.5) * 0.3 + Math.sin(p * 7.3) * 0.05 - (y % 64 < 2 ? 0.22 : 0) + (soft[i] - 0.5) * 0.15; return [v * 1.03, v, v * 0.94]; },
    (i) => { const id = leaves[i * 2], d = leaves[i * 2 + 1]; const v = 0.28 + id * 0.36 + ease(0, 0.4, d) * 0.16; return [v * (0.92 + id * 0.12), v, v * 0.85]; },
    (i, x, y) => { const [t, d] = tiles(x, y, 3, 4, 0.33), v = 0.5 + (t - 0.5) * 0.14 + (soft[i] - 0.5) * 0.34 + (grit[i] - 0.5) * 0.08 - (d < 1.4 ? 0.2 : 0); return [v, v, v * 0.97]; },
  ];
  recipes.forEach((f, layer) => {
    const base = layer * N * N * 4, tmp = new Float32Array(N * N * 3);
    let sum = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, v = f(i, x, y), a = v.length ? v : [v, v, v]; tmp.set(a, i * 3); sum += a[1]; }
    const k = 128 / (sum / (N * N)); // so that a texture never brightens or darkens what it covers
    for (let i = 0; i < N * N; i++) { for (let c = 0; c < 3; c++) data[base + i * 4 + c] = Math.max(0, Math.min(255, tmp[i * 3 + c] * k)); data[base + i * 4 + 3] = 255; }
  });
  const t = new THREE.DataArrayTexture(data, N, N, LAYERS);
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const skins = { value: paintSkins() };
/** What shiny things reflect. The sky keeps these up to date. */
export const air = { zenith: { value: new THREE.Color('#4a88c4') }, horizon: { value: new THREE.Color('#d3e2e2') } };

const list = (a) => a.map((v) => v.toFixed(4)).join(',');
/**
 * Give a material the textures above. `kind`: 'world' for flat faces in place, 'model' for things that move,
 * 'ground' for the hillside and 'hills' for the far country.
 */
export function dress(mat, kind = 'world', extra) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSkins: skins, uZenith: air.zenith, uHorizon: air.horizon });
    sh.vertexShader = `attribute float skin; varying float vSkin; varying vec3 vP, vNn;${kind === 'ground' ? 'attribute vec3 blend; varying vec3 vBlend;' : ''}\n` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vSkin = skin; vP = position; vNn = normal;${kind === 'ground' ? 'vBlend = blend;' : ''}`);
    const pick = {
      world: 'vec2 t = length(n.xz) > .03 ? normalize(vec2(n.z, -n.x)) : vec2(1., 0.); vec2 q = abs(n.y) > .55 && L != 8 ? vP.xz : vec2(dot(vP.xz, t), abs(n.y) > .55 ? dot(vP.xz, vec2(-t.y, t.x)) : vP.y);',
      model: 'vec3 a = abs(n); vec2 q = a.y > .65 ? vP.xz : a.x > a.z ? vP.zy : vP.xy;',
      ground: 'vec2 q = vP.xz;', hills: 'vec2 q = vP.xz;',
    }[kind];
    const cover = {
      ground: `vec3 gr = texture(uSkins, vec3(q / 3.2, 6.)).rgb, di = texture(uSkins, vec3(q / 4., 5.)).rgb, co = texture(uSkins, vec3(q / 4.5, 4.)).rgb, st = texture(uSkins, vec3((q + vP.y * .7) / 4.2, 3.)).rgb;
        float e = far.g * .8 - .4 + (gr.g - .5) * .5;
        vec3 tx = mix(gr, di, smoothstep(.4, .6, vBlend.x + e)); tx = mix(tx, st, smoothstep(.4, .6, vBlend.z + e)); tx = mix(tx, co, smoothstep(.35, .65, vBlend.y + e * .5));`,
      hills: 'vec3 tx = texture(uSkins, vec3(q / 260., 10.)).rgb * .6 + texture(uSkins, vec3(q / 1700., 10.)).rgb * .4;',
    }[kind] ?? 'vec3 tx = mix(vec3(.5), texture(uSkins, vec3(q / METRES[L], float(L < 12 ? L : L == 15 ? 2 : 0))).rgb, FORCE[L]);';
    sh.fragmentShader = `precision highp sampler2DArray; uniform sampler2DArray uSkins; uniform vec3 uZenith, uHorizon; varying float vSkin; varying vec3 vP, vNn; float gHigh = 0., gFade = 1.;${kind === 'ground' ? 'varying vec3 vBlend;' : ''}
      const float METRES[16] = float[16](${list(METRES)}); const float FORCE[16] = float[16](${list(FORCE)});\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        int L = int(vSkin + .5);
        { vec3 n = normalize(vNn); ${pick}
          vec3 far = texture(uSkins, vec3(q / ${kind === 'hills' ? '6000.' : '29.'}, 0.)).rgb;
          ${cover}
          { vec2 w = fwidth(q); gFade = 1. / (1. + dot(w, w) * 9000.); } gHigh = ${kind === 'ground' ? 'tx.g * .05' : kind === 'hills' ? '0.' : `texture(uSkins, vec3(q / METRES[L], float(L < 12 ? L : L == 15 ? 2 : 0)), 1.3).g * (L > 11 && L < 15 ? 0. : FORCE[L]) * ${kind === 'model' ? '.008' : '.045'}`};
          diffuseColor.rgb *= tx * 2. * (.72 + .56 * far.g); }`)
      // The texture stands up from the surface, so low sun picks out stones, planks and cracks
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          vec3 g = sign(det) * (dFdx(gHigh) * r1 + dFdy(gHigh) * r2) * gFade;
          float most = abs(det) * .7, size = length(g); if (size > most) g *= most / size;
          if (abs(det) > 1e-12) normal = normalize(abs(det) * normal + g); }`)
      .replace('#include <opaque_fragment>', `if (L >= 12) { // paint, glass and bare metal catch the sky
          vec3 e = normalize(vViewPosition), r = reflect(-e, normal); float up = dot(r, (viewMatrix * vec4(0., 1., 0., 0.)).xyz), f = pow(1. - abs(dot(e, normal)), 3.);
          vec3 s = up > 0. ? mix(uHorizon, uZenith, smoothstep(0., .7, up)) : uHorizon * .28 * (1. + up * .6);
          outgoingLight = mix(outgoingLight, s, L == 12 ? .07 + .5 * f : L == 13 ? .3 + .6 * f : L == 14 ? .25 + .45 * f : .03 + .42 * f); } // slate shines as if it has just rained
        #if NUM_DIR_LIGHTS > 0
        if (L != 6 && L != 10) { // a sheen where the sun glances off, only where the sun reaches
          vec3 v = normalize(vViewPosition), hv = normalize(v + directionalLights[0].direction); float lit = clamp(dot(reflectedLight.directDiffuse, vec3(1.)) / (dot(diffuseColor.rgb, vec3(1.)) + .02) * .6, 0., 1.);
          outgoingLight += directionalLights[0].color * lit * pow(max(dot(normal, hv), 0.), L >= 12 ? 90. : 22.) * (L >= 12 ? .5 : ${kind === 'model' ? '.025' : '.05'}); }
        #endif
        #include <opaque_fragment>`);
    extra?.(sh);
  };
  mat.customProgramCacheKey = () => `skin-${kind}-${extra ?? ''}`;
  return mat;
}

// A gentler, filmic palette for everything on screen: a little less colour, a little more contrast.
THREE.ShaderChunk.colorspace_fragment = `{ vec3 c = max(gl_FragColor.rgb, 0.); c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, .84); c *= vec3(1.03, 1., .95); c = c * (1. + c * .12) / (1. + c * .17); gl_FragColor.rgb = pow(c, vec3(1.08)); }
` + THREE.ShaderChunk.colorspace_fragment;

/** A picture with holes in it, for leaves and grass. Clear pixels take the fill colour so edges stay clean. */
export function cutout(w, h, fill, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); draw(g);
  const src = g.getImageData(0, 0, w, h).data, out = new Uint8Array(src.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4, a = src[i + 3];
    for (let k = 0; k < 3; k++) out[o + k] = a > 20 ? src[i + k] : fill[k];
    out[o + 3] = a;
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
/** Leaves are lit as if the whole crown were one round shape, whichever side of a leaf you see. */
/** Trees swap from leaves to a flat picture this many metres away, each tree on its own. */
export const SWAP = matchMedia('(pointer: coarse)').matches ? 70 : 115;
export function foliage(map, which) {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.38, alphaToCoverage: true, side: THREE.DoubleSide });
  m.customProgramCacheKey = () => `leaf-${which}`;
  m.onBeforeCompile = (sh) => {
    if (which) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        if (distance(instanceMatrix[3].xyz, cameraPosition) ${which === 'near' ? '>' : '<'} ${SWAP.toFixed(1)}) transformed *= 0.;
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      // Leaves right in front of the camera thin out, so a tree never blocks your view
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
      if (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) > smoothstep(2.2, 6.5, length(vViewPosition))) discard;`);
  };
  return m;
}
