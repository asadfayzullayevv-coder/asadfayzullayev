/*  Real-time 3D for the story art: a flowing light background (shader) and glass objects that
 *  turn in depth, so highlights and refraction move across them like on a real object.
 *  Rendered into video.<lang>.mp4 by tools/render.js (video.html); deterministic: seek(ms) always gives the same frame.
 *  No text and no UI here: the app sets every text over the video (text.json).
 *
 *    const s = Scene3D.create(canvas, 'yaraslav', { reveal: 2500 }); s.seek(ms);
 *    Scene3D.create(canvas, 'gold', { money: true })  → the banknotes falling behind the opened receipt
 *  Build: npm run build:3d  →  player/scene3d.js
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Font } from 'three/examples/jsm/loaders/FontLoader.js';

const W = 390, H = 852, DIST = H / 2 / Math.tan(Math.PI / 12);   // camera distance (fov 30)
export const PERIOD = 7000;                    // the background flow repeats every 7 s (gold loops on it)
const spring = z => { const w = 6.9 / z, wd = w * Math.sqrt(Math.max(1 - z * z, 1e-4));
  return t => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t))); };
const outCubic = t => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3);
const clamp01 = t => Math.min(Math.max(t, 0), 1);
const prog = (ms, at, dur) => clamp01((ms - at) / dur);
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const beat = t => { const p = (t % 1.15) / 1.15; return Math.exp(-(((p - .05) / .05) ** 2)) + .55 * Math.exp(-(((p - .22) / .05) ** 2)); };
const isect = (a, b, c, d) => {        // lines a-b and c-d
  const den = (a[0] - b[0]) * (c[1] - d[1]) - (a[1] - b[1]) * (c[0] - d[0]);
  const p = a[0] * b[1] - a[1] * b[0], q = c[0] * d[1] - c[1] * d[0];
  return [(p * (c[0] - d[0]) - (a[0] - b[0]) * q) / den, (p * (c[1] - d[1]) - (a[1] - b[1]) * q) / den];
};

// ---- background: flowing light, periodic (PERIOD) ------------------------------------------
const NOISE = `
  vec2 hash(vec2 p){ p = vec2(dot(p,vec2(127.1,311.7)), dot(p,vec2(269.5,183.3))); return -1.0 + 2.0*fract(sin(p)*43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
    return mix(mix(dot(hash(i), f), dot(hash(i+vec2(1,0)), f-vec2(1,0)), u.x),
               mix(dot(hash(i+vec2(0,1)), f-vec2(0,1)), dot(hash(i+vec2(1,1)), f-vec2(1,1)), u.x), u.y); }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a*noise(p); p = p*2.03 + 17.1; a *= 0.5; } return v; }
  float fbm3(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 3; i++){ v += a*noise(p); p = p*2.03 + 17.1; a *= 0.45; } return v; }`;
function background(S, tex) {                     // the mockup's own background, flowing
  const B = S.bg || {};
  return new THREE.ShaderMaterial({
    depthWrite: false,
    uniforms: { uTex: { value: tex }, uP: { value: 0 }, uScrim: { value: new THREE.Vector3(...(B.scrim || [100, 345, .14])) }, uLight: { value: 1 }, uSoft: { value: 0 },
      uAmp: { value: B.amp ?? .1 }, uFlow: { value: B.flow ?? 1.7 }, uTz: { value: 0 }, uSway: { value: B.sway ?? 0 }, uPivot: { value: new THREE.Vector2(...(B.pivot || [.5, .5])) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec2 vUv; uniform vec3 uScrim; uniform sampler2D uTex; uniform float uP, uLight, uSoft, uAmp, uSway, uFlow, uTz; uniform vec2 uPivot; ${NOISE}
      void main(){
        vec2 s = (vUv - 0.5)/1.15 + 0.5;                                              // the plane is 15% larger than the view
        vec2 cs = vec2(cos(uP), sin(uP)), cs2 = vec2(cos(2.0*uP), sin(2.0*uP));
        float a = uSway*(sin(uP) + 0.4*sin(2.0*uP + 1.0));                              // stage lights sway around a pivot
        vec2 q = (s - uPivot)*vec2(1.0, 2.185); q = mat2(cos(a), sin(a), -sin(a), cos(a))*q; s = q/vec2(1.0, 2.185) + uPivot;
        vec2 c0 = (s - 0.5)*vec2(1.0, 2.185);                                            // the whole gradient turns and breathes
        float r = 0.08*sin(uP + 0.5), z = 1.04 + 0.05*sin(uP + 2.2);
        c0 = mat2(cos(r), sin(r), -sin(r), cos(r))*c0/z; s = c0/vec2(1.0, 2.185) + 0.5;
        s += uFlow*vec2(0.10*sin(uP + s.y*2.4 + 0.6) + 0.05*sin(2.0*uP - s.y*4.0 + s.x*2.3 + 2.0),   // and its colours travel
                        0.045*cos(uP + s.x*2.8 + 1.3) + 0.025*cos(2.0*uP + s.x*1.9 - s.y*3.1));
        vec2 p = s*vec2(1.6, 3.2);                                                       // liquid flow of the picture
        vec2 d1 = vec2(fbm(p + 0.35*cs), fbm(p + vec2(4.1, 2.3) + 0.35*vec2(cs.y, -cs.x)));
        vec2 d2 = vec2(fbm(p*1.7 + 0.3*cs2 + 9.0), fbm(p*1.7 + vec2(1.7, 6.2) - 0.3*cs2));
        vec2 k = uAmp*vec2(1.0, 0.5);
        vec3 c1 = texture2D(uTex, s + k*d1).rgb, c2 = texture2D(uTex, s + k*1.2*d2).rgb;
        vec3 col = mix(c1, c2, 0.5 + 0.35*sin(uP + s.y*3.0));
        float l = dot(col, vec3(0.3, 0.5, 0.2));                                         // the light breathes
        col *= 1.0 + 0.2*sin(2.0*uP + s.y*4.0 + s.x*2.0)*smoothstep(0.05, 0.5, l);
        col *= 1.0 + 0.24*sin(6.2832*(0.35*s.x + 0.8*s.y) - uP)*smoothstep(0.03, 0.4, l);        // a wave of light sweeps across
        col = mix(col, texture2D(uTex, s, 5.0).rgb, uSoft);
        float y = (1.0 - vUv.y)*852.0*1.15 - 852.0*0.075;                                // the headline stays readable over light parts
        col *= 1.0 - uScrim.z*smoothstep(0.25, 0.8, l)*smoothstep(uScrim.x - 60.0, uScrim.x, y)*smoothstep(uScrim.y + 60.0, uScrim.y, y);
        float x = (vUv.x*1.15 - 0.075)*390.0;                                           // and the teaser lines too
        col *= 1.0 - 0.42*uTz*exp(-pow((x - 195.0)/215.0, 2.0) - pow((y - 425.0)/105.0, 2.0));
        gl_FragColor = vec4(col*uLight, 1.0);
      }`,
  });
}

// ---- film grain (still: it compresses well) + vignette over the whole frame -------------------
function post() {
  return new THREE.ShaderMaterial({
    uniforms: { tex: { value: null }, uGrain: { value: .05 }, res: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D tex; uniform float uGrain; uniform vec2 res;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)))*43758.5453); }
      void main(){
        vec4 c = texture2D(tex, vUv);
        float g = h(floor(vUv*res/1.5)) - 0.5;
        float v = smoothstep(1.3, 0.45, length((vUv - 0.5)*vec2(0.9, 1.0)));
        vec3 x = c.rgb*mix(0.82, 1.0, v);
        x = mix(x, 0.8 + 0.2*(1.0 - exp(-(x - 0.8)/0.2)), step(0.8, x));                 // soft highlight roll-off
        x = mix(x*12.92, 1.055*pow(x, vec3(1.0/2.4)) - 0.055, step(0.0031308, x));       // linear → sRGB
        gl_FragColor = vec4(x + g*uGrain, 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
}

// ---- materials and shapes ------------------------------------------------------------------
const rimLight = (m, k = 1.3, core) => { m.onBeforeCompile = sh => {       // bright glass edge + glowing core, as in the mockups
  const c = core ? new THREE.Color(core.color) : null;
  sh.vertexShader = 'varying vec3 vLoc;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLoc = position;');
  sh.fragmentShader = 'varying vec3 vLoc;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
  `#include <emissivemap_fragment>
   float fr = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
   totalEmissiveRadiance += vec3(1.0, 0.97, 0.94)*(pow(fr, 3.0)*${k.toFixed(2)} + pow(fr, 1.5)*0.12);
   ${c ? `totalEmissiveRadiance += vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})*${(core.k ?? 1).toFixed(2)}*
     pow(1.0 - smoothstep(0.0, ${core.r.toFixed(1)}, length(vLoc.xy - vec2(${(core.x || 0).toFixed(1)}, ${(core.y || 0).toFixed(1)}))), 0.7);` : ''}`); };
  const key = 'rim' + k + JSON.stringify(core || 0); m.customProgramCacheKey = () => key;   // each core its own shader
  return m; };
const frosted = (o) => rimLight(frostedM(o), o.rim ?? 1.3, o.core);
const frostedM = ({ color, att, glow, gi = .35, tr = .72, rough = .6, sheen = '#fff0e4', thick = 22 }) => new THREE.MeshPhysicalMaterial({
  color, transmission: Math.min(.95, tr + .2), roughness: rough * .6, thickness: thick, ior: 1.3, attenuationColor: new THREE.Color(att),
  attenuationDistance: 260, clearcoat: 0.6, clearcoatRoughness: 0.2, specularIntensity: 1, envMapIntensity: .4,
  sheen: 0.2, sheenColor: new THREE.Color(sheen), sheenRoughness: 0.45, emissive: new THREE.Color(glow), emissiveIntensity: gi,
});
const darkGlass = () => new THREE.MeshPhysicalMaterial({
  color: '#161616', transmission: 0.3, roughness: 0.3, thickness: 6, ior: 1.45, clearcoat: 0,
  specularIntensity: .1, envMapIntensity: .06, attenuationColor: new THREE.Color('#0a0a0a'), attenuationDistance: 5,
});
const extrude = (shape, depth, bevel, seg = 48) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * .8,
    bevelSegments: 6, curveSegments: seg });
  g.translate(0, 0, -depth / 2); g.computeVertexNormals(); return g;
};
const glass = (shape, depth, bevel, mat) => new THREE.Mesh(extrude(shape, depth, bevel), mat);
const shapeOf = (pts, c) => new THREE.Shape(pts.map(p => new THREE.Vector2(p[0] - c[0], -(p[1] - c[1]))));
const poly = (pts, S = new THREE.Shape()) => { pts.forEach((p, i) => (i ? S.lineTo(p[0], p[1]) : S.moveTo(p[0], p[1]))); S.closePath(); return S; };
function heart(width) {                         // a square on its corner with two round lobes, tip down
  const d = width / 2.414, s = new THREE.Shape();
  s.moveTo(0, -d); s.lineTo(d, 0); s.absarc(d / 2, d / 2, d / Math.SQRT2, -Math.PI / 4, 3 * Math.PI / 4, false);
  s.absarc(-d / 2, d / 2, d / Math.SQRT2, Math.PI / 4, 5 * Math.PI / 4, false); s.lineTo(0, -d); return s;
}
const starPts = (R, r, n = 5) => Array.from({ length: 2 * n }, (_, i) => {
  const a = Math.PI / 2 + i * Math.PI / n, k = i % 2 ? r : R; return [k * Math.cos(a), k * Math.sin(a)]; });
const star = (R, r, n) => poly(starPts(R, r, n));
function rrect(w, h, r, S = new THREE.Shape(), ox = 0, oy = 0) {
  const x0 = ox - w / 2, x1 = ox + w / 2, y0 = oy - h / 2, y1 = oy + h / 2;
  S.moveTo(x0 + r, y0); S.lineTo(x1 - r, y0); S.quadraticCurveTo(x1, y0, x1, y0 + r); S.lineTo(x1, y1 - r);
  S.quadraticCurveTo(x1, y1, x1 - r, y1); S.lineTo(x0 + r, y1); S.quadraticCurveTo(x0, y1, x0, y1 - r);
  S.lineTo(x0, y0 + r); S.quadraticCurveTo(x0, y0, x0 + r, y0); return S;
}
function flame(w, h, tip = 0) {                // origin at the bottom centre
  const r = w / 2, s = new THREE.Shape();
  s.moveTo(tip, h);                                                              // tip leans, the left side has a notch
  s.bezierCurveTo(tip + r * .55, h * .8, r * 1.12, h * .5, r, r);
  s.absarc(0, r, r, 0, Math.PI, true);
  s.bezierCurveTo(-r * 1.06, h * .44, -r * .95, h * .58, -r * .62, h * .66);
  s.bezierCurveTo(-r * .5, h * .58, -r * .3, h * .62, -r * .22, h * .7);
  s.bezierCurveTo(-r * .1, h * .8, tip - r * .2, h * .9, tip, h);
  return s;
}
// a mockup point (390×852 stage, y down) → world (centre origin, y up)
const place = (o, x, y, z = 0, rz = 0) => {
  o.position.set(x - W / 2, H / 2 - y, z); o.rotation.z = rz;
  o.userData.base = { p: o.position.clone(), r: o.rotation.clone(), s: o.scale.clone() }; return o;
};
/* entrance on a spring from depth, then a slow living idle (float + turn in 3D) */
function pose(o, ms, at, { dur = 1300, z = -1100, spin = -2.2, tilt = .4, roll = -.3, dx = 0, dy = 0, zeta = .45, idle = 1, amp = 8, s0 = 1, seed = 0 } = {}) {
  const b = o.userData.base, a = spring(zeta)(prog(ms, at, dur)), t = ms / 1000;
  o.visible = ms >= at;
  const id = idle * clamp01((ms - at - dur * .55) / 900), k = seed * 1.7;
  o.position.set(b.p.x + dx * (1 - a), b.p.y + dy * (1 - a) + id * amp * Math.sin(t * 1.7 + k), b.p.z + z * (1 - a));
  o.rotation.set(b.r.x + tilt * (1 - a) + id * .13 * Math.sin(t * .95 + k + 1),
    b.r.y + spin * (1 - a) + id * (.26 * Math.sin(t * 1.2 + k) + .06 * Math.sin(t * 2.9 + k)),
    b.r.z + roll * (1 - a) + id * .045 * Math.sin(t * .7 + k));
  const sc = s0 + (1 - s0) * a; o.scale.set(b.s.x * sc, b.s.y * sc, b.s.z * sc);
  return a;
}

// ---- banknotes: the 100 000 so'm note (stories/gold/bill-100000.jpg) for the money rain ----------------------
function moneyRain(root, ctx, n = 18) {
  const mat = new THREE.MeshPhysicalMaterial({ map: ctx.tex(ART('gold', 'bill')), roughness: .5, clearcoat: .35, clearcoatRoughness: .3,
    side: THREE.DoubleSide, envMapIntensity: .8 });
  mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>',     // the back is not mirrored
    'vec2 muv = gl_FrontFacing ? vMapUv : vec2(1.0 - vMapUv.x, vMapUv.y); diffuseColor *= texture2D(map, muv);'); };
  const kinds = [mat];
  const bills = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.PlaneGeometry(150, 81, 14, 4), m = new THREE.Mesh(g, kinds[0]);
    m.userData = { p0: g.attributes.position.array.slice(), x: 20 + 350 * hash(i + 1), at: i * 80 + 120 * hash(i + 9),
      v: 250 + 110 * hash(i + 3), z: -260 + 420 * hash(i + 5), w: 1.6 + 1.4 * hash(i + 7), ph: 6.3 * hash(i + 11), flip: hash(i + 13) > .5 ? 1 : -1 };
    root.add(m); bills.push(m);
  }
  return function (ms) {                                // ms from the moment the receipt opened (all gone by 6 s: then it loops)
    for (const m of bills) {
      const u = m.userData, t = (ms - u.at) / 1000;
      m.visible = t > 0; if (!m.visible) continue;
      const y = -90 + u.v * t, sw = Math.sin(u.w * t + u.ph);
      m.position.set(u.x - W / 2 + 46 * sw, H / 2 - y, u.z);
      m.rotation.set(.9 * Math.sin(u.w * .7 * t + u.ph), u.flip * 1.3 * t, .55 * Math.cos(u.w * t + u.ph));
      const p = m.geometry.attributes.position, a = p.array;          // the paper bends as it falls
      for (let j = 0; j < a.length; j += 3) a[j + 2] = u.p0[j + 2] + 9 * Math.sin(a[j] / 150 * 3.4 + u.w * 2 * t + u.ph) + .0011 * a[j] * a[j] * sw;
      p.needsUpdate = true; m.geometry.computeVertexNormals();
    }
  };
}

// ---- Финал (award): a chrome trophy «SUPER STAR / ANOR AWARDS 2026» --------------------------------------
// a photo studio for chrome: black room, bright softbox strips (their reflections are the chrome look)
function studio() {
  const s = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1);
  s.background = new THREE.Color('#141416');
  const L = (c, k, p, sc, ry = 0) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }));
    m.position.set(...p); m.scale.set(...sc); m.rotation.y = ry; s.add(m); };
  L('#ffffff', 7, [0, 9, -1], [12, .2, 2.4]);          // overhead strip: the tops of the letters
  L('#ffffff', 5, [-7.5, 1.5, 1.5], [.2, 9, 1.3]);     // tall strips left and right: the vertical streaks
  L('#ffe8d0', 3.6, [7.5, 1, -.5], [.2, 9, 1.8]);
  L('#ffffff', 3, [0, 3, -9], [7, .5, .2]);            // behind: the rim on the top edges
  L('#ffffff', 1.6, [-2.2, -2.5, 9], [2, 9, .2]);      // in front, off centre: a soft band down the front faces
  L('#ffffff', 2.4, [1, -2.6, 9], [4.2, 3.2, .2]);      // in front, a little low: the faces of the letters (we look down onto them)
  L('#b8c4ff', .5, [3, -4, 9], [5, 2, .2]);
  L('#2a2622', 1, [0, -7, 0], [30, .1, 30]);           // a dim floor
  return s;
}
// three.js typeface outlines (stories/award/glyphs.json, tools/awardfont.mjs) → one extruded mesh per letter, centred
function letters(data, text, cap, mat, { depth = 20, bevel = 3, wide = 1, slant = 0, track = 0 } = {}) {
  const F = new Font(data), ref = new THREE.ShapeGeometry(F.generateShapes('A', 100)); ref.computeBoundingBox();
  const size = 100 * cap / (ref.boundingBox.max.y - ref.boundingBox.min.y), k = size / data.resolution;
  const M = new THREE.Matrix4().set(wide, slant, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
  const g = new THREE.Group(); let x = 0;
  for (const ch of text) {
    if (ch !== ' ') {
      const geo = new THREE.ExtrudeGeometry(F.generateShapes(ch, size), { depth, bevelEnabled: bevel > 0, bevelThickness: bevel,
        bevelSize: bevel * .55, bevelSegments: 3, curveSegments: 8 });
      geo.applyMatrix4(M); geo.computeBoundingBox();
      const c = new THREE.Vector3(); geo.boundingBox.getCenter(c); geo.translate(-c.x, -c.y, -depth / 2);
      const m = new THREE.Mesh(geo, mat); m.position.set(x + c.x, c.y, 0); g.add(m);
    }
    x += data.glyphs[ch].ha * k * wide + track;
  }
  g.children.forEach(m => { m.position.x -= x / 2; m.userData.home = m.position.clone(); });
  return g;
}
// additive light sprites: a soft glow with a 4-point cross (a twinkle on chrome); a beam (stage light); god rays
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const flareM = (color, streak = 1) => new THREE.ShaderMaterial({ ...ADD, depthTest: false, uniforms: { uA: { value: 0 }, uC: { value: new THREE.Color(color) }, uR: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv*2.0 - 1.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `varying vec2 vUv; uniform float uA, uR; uniform vec3 uC;
    void main(){ vec2 p = vUv; float c = cos(uR), s = sin(uR); p = mat2(c, s, -s, c)*p;
      vec2 q = mat2(0.7071, 0.7071, -0.7071, 0.7071)*p; float r = length(p);
      float g = exp(-r*r*26.0)*1.4 + exp(-r*r*5.0)*0.22
        + ${streak.toFixed(2)}*(exp(-abs(p.y)*70.0 - p.x*p.x*2.2) + exp(-abs(p.x)*70.0 - p.y*p.y*2.2))
        + ${(streak * .35).toFixed(2)}*(exp(-abs(q.y)*90.0 - q.x*q.x*7.0) + exp(-abs(q.x)*90.0 - q.y*q.y*7.0));
      gl_FragColor = vec4(uC*g*uA*smoothstep(1.0, 0.7, r), 1.0); }` });
const beamM = () => new THREE.ShaderMaterial({ ...ADD, uniforms: { uA: { value: 0 }, uC: { value: new THREE.Color('#fff1de') } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `varying vec2 vUv; uniform float uA; uniform vec3 uC;
    void main(){ float a = vUv.y, w = mix(0.03, 0.5, a), x = (vUv.x - 0.5)/w;
      float g = exp(-x*x*3.0)*pow(1.0 - a, 1.6)*smoothstep(0.0, 0.04, a)*(0.75 + 0.25*exp(-x*x*30.0));
      gl_FragColor = vec4(uC*g*uA, 1.0); }` });
const raysM = () => new THREE.ShaderMaterial({ ...ADD, uniforms: { uA: { value: 0 }, uT: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv - 0.5; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `varying vec2 vUv; uniform float uA, uT;
    void main(){ float r = length(vUv), a = atan(vUv.y, vUv.x);
      float rays = 0.55*pow(0.5 + 0.5*sin(a*9.0 + uT*0.12), 6.0) + 0.45*pow(0.5 + 0.5*sin(a*14.0 - uT*0.08 + 1.3), 9.0);
      float g = rays*smoothstep(0.5, 0.06, r)*smoothstep(0.0, 0.08, r) + 0.6*exp(-r*r*30.0);
      gl_FragColor = vec4(vec3(1.0, 0.88, 0.74)*g*uA, 1.0); }` });
const sprite = (mat, size) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat); m.renderOrder = 10; m.frustumCulled = false; return m; };

const CHROME = () => new THREE.MeshPhysicalMaterial({ color: '#f4f4f7', metalness: 1, roughness: .11, envMapIntensity: 1.5 });
const BLACK_CHROME = () => new THREE.MeshPhysicalMaterial({ color: '#36363c', metalness: 1, roughness: .17, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.25 });
// where the trophy stands: the top of the pedestal at this stage point; bars: [x0, top y on the stage]
const TROPHY = { x: 195, y: 486, bottom: 930, bars: [[47, 466], [71, 436], [95, 452], [119, 464], [143, 478]] };
const bulge = x => 10 * Math.max(0, 1 - ((x + 21) / 54) ** 2);     // the front of the column bows out a little (a highlight runs down it)

// ---- mockup art in 3D (Итоги года: the neon digits light up like real tubes) ----------------------------
const ART = (id, n) => ((window.WRAPPED_ART || {})[id] || {})[n];
// a slow drift field over the mockup (pixels in, pixels out): each digit floats on its own, yet two layers that share a
// point of light move it the same way, so no seam opens where digits meet
const WOB = [[3.4, .012, 1.7, 0], [1.6, .007, -1.1, 0], [3.4, .011, 1.3, 1], [1.6, .008, .9, 2.1], [16, .009, 1.2, 0]];
const wob = (x, y, t, w) => { const f = ([a, k, s, ph], v) => a * Math.sin(v * k + t * s + ph) * w;
  return [f(WOB[0], y) + f(WOB[1], x), f(WOB[2], x) + f(WOB[3], y), f(WOB[4], x + y)]; };
const wobGLSL = 'vec3 wob(vec2 p){ return uW*vec3(' + [[0, 'p.y', 1, 'p.x'], [2, 'p.x', 3, 'p.y']].map(([i, u, j, v]) =>
  [[i, u], [j, v]].map(([n, c]) => { const [a, k, sp, ph] = WOB[n]; return `${a.toFixed(3)}*sin(${c}*${k.toFixed(4)}+uT*${sp.toFixed(3)}+${ph.toFixed(3)})`; }).join('+'))
  .concat(`${WOB[4][0].toFixed(3)}*sin((p.x+p.y)*${WOB[4][1].toFixed(4)}+uT*${WOB[4][2].toFixed(3)})`).join(',') + '); }';
function litPlane(ctx, url, [x, y, w, h], z) {             // light added onto the scene (the mockup neon, or its glow)
  const k = 1 - z / DIST;                                  // keep the mockup size at this depth
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: ctx.tex(url) }, uB: { value: 0 }, uS: { value: -999 }, uR: { value: new THREE.Vector4(x, y, w, h) },
      uT: { value: 0 }, uW: { value: 0 }, uK: { value: k } },
    vertexShader: `varying vec2 vUv; uniform vec4 uR; uniform float uT, uW, uK; ${wobGLSL}
      void main(){ vUv = uv; vec3 d = wob(uR.xy + vec2(uv.x, 1.0 - uv.y)*uR.zw);
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position + vec3(uK*d.x, -uK*d.y, d.z), 1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform sampler2D map; uniform float uB, uS; uniform vec4 uR;
      void main(){
        vec3 c = texture2D(map, vUv).rgb;
        vec2 p = uR.xy + vec2(vUv.x, 1.0 - vUv.y)*uR.zw;                         // mockup pixels
        float sw = exp(-pow((p.y + 0.5*p.x - uS)/34.0, 2.0));                     // a glint runs over the glass
        gl_FragColor = vec4(c*uB*(1.0 + 1.4*sw), 1.0);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
  });
  const g = place(new THREE.Mesh(new THREE.PlaneGeometry(w * k, h * k, Math.ceil(w / 6), Math.ceil(h / 6)), m), x + w / 2, y + h / 2, z, 0);
  g.position.x *= k; g.position.y *= k; g.userData.base.p.copy(g.position); return g;
}
// ---- New Year fireworks: a rocket climbs, bursts, and its sparks gather into the 2026 neon ---------------
const rnd = i => hash(i * 1.618 + .37);
function fireworks(root, ctx, digits, origin, { EMB = 800, palette = null, size = 1, rocket: withRocket = true, flash: fl = 1 } = {}) {
  const N = 1500, tot = digits.length * N + EMB;
  // every spark twice: the head (points) and its light trail (a line from where it was 50 ms ago)
  const A = { target: new Float32Array(tot * 6), color: new Float32Array(tot * 6), rnd: new Float32Array(tot * 8), dig: new Float32Array(tot * 2), tail: new Float32Array(tot * 2) };
  const put = (name, i, v) => { const n = v.length; A[name].set(v, 2 * i * n); A[name].set(v, (2 * i + 1) * n); };
  for (let i = 0; i < tot; i++) { put('rnd', i, [rnd(i), rnd(i + 7e4), rnd(i + 1.4e5), rnd(i + 2.1e5)]); put('dig', i, [-1]); A.tail[2 * i + 1] = 1;
    put('color', i, palette ? palette[Math.floor(rnd(i + 6e5) * palette.length)] : [1, .62 + .3 * rnd(i + 9e5), .3 + .35 * rnd(i + 8e5)]); }
  const lg = new THREE.BufferGeometry(), pg = new THREE.BufferGeometry(), idx = [];
  for (let i = 0; i < tot; i++) idx.push(2 * i);
  lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tot * 6), 3));
  for (const [k, n] of [['target', 3], ['color', 3], ['rnd', 4], ['dig', 1], ['tail', 1]]) { const at = new THREE.BufferAttribute(A[k], n); lg.setAttribute(k, at); pg.setAttribute(k, at); }
  pg.setAttribute('position', lg.attributes.position); pg.setIndex(idx);
  digits.forEach(({ url, rect: [x, y, w, h], z }, d) => ctx.img(url, im => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data, pick = [];
    for (let j = 0; j < w * h; j++) { const l = Math.max(px[j * 4], px[j * 4 + 1], px[j * 4 + 2]); if (l > 70) pick.push(j); }
    const k = 1 - z / DIST;
    for (let n = 0; n < N; n++) {
      const i = d * N + n, j = pick[Math.floor(rnd(i + 3e5) * pick.length)], u = j % w, v = Math.floor(j / w);
      put('target', i, [(x + u + .5 - W / 2) * k, (H / 2 - y - v - .5) * k, z]);
      const r = px[j * 4] / 255, gg = px[j * 4 + 1] / 255, b = px[j * 4 + 2] / 255, m = Math.max(r, gg, b, .01);
      put('color', i, [r / m, gg / m, b / m]); put('dig', i, [d]);
    }
    for (const k of ['target', 'color', 'dig']) lg.attributes[k].needsUpdate = true;
  }));
  const common = `attribute vec3 target, color; attribute vec4 rnd; attribute float dig, tail;
    uniform float uT, uPx; uniform vec3 uO; varying vec3 vC; varying float vA;
    vec3 spark(float t, out float a, out float e){
      float th = rnd.x*6.2832, cz = rnd.w*2.0 - 1.0, sz = sqrt(1.0 - cz*cz);
      vec3 dir = vec3(cos(th)*sz, sin(th)*sz, 0.6*cz);                              // a shell of sparks
      float sp = (fract(rnd.y*3.7) < 0.72 ? 440.0 : 250.0)*(0.9 + 0.2*fract(rnd.y*7.3)), dr = 2.6;
      vec3 p = uO + dir*sp*(1.0 - exp(-dr*t))/dr + vec3(0.0, -55.0*t*t, 0.0);     // out, slowing, falling
      a = exp(-t*2.0)*0.6 + 0.4; e = 0.0;
      if (dig >= 0.0) {                                                            // then pulled into the digit
        float g0 = 0.3 + 0.1*dig + 0.25*rnd.z, gd = 0.55 + 0.3*fract(rnd.y*13.1);
        e = clamp((t - g0)/gd, 0.0, 1.0); e = e*e*(3.0 - 2.0*e);
        vec3 q = mix(p, target, e);
        vec2 sw = vec2(-(target.y - uO.y), target.x - uO.x);
        q.xy += sw*0.2*sin(3.1416*e)*(rnd.z - 0.5)*2.0;                             // a little swirl on the way
        p = q; a = mix(a, 1.0, e)*(1.0 - clamp((t - g0 - gd - 0.08)/0.35, 0.0, 1.0));
      } else a *= 1.0 - clamp((t - 0.45 - 0.8*rnd.z)/0.6, 0.0, 1.0);             // embers fade as they fall
      a *= (0.72 + 0.28*sin(t*40.0 + rnd.w*60.0))*pow(smoothstep(0.0, 0.32, t), 2.0);        // twinkle; no white blob at the burst
      return p;
    }
    vec3 tint(float e){ return mix(vec3(1.0, 0.86, 0.7), color, smoothstep(0.0, 0.18, uT)); }`;            // white-hot, then each its colour
  const head = new THREE.ShaderMaterial({
    uniforms: { uT: { value: -1 }, uO: { value: origin.clone() }, uPx: { value: 1 } },
    vertexShader: common + `
      void main(){ float a, e; vec3 p = spark(uT, a, e);
        vec4 mv = modelViewMatrix*vec4(p, 1.0); gl_Position = projectionMatrix*mv;
        gl_PointSize = uPx*${size.toFixed(2)}*(1.8 + 2.0*exp(-uT*1.8))*(${DIST.toFixed(1)}/-mv.z);
        vC = tint(e); vA = uT > 0.0 ? a : 0.0; }`,
    fragmentShader: `varying vec3 vC; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4((vC*exp(-d*d*22.0) + vec3(1.0, 0.95, 0.85)*exp(-d*d*90.0)*0.5)*vA*1.3, 1.0); }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
  });
  const trail = new THREE.ShaderMaterial({ uniforms: head.uniforms,
    vertexShader: common + `
      void main(){ float a, e, a2, e2; spark(uT, a2, e2); float t = uT - tail*0.055*(1.0 - 0.7*e2); vec3 p = spark(max(t, 0.0), a, e);
        gl_Position = projectionMatrix*modelViewMatrix*vec4(p, 1.0);
        vC = tint(e); vA = uT > 0.0 ? a*(1.0 - tail) : 0.0; }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ gl_FragColor = vec4(vC*vA*1.2, 1.0); }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
  });
  const lines = new THREE.LineSegments(lg, trail), pts = new THREE.Points(pg, head);
  lines.frustumCulled = pts.frustumCulled = false; lines.renderOrder = 5; pts.renderOrder = 6; root.add(lines); root.add(pts);
  const mat = head;
  // the rocket: a bright head with a trail of sparks
  const TR = 40, rg = new THREE.BufferGeometry(), rpos = new Float32Array(TR * 3), ra = new Float32Array(TR);
  rg.setAttribute('position', new THREE.BufferAttribute(rpos, 3)); rg.setAttribute('a', new THREE.BufferAttribute(ra, 1));
  const rmat = new THREE.ShaderMaterial({ uniforms: { uPx: mat.uniforms.uPx },
    vertexShader: `attribute float a; uniform float uPx; varying float vA;
      void main(){ vA = a; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); gl_PointSize = uPx*(1.5 + 5.0*a); }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5);
      gl_FragColor = vec4(vec3(1.0, 0.82, 0.55)*exp(-d*d*16.0)*vA*1.8 + vec3(1.0)*exp(-d*d*70.0)*vA, 1.0); }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  const rocket = new THREE.Points(rg, rmat); rocket.frustumCulled = false; rocket.renderOrder = 6; root.add(rocket);
  // the flash of the burst
  const fmat = new THREE.ShaderMaterial({ uniforms: { uF: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uF; void main(){ float d = length(vUv - 0.5)*2.0;
      gl_FragColor = vec4(vec3(1.0, 0.85, 0.7)*(exp(-d*d*140.0)*0.3 + exp(-d*d*9.0)*0.07)*smoothstep(1.0, 0.6, d)*uF, 1.0); }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), fmat); flash.position.copy(origin); flash.renderOrder = 4; root.add(flash);
  const from = new THREE.Vector3(origin.x + 30, -H / 2 - 40, origin.z);
  return {
    seek(ms, B, px) {                    // B: the burst time (ms)
      mat.uniforms.uT.value = (ms - B) / 1000; mat.uniforms.uPx.value = px;
      const up = 650, t0 = B - up;
      rocket.visible = withRocket && ms > t0 && ms < B + 60;
      for (let j = 0; j < TR; j++) {
        const tt = clamp01((ms - j * 9 - t0) / up), e = 1 - Math.pow(1 - tt, 2.2);
        const wob = 6 * Math.sin(tt * 9) * (1 - tt);
        rpos.set([from.x + (origin.x - from.x) * e + wob + (j ? (rnd(j + ms * .01) - .5) * j * .5 : 0), from.y + (origin.y - from.y) * e - (j ? j * .6 : 0), origin.z], j * 3);
        ra[j] = (ms - j * 9 > t0 ? 1 : 0) * Math.pow(1 - j / TR, 1.6) * (j ? .55 + .45 * rnd(j * 3 + Math.floor(ms / 33)) : 1.2);
      }
      rg.attributes.position.needsUpdate = rg.attributes.a.needsUpdate = true;
      const f = ms - B; fmat.uniforms.uF.value = fl * (f < 0 ? 0 : f < 60 ? f / 60 : Math.exp(-(f - 60) / 260));
    },
  };
}
// a neon tube starting up: it catches, drops out, catches again, then holds with a short over-bright flash
const FLICK = [[0, 0], [30, .75], [70, .08], [120, .02], [150, .9], [210, .25], [250, .35], [290, 1]];
function ignite(u) {
  if (u <= 0) return 0;
  if (u >= 290) return 1 + .45 * Math.exp(-(u - 290) / 220);
  let i = 1; while (FLICK[i][0] < u) i++;
  const [t0, v0] = FLICK[i - 1], [t1, v1] = FLICK[i], f = Math.min((u - t0) / 18, 1);
  return v0 + (v1 - v0) * f * (t1 - t0 > 0 ? 1 : 0);
}
function badge(ctx, id, n, [x, y, w, h], z) {
  const k = 1 - z / DIST;
  const m = new THREE.MeshBasicMaterial({ map: ctx.tex(ART(id, n)), transparent: true, depthWrite: false, depthTest: false });
  const g = place(new THREE.Mesh(new THREE.PlaneGeometry(w * k, h * k, Math.ceil(w / 6), Math.ceil(h / 6)), m), x + w / 2, y + h / 2, z, 0);
  g.position.x *= k; g.position.y *= k; g.userData.base.p.copy(g.position); return g;
}

// ---- stories -----------------------------------------------------------------------------
const STORIES = {
  itogi: {                                         // New Year fireworks burst and gather into the mockup's 2026 neon
    bg: { amp: .12, scrim: [100, 330, .1] }, rim: '#ff4ad0',
    build(root, opt, ctx) {
      const A = n => ART('itogi', n), Z = { d2a: 30, d0: -30, d2b: 50, d6: 0 };
      // the four sway as one piece: where two digits meet, the light between them is split across both layers, so any
      // motion of one against the other opens a dark seam
      const sway = new THREE.Group(); root.add(sway);
      const digits = Object.entries(Z).map(([n, z]) => {
        const glow = litPlane(ctx, A(n + '_g'), A(n + '_gr'), z - 4), tube = litPlane(ctx, A(n), A(n + '_r'), z);
        sway.add(glow); sway.add(tube); return { tube, glow };
      });
      const fw = fireworks(root, ctx, Object.entries(Z).map(([n, z]) => ({ url: A(n), rect: A(n + '_r'), z })),
        new THREE.Vector3(0, H / 2 - 560, 0));
      const far = [[-150, 200, -1400, [[1, .3, .35], [1, .75, .3], [1, 1, 1]]], [150, 170, -1800, [[.4, 1, .45], [.6, .4, 1], [1, .9, .5]]],
        [-20, 260, -2200, [[1, .5, .2], [.9, .3, 1], [.4, .8, 1]]]]
        .map(([x, y, z, pal]) => fireworks(root, ctx, [], new THREE.Vector3(x, y, z), { EMB: 420, palette: pal, size: 1.6, rocket: false, flash: .35 }));
      // each icon badge rides on its digit (a child of its neon, just in front): it always covers the mended stroke under it
      const zs = Object.values(Z), badges = [['bHeart', 0], ['bBasket', 1], ['bCard', 3], ['bBag', 2]].map(([n, d], i) => {
        const b = badge(ctx, 'itogi', n, A(n + '_r'), zs[d] + 1), t = digits[d].tube;
        b.position.sub(t.position); b.userData.base.p.copy(b.position); b.renderOrder = 10 + i; t.add(b);
        const [x, y, w, h] = A(n + '_r'); return { b, d, c: [x + w / 2, y + h / 2], k: 1 - (zs[d] + 1) / DIST };
      });
      return { digits, badges, fw, far, sway, px: ctx.px };
    },
    animate(o, ms, R) {
      const t = ms / 1000, B = R + 250, at = i => B + 1050 + i * 110;            // the burst; each digit lights as its sparks land
      o.fw.seek(ms, B, o.px());
      o.far.forEach((f, i) => f.seek(ms, B + 2700 + i * 1650, o.px()));          // and far away, the city keeps celebrating
      o.digits.forEach(({ tube, glow }, i) => {
        const u = ms - at(i), b = ignite(u), id = clamp01((u - 300) / 900);
        const breathe = 1 + .06 * Math.sin(t * 2.1 + i * 1.9) * id;
        tube.material.uniforms.uB.value = b * breathe;
        glow.material.uniforms.uB.value = (.1 + 1.2 * Math.max(b - 1, 0)) * b * breathe;
        const sw = ms - B - 2100;                                                   // then a glint every 3.5 s
        tube.material.uniforms.uS.value = sw > 0 ? 200 + ((sw % 3500) / 1600) * 900 : -999;
        tube.visible = glow.visible = u > 0;
      });
      const sw = clamp01((ms - at(3) - 300) / 900);                              // once all four are lit
      o.digits.forEach(({ tube, glow }) => [tube, glow].forEach(m => { m.material.uniforms.uT.value = t; m.material.uniforms.uW.value = sw; }));
      o.sway.position.set(0, 5 * Math.sin(t * 1.3) * sw, 20 * Math.sin(t * .9) * sw);
      o.sway.rotation.set(.05 * Math.sin(t * .7) * sw, .1 * Math.sin(t * .8) * sw, .012 * Math.sin(t * .6) * sw);
      o.badges.forEach(({ b, d, c, k }) => {                                      // pops in place as its digit lights up
        const [dx, dy, dz] = wob(c[0], c[1], t, sw);                                // and drifts with the neon under it
        b.position.copy(b.userData.base.p).add(new THREE.Vector3(k * dx, -k * dy, dz));
        const a = spring(.42)(prog(ms, at(d) + 60, 700)), s = .6 + .4 * a;
        b.visible = ms >= at(d) + 60; b.scale.set(s, s, 1); b.rotation.z = .5 * (1 - a);
      });
    },
  },



  dinara: {
    bg: { amp: .12 }, rim: '#ff6a9a',
    build(root) {
      const hR = place(glass(heart(200), 8, 6, frosted({ color: '#ffd0f2', att: '#ff4ac0', glow: '#e040b0', gi: .3, core: { color: '#ff3cc0', r: 95, k: 1.2 } })), 342, 588, -60, -.45);
      const hL = place(glass(heart(215), 8, 6, frosted({ color: '#e8d0ff', att: '#b060ff', glow: '#9a40e0', gi: .3, core: { color: '#a040ff', r: 100, k: 1.2 } })), 52, 560, -90, .42);
      const hC = place(glass(heart(300), 10, 6, frosted({ color: '#ffe0d0', att: '#ff6a3a', glow: '#ff4a1a', gi: .3, core: { color: '#ff3a08', r: 175, y: 15, k: 1.8 } })), 196, 500, 0, -.18);
      [hR, hL, hC].forEach(m => root.add(m)); return { hR, hL, hC };
    },
    animate(o, ms, R) {
      pose(o.hR, ms, R + 250, { seed: 1, spin: 2 }); pose(o.hL, ms, R + 420, { seed: 2 });
      const a = pose(o.hC, ms, R + 650, { dur: 1500, spin: -2.6, seed: 0, amp: 6 });
      const b = 1 + .055 * beat(ms / 1000) * clamp01((ms - R - 1800) / 600);
      o.hC.scale.multiplyScalar(b * (a > 0 ? 1 : 1));
    },
  },

  pays: {                                          // only the light: the headline is the art
    bg: { amp: .07, sway: .03, pivot: [.5, .5], scrim: [310, 560, .3] }, rim: '#ff8a3c',
    build() { return {}; }, animate() {},
  },

  friday: {
    bg: { amp: .12 }, rim: '#ff6aa0',
    build(root) {
      const pm = c => frosted({ color: c, att: '#ff6a6a', glow: '#ff5a7a', gi: .28, tr: .7 });
      const page = (w, h, r, x, y, z, c) => { const s = rrect(w, h, r); const g = extrude(s, 6, 5); g.translate(0, -h / 2, 0);  // hinge on the top edge
        const m = place(new THREE.Mesh(g, pm(c)), x, y - h / 2 + h / 2 - 0, z); m.position.y = H / 2 - (y - h / 2); m.userData.base.p.copy(m.position); return m; };
      const pages = [page(250, 262, 46, 248, 500, -90, '#ffd8d0'), page(150, 190, 36, 28, 468, -140, '#ffd0e0'),
        page(140, 160, 34, 372, 470, -160, '#ffd8c8'), page(262, 170, 40, 150, 680, -110, '#ffdcd0')];
      pages.forEach(p => root.add(p));
      const hrt = place(glass(heart(290), 10, 6, frosted({ color: '#dcd0ff', att: '#6a3aff', glow: '#5a2aff', gi: .3, core: { color: '#6a2cff', r: 130, k: 2 } })), 266, 574, 40, .36);     // tip to the right, as in the mockup
      root.add(hrt); return { pages, hrt };
    },
    animate(o, ms, R) {
      o.pages.forEach((p, i) => pose(p, ms, R + 200 + i * 120, { dur: 1200, z: -200, spin: 0, tilt: -1.5, roll: 0, zeta: .5, amp: 4, seed: i }));
      pose(o.hrt, ms, R + 950, { dur: 1400, spin: -2.4, seed: 3 });
      o.hrt.scale.multiplyScalar(1 + .05 * beat(ms / 1000) * clamp01((ms - R - 2100) / 600));
    },
  },

  purchase: {
    bg: { amp: .12 }, rim: '#e070ff',
    build(root) {
      const w = 290, h = 318, n = 11, d = 13, S = new THREE.Shape(), tw = w / n;
      S.moveTo(-w / 2, -h / 2);
      for (let i = 0; i < n; i++) { S.lineTo(-w / 2 + tw * (i + .5), -h / 2 + d); S.lineTo(-w / 2 + tw * (i + 1), -h / 2); }
      S.lineTo(w / 2, h / 2);
      for (let i = n - 1; i >= 0; i--) { S.lineTo(-w / 2 + tw * (i + .5), h / 2 - d); S.lineTo(-w / 2 + tw * i, h / 2); }
      S.closePath();
      S.holes.push(new THREE.Path(starPts(120, 50).map(([x, y]) => new THREE.Vector2(x, y - 6))));
      const rc = place(glass(S, 10, 5, frosted({ color: '#f0dcff', att: '#c070f0', glow: '#a040d0', gi: .2, tr: .66, core: { color: '#c860f0', r: 170, k: .7 } })), 195, 565, 0, 0);
      root.add(rc); return { rc };
    },
    animate(o, ms, R) {                            // fed up from below like a printed receipt, then turns slowly
      pose(o.rc, ms, R + 250, { dur: 1600, z: -300, dy: -760, spin: .9, tilt: 1.1, roll: .1, zeta: .55, amp: 7 });
    },
  },

  taxi: {
    bg: { amp: .09, sway: .02, pivot: [.5, 1.0] }, rim: '#ffb040',
    build(root) {
      const car = place(new THREE.Group(), 195, 524, 0, 0); car.rotation.x = -.12; car.userData.base.r.x = -.12; root.add(car);
      const C = [195, 524];
      car.add(new THREE.Mesh(extrude(shapeOf([[95, 463], [322, 463], [350, 585], [40, 585]], C), 8, 4),
        frosted({ color: '#fff2dc', att: '#ffc070', glow: '#ffb050', gi: .25, tr: .7 })));
      const lights = [[110, 503], [195, 503], [278, 503], [153, 543], [235, 543]].map(([x, y]) => {
        const m = new THREE.Mesh(extrude(rrect(40, 40, 6), 10, 3), new THREE.MeshPhysicalMaterial({ color: '#ff9408', emissive: new THREE.Color('#ff6a00'),
          emissiveIntensity: 0, roughness: .3, clearcoat: 1, transmission: .25, thickness: 10, envMapIntensity: 1 }));
        m.position.set(x - C[0], -(y - C[1]), 12); car.add(m); return m;
      });
      return { car, lights };
    },
    animate(o, ms, R) {                            // drives in, brakes, the checker lights come on and chase
      const t = ms / 1000, a = pose(o.car, ms, R + 250, { dur: 1300, z: -200, dx: 620, spin: .7, tilt: 0, roll: .08, zeta: .62, amp: 0 });
      const brake = prog(ms, R + 1000, 900);
      o.car.rotation.x += -.12 * Math.sin(brake * Math.PI * 2) * Math.exp(-brake * 3);
      o.car.position.y += 3.5 * Math.sin(t * 7.3) * clamp01((ms - R - 1600) / 500) * .6 + 3 * Math.sin(t * 1.9);
      o.lights.forEach((m, i) => {
        const on = prog(ms, R + 1150 + i * 110, 260), blink = on > 0 && on < 1 ? (Math.sin(on * 18) > 0 ? 1 : .2) : on;
        m.material.emissiveIntensity = blink * (.8 + .55 * Math.max(0, Math.sin(t * 4.2 - i * 1.1))) * (ms > R + 1150 ? 1 : 0);
        m.position.z = 12 + 6 * (1 - spring(.4)(on));
      });
    },
  },

  gold: {                                          // only the light (the receipt paper is drawn in video.html); money: the rain
    bg: { amp: .12 }, rim: '#5aa0ff',
    build(root, opt, ctx) { return opt.money ? { rain: moneyRain(root, ctx) } : {}; },
    animate(o, ms, R, opt) { if (o.rain) o.rain(ms - opt.from); },
  },


  award: {                                        // the trophy rises out of the dark, the chrome letters slam on, a sparkle; confetti
    bg: { amp: .05, flow: .6, scrim: [100, 340, .12] }, rim: '#ffd9b0', env: studio,
    build(root, opt, ctx) {
      const G = (window.WRAPPED_ART || {}).award, T = TROPHY, Hh = T.bottom - T.y, dark = BLACK_CHROME(), chrome = CHROME();
      const trophy = place(new THREE.Group(), T.x, T.y, 0); root.add(trophy);
      const tilt = new THREE.Group(); tilt.rotation.x = .14; trophy.add(tilt);     // we look a little down onto its top
      // the pedestal: a column, round on the left, flat in front (the engraving), then 5 fluted bars stepping up to the star
      const plan = new THREE.Shape(); plan.moveTo(-75, -75); plan.quadraticCurveTo(-21, -95, 33, -75); plan.quadraticCurveTo(45, -75, 45, -63);
      plan.lineTo(45, 63); plan.quadraticCurveTo(45, 75, 33, 75); plan.lineTo(-75, 75); plan.absarc(-75, 0, 75, Math.PI / 2, Math.PI * 1.5, false);
      const up = g => { g.rotateX(-Math.PI / 2); return g; };
      const body = new THREE.Mesh(up(new THREE.ExtrudeGeometry(plan, { depth: Hh, bevelEnabled: true, bevelThickness: 6, bevelSize: 5, bevelSegments: 6, curveSegments: 64 })), dark);
      body.position.y = -Hh; tilt.add(body);
      T.bars.forEach(([x0, top]) => { const h = T.bottom - top;
        const b = new THREE.Mesh(up(new THREE.ExtrudeGeometry(rrect(20, 80, 9.5), { depth: h, bevelEnabled: true, bevelThickness: 3, bevelSize: 2.5, bevelSegments: 4, curveSegments: 24 })), dark);
        b.position.set(x0 + 11, -Hh, 0); tilt.add(b); });
      // the engraving on the front: ANOR / AWARDS / 2026, satin metal, raised a hair so its edges catch the light
      const eng = new THREE.MeshPhysicalMaterial({ color: '#a4a4ad', metalness: .9, roughness: .36, envMapIntensity: 1.1 });
      [['ANOR', 0], ['AWARDS', -30], ['2026', -60]].forEach(([t, y]) => { const w = letters(G.engrave, t, 22, eng, { depth: 1.6, bevel: .5, track: .6 });
        w.position.set(-22, -92 + y, 0); w.children.forEach(m => { const x = m.position.x - 22, d = (bulge(x + .5) - bulge(x - .5));
          m.position.z = 80.6 + bulge(x); m.rotation.y = -Math.atan(d); }); tilt.add(w); });
      // SUPER / STAR: bright chrome, a wide sporty italic, on an arc around the top
      const opts = { depth: 26, bevel: 3.4, wide: 1.16, slant: .2, track: -1 };
      const word = (t, cap, x, y, z, arc) => { const w = letters(G.star, t, cap, chrome, opts); w.position.set(x, y, z);
        w.children.forEach(m => { const h = m.userData.home, th = h.x / arc; m.position.set(arc * Math.sin(th), h.y, arc * Math.cos(th) - arc); m.rotation.y = th;
          m.userData.home = m.position.clone(); m.userData.rot = th; }); tilt.add(w); return w; };
      const super_ = word('SUPER', 38, -52, 46, 20, 300), star_ = word('STAR', 50, 50, 3, 92, 320);
      // the sparkle on the tallest bar
      const spark = new THREE.Mesh(extrude(star(40, 7.5, 4), 8, 2.8, 24), chrome);
      const sb = T.bars[1]; spark.position.set(sb[0] + 11, T.y - sb[1] + 48, 10); tilt.add(spark);
      // light: god rays behind, two stage beams, the reveal flash, twinkles on the chrome
      const rays = sprite(raysM(), 1000); rays.position.set(30, 0, -420); rays.renderOrder = -1; trophy.add(rays);
      const beams = [-1, 1].map(s => { const g = new THREE.PlaneGeometry(1, 1); g.translate(0, .5, 0);
        const m = new THREE.Mesh(g, beamM()); m.scale.set(340, 1350, 1); place(m, 195 + s * 250, 940, -350); m.userData.s = s; m.renderOrder = -1; root.add(m); return m; });
      const flash = sprite(flareM('#fff4e6', 1.4), 900); place(flash, 205, 440, 120); root.add(flash);
      const tw = [[-136, 70, 0], [-10, 80, 0], [96, 50, 0], [158, 22, 0], [-142, 2, 0], [40, 8, 0]].map(([x, y]) => {
        const f = sprite(flareM('#ffffff', 1), 70); f.position.set(x, y, 60); tilt.add(f); return f; });
      const sparkFlare = sprite(flareM('#fff6ea', 1.2), 210); sparkFlare.position.copy(spark.position).z += 20; tilt.add(sparkFlare);
      // confetti: silver and champagne foil, shot up from the trophy when the sparkle lights, fluttering down
      const N = 64, cg = new THREE.PlaneGeometry(6, 12), cm = new THREE.MeshStandardMaterial({ metalness: .85, roughness: .28, side: THREE.DoubleSide, envMapIntensity: 1.4 });
      const conf = new THREE.InstancedMesh(cg, cm, N); conf.frustumCulled = false; root.add(conf);
      const pal = ['#e9e9ee', '#d9b97a', '#f3e2bc', '#c9c9d2', '#b08a52'].map(c => new THREE.Color(c));
      for (let i = 0; i < N; i++) conf.setColorAt(i, pal[i % pal.length]);
      // dust in the beams (the teaser)
      const dn = 46, dp = new Float32Array(dn * 3), dust = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: '#ffe9d0', size: 2.4, ...ADD, opacity: .55, sizeAttenuation: true }));
      dust.geometry.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dust.frustumCulled = false; root.add(dust);
      return { trophy, tilt, super_, star_, spark, rays, beams, flash, tw, sparkFlare, conf, dust, dp, scene: ctx.scene, base: trophy.userData.base };
    },
    animate(o, ms, R) {
      const t = ms / 1000, D = new THREE.Object3D();
      // the trophy: rises out of the dark while it turns to us, then breathes
      const a = spring(.62)(prog(ms, R - 60, 1500)), idle = clamp01((ms - R - 1200) / 1200);
      o.trophy.visible = ms > R - 60;
      o.trophy.position.set(o.base.p.x, o.base.p.y - 620 * (1 - a) + idle * 4 * Math.sin(t * 1.3), o.base.p.z);
      o.trophy.rotation.set(0, -.2 - 1.7 * (1 - a) + idle * .1 * Math.sin(t * .8 + .4), 0);
      // the letters slam on from in front of the camera, one by one
      const land = (w, at) => w.children.forEach((m, i) => { const h = m.userData.home, b = spring(.5)(prog(ms, at + i * 65, 850));
        m.visible = ms > at + i * 65;
        m.position.set(h.x, h.y + 60 * (1 - b), h.z + 1100 * (1 - b)); m.rotation.set(-1.1 * (1 - b), m.userData.rot + .9 * (1 - b) * (i % 2 ? 1 : -1), .5 * (1 - b)); });
      land(o.super_, R + 650); land(o.star_, R + 980);
      // the sparkle pops, then turns forever
      const sp = spring(.34)(prog(ms, R + 1480, 900)); o.spark.visible = ms > R + 1480;
      o.spark.scale.setScalar(Math.max(sp, .001)); o.spark.rotation.set(0, .55 * Math.sin(t * 1.3), (1 - sp) * 3);
      // reflections: a light sweep across all the chrome as it lands, then a slow drift
      const sw = outCubic(prog(ms, R + 1500, 1100));
      o.scene.environmentRotation.set(0, -.5 + 1.1 * sw + .18 * Math.sin(2 * Math.PI * ms / PERIOD) * clamp01((ms - R - 2600) / 1500), 0);
      // god rays and beams
      o.rays.material.uniforms.uA.value = .13 * outCubic(prog(ms, R + 100, 1400)) * (1 + .12 * Math.sin(t * 1.1));
      o.rays.material.uniforms.uT.value = t;
      const te = clamp01(ms / 700), conv = outCubic(prog(ms, R - 700, 700));
      o.beams.forEach((b, i) => { const s = b.userData.s;
        const sweep = s * (.4 + .28 * Math.sin(t * 1.35 + i * 1.9)), aim = s * Math.atan2(250, 940 - 420);
        b.rotation.z = sweep * (1 - conv) + aim * conv;
        b.material.uniforms.uA.value = .6 * te * (1 + .25 * beat(t + i * .3) * (ms < R ? 1 : 0)) * (1 - .55 * outCubic(prog(ms, R + 200, 1200))); });
      // the flash at the reveal (a white bloom with a long streak)
      const f = Math.max(0, ms - R + 120) / 1000, fa = ms > R - 120 ? Math.exp(-f * 4.2) * clamp01(f * 14) : 0;
      o.flash.material.uniforms.uA.value = 1.1 * fa; o.flash.visible = fa > .003; o.flash.scale.setScalar(.6 + 1.6 * f);
      // twinkles on the chrome
      o.tw.forEach((s, i) => { const per = 2.6, ph = ((ms - R - 1900 - i * 430) / 1000) / per, u = ph - Math.floor(ph), v = ms > R + 1900 + i * 430 ? Math.max(0, 1 - Math.abs(u * per - .25) / .25) : 0;
        s.material.uniforms.uA.value = v * v * .9; s.material.uniforms.uR.value = .3 * i + t * .5; s.visible = v > 0; });
      const sf = prog(ms, R + 1480, 1) ? Math.exp(-Math.max(0, ms - R - 1500) / 380) * 1.4 + .45 + .15 * Math.sin(t * 3.1) : 0;
      o.sparkFlare.material.uniforms.uA.value = sf * clamp01((ms - R - 1480) / 60); o.sparkFlare.visible = ms > R + 1480; o.sparkFlare.material.uniforms.uR.value = t * .25;
      // confetti: shot up from the top, then flutters down
      const c0 = R + 1520, k = 2.3;
      for (let i = 0; i < o.conf.count; i++) {
        const tt = (ms - c0 - 25 * (i % 8)) / 1000, h1 = hash(i + 1), h2 = hash(i + 31), h3 = hash(i + 61);
        if (tt <= 0) { D.scale.setScalar(0); D.updateMatrix(); o.conf.setMatrixAt(i, D.matrix); continue; }
        const vx = (h1 - .5) * 820, vy = 650 + 520 * h2, vz = (h3 - .5) * 500, vt = 95 + 45 * h3, e = (1 - Math.exp(-k * tt)) / k;
        const x = 210 - W / 2 + vx * e + 26 * Math.sin(tt * (2 + 2 * h2) + 6 * h1) * clamp01(tt - .4);
        const y = H / 2 - 440 + vy * e - vt * (tt - e);
        D.position.set(x, y, 40 + vz * e); D.rotation.set(tt * (3 + 4 * h1), tt * (2 + 3 * h2), tt * (1.5 + 2 * h3)); D.scale.setScalar(1); D.updateMatrix();
        o.conf.setMatrixAt(i, D.matrix);
      }
      o.conf.instanceMatrix.needsUpdate = true;
      // dust drifting in the beams (fades as the room lights up)
      for (let i = 0; i < o.dp.length / 3; i++) {
        const h1 = hash(i + 101), h2 = hash(i + 131), h3 = hash(i + 151);
        o.dp[i * 3] = -W / 2 + W * ((h1 + .012 * t * (h3 - .5)) % 1) + 8 * Math.sin(t * .6 + 6 * h2);
        o.dp[i * 3 + 1] = -H / 2 + H * ((h2 + .02 * t * (.5 + h1)) % 1);
        o.dp[i * 3 + 2] = -200 + 300 * h3;
      }
      o.dust.geometry.attributes.position.needsUpdate = true;
      o.dust.material.opacity = .55 * te * (1 - .7 * outCubic(prog(ms, R, 1500)));
    },
  },

  top: {
    bg: { amp: .12, scrim: [110, 380, .2] }, rim: '#ffffff',
    build(root) {
      const m = (c, g) => frosted({ color: c, att: '#ffb080', glow: g, gi: .45, tr: .66, sheen: '#ffffff' });
      const big = place(glass(star(152, 66), 12, 7, frosted({ color: '#fff0e6', att: '#ffb080', glow: '#ffd8c0', gi: .28, tr: .64, sheen: '#ffffff', core: { color: '#ffffff', r: 100, k: 1.8 } })), 188, 556, 0, 0);
      const small = [[98, 461, 38, -.25], [309, 465, 44, .3], [40, 661, 56, .22], [334, 636, 32, -.1]]
        .map(([x, y, R, rz], i) => place(glass(star(R, R * .44), 7, 4, m('#ffd6c0', '#ff9c70')), x, y, -60 - i * 20, rz));
      root.add(big); small.forEach(s => root.add(s)); return { big, small };
    },
    animate(o, ms, R) {
      const t = ms / 1000;
      pose(o.big, ms, R + 300, { dur: 1600, spin: -Math.PI * 2, seed: 0, amp: 6 });
      o.small.forEach((s, i) => {
        pose(s, ms, R + 900 + i * 130, { dur: 900, z: 200, spin: 0, tilt: 0, roll: 1.2, s0: 0, zeta: .38, amp: 5, seed: i + 1 });
        s.rotation.z += .25 * Math.sin(t * .9 + i) * clamp01((ms - R - 1500) / 800);
        s.scale.multiplyScalar(1 + .1 * Math.max(0, Math.sin(t * 2.6 + i * 1.9)) ** 6);
      });
    },
  },

  streak: {
    bg: { amp: .1, sway: .02, pivot: [.5, 0] }, rim: '#ff7a30',
    build(root) {
      const orange = () => frosted({ color: '#ffe0c8', att: '#ff8a3a', glow: '#ff6a1a', gi: .25, tr: .66, core: { color: '#ff7a1a', r: 80, y: 60, k: 1.4 } });
      const f = (w, h, tip, x, y, z, mat, rz = 0) => { const m = place(glass(flame(w, h, tip), 9, 5, mat), x, y, z, rz);
        m.userData.p0 = m.geometry.attributes.position.array.slice(); m.userData.h = h; return m; };
      const back = f(135, 165, 8, 272, 540, -170, orange(), -.1);
      const left = f(150, 230, -10, 34, 672, -80, orange(), .15);
      const right = f(140, 190, 10, 332, 692, -60, orange(), -.12);
      const main = f(250, 345, 30, 196, 700, 0, frosted({ color: '#f2d4ff', att: '#c040ff', glow: '#c834f0', gi: .3, tr: .62, core: { color: '#c42cff', r: 190, y: 150, k: 1.6 } }));
      const flames = [main, left, right, back]; flames.forEach(m => root.add(m)); return { flames };
    },
    animate(o, ms, R) {                            // rise from the base, then flicker: the tips sway and stretch
      const t = ms / 1000;
      o.flames.forEach((m, i) => {
        const a = spring(.5)(prog(ms, R + 250 + i * 160, 1100)), b = m.userData.base;
        m.visible = ms > R + 250 + i * 160;
        m.scale.set(.55 + .45 * a, Math.max(a, .02), 1); m.position.copy(b.p); m.rotation.copy(b.r);
        m.rotation.y = .22 * Math.sin(t * .9 + i) * clamp01((ms - R - 1200) / 900);
        const pos = m.geometry.attributes.position, A = pos.array, P = m.userData.p0, h = m.userData.h, k = i * 2.3;
        for (let j = 0; j < A.length; j += 3) {
          const yn = clamp01(P[j + 1] / h);
          A[j] = P[j] + h * (.055 * yn * yn * Math.sin(t * 5.1 + k) + .025 * yn ** 3 * Math.sin(t * 8.7 + k * 2));
          A[j + 1] = P[j + 1] * (1 + .045 * yn * Math.sin(t * 6.3 + k));
        }
        pos.needsUpdate = true;
      });
    },
  },

  prime: {
    bg: { amp: .05, sway: .045, pivot: [.5, .55] }, rim: '#ff8a3c',
    build(root) {
      const clock = place(new THREE.Group(), 200, 505, 0, 0); clock.rotation.y = -.34; clock.rotation.x = .1;
      clock.userData.base.r.copy(clock.rotation); root.add(clock);
      clock.add(new THREE.Mesh(extrude(rrect(250, 250, 16), 10, 5), frosted({ color: '#ffd8b4', att: '#ff8030', glow: '#ff7020', gi: .25, tr: .66, core: { color: '#ff8a2a', r: 150, k: 1.6 } })));
      const white = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: .6, roughness: .3 });
      [0, 1, 2, 3].forEach(i => { const m = new THREE.Mesh(new THREE.BoxGeometry(3, 24, 3), white);
        const a = i * Math.PI / 2; m.position.set(100 * Math.sin(a), 100 * Math.cos(a), 10); m.rotation.z = -a; clock.add(m); });
      const hand = (L, w) => { const g = new THREE.BoxGeometry(w, L, 4); g.translate(0, L / 2 - 6, 0); const m = new THREE.Mesh(g, white); m.position.z = 14; clock.add(m); return m; };
      const hH = hand(76, 7), hM = hand(118, 6);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, 6, 32), white); hub.rotation.x = Math.PI / 2; hub.position.z = 17; clock.add(hub);
      return { clock, hH, hM };
    },
    animate(o, ms, R) {                            // flips in; the hands race from 18:00 to 20:25, then tick on minute by minute
      pose(o.clock, ms, R + 250, { dur: 1400, spin: -2.6, amp: 6 });
      const run = outCubic(prog(ms, R + 500, 1700)), ticks = Math.max(0, (ms - R - 2400) / 1000);
      const n = Math.floor(ticks), f = spring(.35)(clamp01((ticks - n) / .45));
      const hours = 18 + (20 + 25 / 60 - 18) * run + (n + (ms > R + 2400 ? f : 0)) / 60;
      o.hM.rotation.z = -(hours % 1) * Math.PI * 2; o.hH.rotation.z = -((hours % 12) / 12) * Math.PI * 2;
    },
  },

  sheikh: {
    bg: { amp: .1, sway: .03, pivot: [.5, 0] }, rim: '#ffa040',
    build(root) {
      const S = new THREE.Shape(); S.absarc(0, 0, 150, 0, Math.PI * 2, false);
      const m = new THREE.Path(); m.moveTo(-104, -12); m.lineTo(104, -12); m.absarc(0, -12, 104, 0, -Math.PI, true); S.holes.push(m);
      const face = place(glass(S, 12, 6, frosted({ color: '#a4a4b4', att: '#2a2a36', glow: '#14141c', gi: .2, tr: .62, rough: .45, sheen: '#d8d8ff' })), 195, 560, 0, 0);
      root.add(face);
      const yellow = (c, g) => new THREE.MeshPhysicalMaterial({ color: c, emissive: new THREE.Color(g), emissiveIntensity: .4, roughness: .35,
        transmission: .3, thickness: 6, clearcoat: 1, clearcoatRoughness: .15, envMapIntensity: 1.1 });
      const eye = (x, y, rz) => {
        const e = place(new THREE.Group(), x, y, 34, rz); root.add(e);
        const back = new THREE.Mesh(extrude(rrect(104, 50, 6), 4, 2), yellow('#e2a400', '#a06a00')); back.position.set(4, 7, -8); e.add(back);
        e.add(new THREE.Mesh(extrude(rrect(108, 54, 6), 5, 2.5), yellow('#ffd44a', '#d89400')));
        const coin = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 2, 40), yellow('#ffb400', '#ff9a00')); coin.rotation.x = Math.PI / 2; coin.position.z = 6.2; e.add(coin);   // on the face of the note, whole
        [-35, 35].forEach(dx => { const d = new THREE.Mesh(extrude(rrect(18, 6, 3), 1.5, .5), yellow('#ffb400', '#ff9a00')); d.position.set(dx, 0, 6.3); e.add(d); });
        return e;
      };
      return { face, eyes: [eye(126, 494, .06), eye(264, 494, -.05)] };       // inside the face
    },
    animate(o, ms, R) {                            // the smile spins in, money drops into the eyes: ka-ching
      const t = ms / 1000;
      pose(o.face, ms, R + 250, { dur: 1400, spin: -2.4, amp: 6 });
      const laugh = prog(ms, R + 1750, 1300);
      o.face.position.y += 9 * Math.abs(Math.sin(laugh * Math.PI * 3)) * (1 - laugh);
      o.eyes.forEach((e, i) => {
        // the notes come down from above into the eyes and settle (a soft spring: no dropping past them into the mouth)
        pose(e, ms, R + 1000 + i * 160, { dur: 1000, z: 40, dy: 700, spin: .5, tilt: .25, roll: (i ? -1 : 1) * .25, zeta: .8, amp: 0, seed: i });
        e.rotation.z += .035 * Math.sin(t * 1.5 + i * 2) * clamp01((ms - R - 2200) / 600);
        const b = e.userData.base.p, fb = o.face.userData.base.p, fq = o.face.quaternion;   // the eyes turn with the face
        const d = e.position.clone().sub(b);
        e.position.copy(b).sub(fb).applyQuaternion(fq).add(o.face.position).add(d);
        e.quaternion.premultiply(fq);
        const k = Math.max(beat((ms - R - 1750) / 1000 * .25) * (ms > R + 1750 ? 1 : 0), beat(Math.max(0, ms - R - 4300) / 1000 * .25) * (ms > R + 4300 ? 1 : 0));
        e.scale.multiplyScalar(1 + .05 * k);
      });
    },
  },

  valeriya: {
    bg: { amp: .1 }, rim: '#b080ff',
    build(root) {
      const km = frosted({ color: '#ece2ff', att: '#a080ff', glow: '#7a50ff', gi: .22, tr: .7 });
      const kg = extrude(rrect(33, 46, 9), 10, 4), keys = [];
      [[9, 13, 506], [9, 13, 566], [7, 58, 626]].forEach(([n, x0, y], row) => {
        for (let i = 0; i < n; i++) keys.push(place(new THREE.Mesh(kg, km), x0 + 16.5 + i * 41.4, y, -40, 0));
      });
      keys.push(place(new THREE.Mesh(extrude(rrect(194, 30, 9), 10, 4), km), 195, 677, -40, 0));
      keys.forEach(k => root.add(k));
      const hrt = place(glass(heart(240), 10, 6, frosted({ color: '#d8dcff', att: '#5a5aff', glow: '#5a3aff', gi: .3, core: { color: '#4a50ff', r: 110, k: 2 } })), 178, 470, 40, -.2);
      root.add(hrt); return { keys, hrt };
    },
    animate(o, ms, R) {                            // the keyboard pops in, someone types, the heart rises out of it and beats
      o.keys.forEach((k, i) => {
        const b = k.userData.base, at = R + 200 + (b.p.x + W / 2) / W * 380 + Math.round((H / 2 - b.p.y - 506) / 60) * 90;
        pose(k, ms, at, { dur: 800, z: -320, spin: 0, tilt: -.9, roll: 0, zeta: .5, amp: 0, idle: 0 });
        const slot = Math.floor((ms - R - 1900) / 130);
        if (slot >= 0 && Math.floor(hash(slot) * o.keys.length) === i) { const q = ((ms - R - 1900) % 130) / 130; k.position.z -= 9 * Math.sin(q * Math.PI); }
      });
      pose(o.hrt, ms, R + 1050, { dur: 1400, dy: -260, z: -300, spin: -2.2, seed: 2 });
      o.hrt.scale.multiplyScalar(1 + .05 * beat(ms / 1000 + .4) * clamp01((ms - R - 2200) / 600));
    },
  },

  yaraslav: {
    bg: { amp: .05, sway: .045, pivot: [.5, -.05] }, rim: '#ff8a3c',
    build(root) {
      const top = [195, 362], rt = [352, 493], ri = [298, 565], br = [326, 692], bi = [212, 624], bl = [124, 649],
        li = [119, 552], lt = [23, 470];
      const tl = isect(top, [150, 443], lt, [102, 459]), tr = isect(top, [250, 452], [292, 472], rt);
      const C = [205, 532];                                         // star centre in the mockup
      const st = new THREE.Group(); root.add(st); st.position.set(C[0] - W / 2, H / 2 - C[1], 0);
      st.add(new THREE.Mesh(extrude(shapeOf([top, tr, rt, ri, br, bi, bl, li, lt, tl], C), 8, 6), frosted({ color: '#f6dcc8', att: '#e7b08a', glow: '#7a5a48', core: { color: '#ff8a3a', r: 120, k: .9 } })));
      // sunglasses, sitting on the star
      const glasses = new THREE.Group(); st.add(glasses);
      const G0 = [200, 452]; glasses.position.set(G0[0] - C[0], -(G0[1] - C[1]), 30);
      const lens = cx => { const s = new THREE.Shape(); s.moveTo(cx + 47 - G0[0], 0);
        s.absellipse(cx - G0[0], -3, 47, 59, 0, -Math.PI, true); s.lineTo(cx + 47 - G0[0], 0); return s; };
      const gl = darkGlass(), frame = new THREE.MeshPhysicalMaterial({ color: '#262626', roughness: 0.4, metalness: 0,
        specularIntensity: .35, envMapIntensity: .3 });
      [151, 249].forEach(cx => glasses.add(new THREE.Mesh(extrude(lens(cx), 6, 3.5), gl)));
      const barM = new THREE.Mesh(extrude(rrect(195, 9, 4, new THREE.Shape(), 198.5 - G0[0], -4.5), 6, 2.5), frame); barM.position.z = 4; glasses.add(barM);
      // the temples: from the hinge back past the star (as on a head) and up, the ends hooked down and rounded
      [[[104, 456, 2], [121, 432, -26], [139, 410, -52], [147, 412, -62], [152, 424, -68]],
       [[295, 456, 2], [278, 432, -26], [260, 410, -52], [252, 412, -62], [247, 424, -68]]].forEach(pts => {
        const v = pts.map(([x, y, z]) => new THREE.Vector3(x - G0[0], -(y - G0[1]), z)), r = 3.6;
        glasses.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v, false, 'centripetal'), 48, r, 14), frame));
        [v[0], v[v.length - 1]].forEach(q => { const c = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), frame); c.position.copy(q); glasses.add(c); });
      });
      return { star: st, glasses, base: st.position.clone(), gbase: glasses.position.clone() };
    },
    animate(o, ms, R) {
      // star: spins in from depth on a spring, then floats and turns slowly in 3D
      const a = spring(0.45)(prog(ms, R + 250, 1500));
      o.star.visible = ms > R + 250;
      const t = (ms - R) / 1000, idle = clamp01((ms - R - 1500) / 900);
      o.star.position.z = -1400 * (1 - a);
      o.star.rotation.y = -2.4 * Math.PI * (1 - a) + idle * (0.32 * Math.sin(t * 1.35) + 0.08 * Math.sin(t * 3.1));
      o.star.rotation.x = 0.5 * (1 - a) + idle * 0.16 * Math.sin(t * 0.95 + 1);
      o.star.rotation.z = -0.35 * (1 - a) + idle * 0.05 * Math.sin(t * 0.7);
      o.star.position.y = o.base.y + idle * 9 * Math.sin(t * 1.9);
      const imp = prog(ms, R + 1520, 600), sq = Math.sin(imp * Math.PI) * Math.exp(-imp * 3) * 0.07;   // impact when the glasses land
      o.star.scale.set(1 + sq, 1 - sq, 1);
      // glasses: put on from above and close to the camera, then ride with the star; look over the frames
      const g = spring(0.5)(prog(ms, R + 1050, 1100));
      o.glasses.visible = ms > R + 1050;
      o.glasses.position.y = o.gbase.y + 260 * (1 - g);
      const gz = outCubic(prog(ms, R + 1050, 700));            // depth: no spring overshoot (it went through the star)
      o.glasses.position.z = o.gbase.z + 520 * (1 - gz);
      o.glasses.rotation.x = -0.9 * (1 - gz);
      const lk = prog(ms, R + 3900, 1300), look = Math.sin(lk * Math.PI);
      o.glasses.position.y -= 16 * look; o.glasses.rotation.x += 0.35 * look;
      o.glasses.rotation.z = 0.04 * Math.sin(t * 2.3) * idle;
    },
  },
};

export function has(id) { return !!STORIES[id]; }

export function create(canvas, id, opt = {}) {
  const S = STORIES[id], R = opt.reveal ?? 2500;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(opt.dpr || window.devicePixelRatio || 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(S.env ? S.env() : new RoomEnvironment(), S.env ? .02 : .04).texture;
  const fov = 30, dist = H / 2 / Math.tan(fov * Math.PI / 360);
  const cam = new THREE.PerspectiveCamera(fov, W / H, 10, 6000); cam.position.set(0, 0, dist);
  const key = new THREE.DirectionalLight('#fff0e0', 2.2); key.position.set(-300, 500, 600); scene.add(key);
  const rim = new THREE.DirectionalLight(S.rim || '#ff8a3c', 1.2); rim.position.set(400, -200, -300); scene.add(rim);
  // background plane far behind, filling the view (seen through the glass)
  const tex = new THREE.Texture(), bgMat = background(S, tex), bz = -1500, k = (dist - bz) / dist;
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(W * k * 1.15, H * k * 1.15), bgMat); bg.position.z = bz; scene.add(bg);
  const root = new THREE.Group(); scene.add(root);
  const wait = [], ctx = { scene, img(url, cb) { wait.push(new Promise(res => { const im = new Image(); im.onload = () => { cb(im); res(); }; im.src = url; })); },
    px: () => renderer.getPixelRatio(),
    tex(url) { const t = new THREE.Texture(); wait.push(new Promise(res => { const im = new Image();
    im.onload = () => { t.image = im; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; res(); }; im.src = url; })); return t; } };
  const o = S.build(root, opt, ctx);
  // offscreen target → grain / vignette pass
  const rt = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType });
  const pp = post(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), pp), pscene = new THREE.Scene(); pscene.add(quad);
  const ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  function resize() {
    const w = canvas.clientWidth || W, h = canvas.clientHeight || H;
    renderer.setSize(w, h, false); const s = renderer.getPixelRatio();
    rt.setSize(w * s, h * s); pp.uniforms.res.value.set(w * s, h * s);
    cam.aspect = w / h; cam.updateProjectionMatrix();
  }
  resize();
  function seek(ms) {
    const t = ms / 1000;
    bgMat.uniforms.uP.value = 2 * Math.PI * ms / PERIOD;
    const on = clamp01((ms - (R - 150)) / 800);
    bgMat.uniforms.uTz.value = 1 - outCubic(on);
    bgMat.uniforms.uLight.value = (opt.teaserLight ?? 0.5) + (1 - (opt.teaserLight ?? 0.5)) * outCubic(on);   // the teaser text sits on it
    bgMat.uniforms.uSoft.value = 0.6 * (1 - outCubic(on));
    pp.uniforms.uGrain.value = 0.07 - 0.035 * on;
    S.animate(o, ms, R, opt);
    // camera: slow drift (periodic, so a looping story loops cleanly)
    cam.position.z = dist * (1 - 0.02 * (1 - Math.cos(2 * Math.PI * ms / PERIOD)) * clamp01(ms / R));
    cam.position.x = 6 * Math.sin(2 * Math.PI * ms / PERIOD);
    renderer.setRenderTarget(rt); renderer.render(scene, cam);
    renderer.setRenderTarget(null); pp.uniforms.tex.value = rt.texture; renderer.render(pscene, ocam);
  }
  const ready = new Promise(res => {                // the background picture (data URL from stories/bg.js)
    const im = new Image(); im.onload = () => { tex.image = im; tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter; tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping; tex.needsUpdate = true; res(); };
    im.src = (window.WRAPPED_BG || {})[id] || opt.bg;
  }).then(() => Promise.all(wait));
  return { seek, resize, ready, dispose() { renderer.dispose(); } };
}
