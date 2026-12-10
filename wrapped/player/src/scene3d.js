/*  Real-time 3D for the story art: a flowing light background (shader) and glass objects that
 *  turn in depth, so highlights and refraction move across them like on a real object.
 *  Rendered into video.mp4 by tools/render.js (video.html); deterministic: seek(ms) always gives the same frame.
 *  No text and no UI here: the app sets every text over the video (text.json).
 *
 *    const s = Scene3D.create(canvas, 'yaraslav', { reveal: 2500 }); s.seek(ms);
 *    Scene3D.create(canvas, 'gold', { money: true })  → the banknotes falling after the receipt is pulled out
 *  Build: npm run build:3d  →  player/scene3d.js
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import GLYPHS from './glyphs.json';

const W = 390, H = 852;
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
const raw = c => { const k = new THREE.Color(c); return new THREE.Vector3(k.r, k.g, k.b); };     // linear; the post pass encodes to sRGB
function background(S) {
  const pal = S.palette, B = S.bg || {};
  return new THREE.ShaderMaterial({
    depthWrite: false,
    uniforms: { uP: { value: 0 }, uLight: { value: 1 }, uSoft: { value: 0 },
      uMode: { value: { beams: 0, flow: 1, diag: 2 }[B.mode || 'flow'] }, uLift: { value: B.lift ?? 0 }, uBias: { value: B.bias ?? 0 },
      uSpot: { value: new THREE.Vector4(...(B.spot || [.5, .5, .3, 0])) }, uScale: { value: B.scale ?? 1 },
      c0: { value: raw(pal[0]) }, c1: { value: raw(pal[1]) }, c2: { value: raw(pal[2]) }, c3: { value: raw(pal[3]) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uP, uLight, uSoft, uMode, uLift, uBias, uScale; uniform vec4 uSpot; uniform vec3 c0, c1, c2, c3; ${NOISE}
      void main(){
        vec2 p = vec2(vUv.x*1.5, vUv.y*0.8)*uScale;
        vec2 cs = vec2(cos(uP), sin(uP)), cs2 = vec2(cos(2.0*uP), sin(2.0*uP));
        float w = fbm(p*1.2 + 0.35*cs);                                             // slow large flow
        float b;
        if (uMode < 0.5) {                                                           // stage beams
          float sway = sin(uP + p.y*2.6)*0.22 + sin(2.0*uP - p.y*1.4)*0.12;
          b = fbm3(vec2(p.x*2.3 + 1.5*w + sway, p.y*0.35 + 0.22*cs.y));
        } else if (uMode < 1.5) {                                                    // soft liquid light
          vec2 q = vec2(fbm(p*0.9 + 0.28*cs), fbm(p*0.9 + vec2(5.2, 1.3) + 0.28*vec2(cs.y, -cs.x)));
          b = fbm(p*0.75 + 1.8*q + 0.12*cs2);
        } else {                                                                     // diagonal light streaks
          vec2 d = mat2(0.6, -0.8, 0.8, 0.6)*vec2(p.x, p.y*1.9);
          b = fbm3(vec2(d.x*2.4 + 1.3*w + 0.18*sin(uP + d.y*2.0), d.y*0.28 + 0.2*cs.x));
        }
        b = mix(b, w*0.8, uSoft);
        float s = clamp(b*1.9 + 0.5 + uBias, 0.0, 1.0);
        s *= mix(1.0, mix(0.55, 1.4, smoothstep(0.98, 0.3, vUv.y)), max(uLift, 0.0));    // lit bottom
        s *= mix(1.0, mix(1.35, 0.6, smoothstep(0.95, 0.2, vUv.y)), max(-uLift, 0.0));   // lit top
        float sp = smoothstep(uSpot.z, 0.0, length((vUv - uSpot.xy)*vec2(1.0, 2.2)));
        s = clamp(s + uSpot.w*sp, 0.0, 1.0);
        vec3 col = mix(c0, c1, smoothstep(0.12, 0.4, s));
        col = mix(col, c2, smoothstep(0.36, 0.66, s));
        col = mix(col, c3, smoothstep(0.62, 0.95, s));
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
        float v = smoothstep(1.25, 0.35, length((vUv - 0.5)*vec2(0.9, 1.0)));
        vec3 x = c.rgb*mix(0.72, 1.0, v);
        x = mix(x, 0.8 + 0.2*(1.0 - exp(-(x - 0.8)/0.2)), step(0.8, x));                 // soft highlight roll-off
        x = mix(x*12.92, 1.055*pow(x, vec3(1.0/2.4)) - 0.055, step(0.0031308, x));       // linear → sRGB
        gl_FragColor = vec4(x + g*uGrain, 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
}

// ---- materials and shapes ------------------------------------------------------------------
const rimLight = (m, k = .9) => { m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
  `#include <emissivemap_fragment>
   float fr = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
   totalEmissiveRadiance += vec3(1.0, 0.97, 0.94)*(pow(fr, 3.0)*${k.toFixed(2)} + pow(fr, 1.5)*0.12);`); }; return m; };   // the bright glass edge of the mockups
const frosted = (o) => rimLight(frostedM(o), o.rim ?? .9);
const frostedM = ({ color, att, glow, gi = .35, tr = .72, rough = .6, sheen = '#fff0e4', thick = 22 }) => new THREE.MeshPhysicalMaterial({
  color, transmission: Math.min(.95, tr + .2), roughness: rough * .6, thickness: thick, ior: 1.3, attenuationColor: new THREE.Color(att),
  attenuationDistance: 260, clearcoat: 0.6, clearcoatRoughness: 0.2, specularIntensity: 1, envMapIntensity: .4,
  sheen: 0.2, sheenColor: new THREE.Color(sheen), sheenRoughness: 0.45, emissive: new THREE.Color(glow), emissiveIntensity: gi,
});
const darkGlass = () => new THREE.MeshPhysicalMaterial({
  color: '#3c3c3c', transmission: 0.6, roughness: 0.3, thickness: 6, ior: 1.45, clearcoat: 1, clearcoatRoughness: 0.08,
  envMapIntensity: .9, attenuationColor: new THREE.Color('#0c0c0c'), attenuationDistance: 5,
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

// ---- banknotes (so'm) for the money rain --------------------------------------------------------
function billTexture(v, c0, c1) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 240; const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 512, 240); gr.addColorStop(0, c0); gr.addColorStop(1, c1);
  g.fillStyle = gr; g.beginPath(); g.roundRect(0, 0, 512, 240, 16); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 4; g.beginPath(); g.roundRect(14, 14, 484, 212, 10); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 2;
  for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(130, 120, 30 + i * 9, 26 + i * 8, 0, 0, Math.PI * 2); g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,.85)';                      // pomegranate (anor): fruit and crown
  g.beginPath(); g.arc(130, 128, 30, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(116, 100); g.lineTo(122, 84); g.lineTo(130, 96); g.lineTo(138, 84); g.lineTo(144, 100); g.fill();
  g.fillStyle = '#ffffff'; g.textAlign = 'right';
  g.font = "900 64px 'Anor Display Upright', Inter, sans-serif"; g.fillText(v, 478, 132);
  g.font = "900 30px 'Anor Display Upright', Inter, sans-serif"; g.fillText("SO'M", 478, 184);
  g.font = "900 26px 'Anor Display Upright', Inter, sans-serif"; g.textAlign = 'left'; g.fillText(v, 34, 210);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function moneyRain(root, n = 30) {
  const kinds = [['200 000', '#5c4fd6', '#b9b2ff'], ['100 000', '#1f9a74', '#9be6c3'], ['50 000', '#c9771f', '#ffd39a']]
    .map(([v, a, b]) => new THREE.MeshPhysicalMaterial({ map: billTexture(v, a, b), roughness: .45, clearcoat: .6, clearcoatRoughness: .3,
      side: THREE.DoubleSide, emissive: new THREE.Color('#ffffff'), emissiveMap: null, emissiveIntensity: 0, envMapIntensity: .9 }));
  const bills = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.PlaneGeometry(150, 70, 14, 4), m = new THREE.Mesh(g, kinds[i % 3]);
    m.userData = { p0: g.attributes.position.array.slice(), x: 20 + 350 * hash(i + 1), at: i * 62 + 160 * hash(i + 9),
      v: 250 + 110 * hash(i + 3), z: -260 + 420 * hash(i + 5), w: 1.6 + 1.4 * hash(i + 7), ph: 6.3 * hash(i + 11), flip: hash(i + 13) > .5 ? 1 : -1 };
    root.add(m); bills.push(m);
  }
  return function (ms) {                                // ms from the moment the receipt opened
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

// ---- neon digits (Итоги года) --------------------------------------------------------------------
function neon(ch, h, x0, y0, c0, c1) {           // glyph outline of the brand italic as a glowing tube
  const grp = new THREE.Group(), cA = new THREE.Color(c0), cB = new THREE.Color(c1), parts = [];
  GLYPHS[ch].forEach((pts, ci) => [[3.4, 1, 1, 0], [1.6, .975, .8, -9], [11, 1, .16, 0]].forEach(([r, sc, op, dz], li) => {
    const P = pts.map(([u, v]) => new THREE.Vector3(x0 + u * h * sc + (1 - sc) * .36 * h - W / 2, H / 2 - (y0 - v * h * sc - (1 - sc) * .5 * h), dz));
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, true, 'catmullrom', .5), P.length * 2, r, li === 2 ? 8 : 12, true);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { const k = clamp01((pos.getY(i) - (H / 2 - y0)) / h); const c = cA.clone().lerp(cB, k); col.set([c.r, c.g, c.b], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = li === 2 ? new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })
      : new THREE.MeshStandardMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: .0, roughness: .25, metalness: .1, transparent: op < 1, opacity: op });
    if (li < 2) m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vColor.rgb*1.15;'); };
    const mesh = new THREE.Mesh(g, m); grp.add(mesh); parts.push({ mesh, n: g.index.count, seg: P.length * 2, ci });
  }));
  grp.userData.parts = parts; return grp;
}
function iconTex(kind, bg) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = '#ffffff'; g.strokeStyle = '#ffffff'; g.lineWidth = 16; g.lineJoin = g.lineCap = 'round';
  g.translate(128, 128);
  if (kind === 'heart') { g.beginPath(); g.moveTo(0, 52); g.bezierCurveTo(-80, 0, -60, -70, 0, -30); g.bezierCurveTo(60, -70, 80, 0, 0, 52); g.fill();
    g.fillStyle = bg; g.beginPath(); g.arc(-22, -18, 12, 0, 7); g.fill(); }
  if (kind === 'basket') { g.beginPath(); g.moveTo(-66, -10); g.lineTo(66, -10); g.lineTo(48, 56); g.lineTo(-48, 56); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-40, -14); g.lineTo(-14, -60); g.moveTo(40, -14); g.lineTo(14, -60); g.stroke();
    g.strokeStyle = bg; g.lineWidth = 10; [-26, 0, 26].forEach(x => { g.beginPath(); g.moveTo(x, 8); g.lineTo(x, 38); g.stroke(); }); }
  if (kind === 'tag') { g.rotate(-.5); g.beginPath(); g.roundRect(-62, -40, 110, 80, 14); g.fill(); g.beginPath(); g.moveTo(48, -40); g.lineTo(78, 0); g.lineTo(48, 40); g.fill();
    g.fillStyle = bg; g.beginPath(); g.moveTo(-6, -30); g.lineTo(-26, 6); g.lineTo(-4, 6); g.lineTo(-14, 32); g.lineTo(14, -6); g.lineTo(-6, -6); g.closePath(); g.fill(); }
  if (kind === 'bag') { g.beginPath(); g.roundRect(-52, -24, 104, 88, 10); g.fill(); g.lineWidth = 12; g.beginPath(); g.arc(0, -24, 26, Math.PI, 0); g.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function bubble(kind, color, r) {
  const grp = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), new THREE.MeshPhysicalMaterial({ color, roughness: .22, clearcoat: 1,
    clearcoatRoughness: .1, emissive: new THREE.Color(color), emissiveIntensity: .35, envMapIntensity: 1.1 }));
  ball.scale.z = .55; grp.add(ball);
  const ic = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.25, r * 1.25), new THREE.MeshBasicMaterial({ map: iconTex(kind, color), transparent: true, depthWrite: false }));
  ic.position.z = r * .56; grp.add(ic); return grp;
}

// ---- stories -----------------------------------------------------------------------------
const STORIES = {
  itogi: {
    palette: ['#05010a', '#1c0638', '#6a1a96', '#d04aa8'], bg: { mode: 'flow', bias: -.18, spot: [.5, .35, .5, .12] }, rim: '#ff4ad0',
    build(root) {
      const d = new THREE.Group(); root.add(d); place(d, 195, 426);
      d.position.set(0, 0, 0); d.userData.base.p.set(0, 0, 0);
      const digits = [neon('2', 250, 22, 600, '#ff2a1a', '#ff9a3a'), neon('0', 255, 172, 612, '#1aff5a', '#f0ff3a'),
        neon('2', 230, 14, 822, '#ff1ad8', '#8a3aff'), neon('6', 222, 196, 702, '#ff5a0a', '#ffd43a')];
      digits.forEach(g => d.add(g));
      const icons = [['heart', '#f2413a', 130, 400, 34], ['basket', '#2fb34a', 256, 476, 32], ['tag', '#f0b000', 308, 668, 40], ['bag', '#7a3cff', 128, 742, 34]]
        .map(([k, c, x, y, r], i) => place(bubble(k, c, r), x, y, 30 + i * 6));
      icons.forEach(b => root.add(b));
      return { d, digits, icons };
    },
    animate(o, ms, R) {
      const t = ms / 1000;
      o.digits.forEach((g, i) => {
        const p = outCubic(prog(ms, R + 150 + i * 260, 1100)), id = clamp01((ms - R - 1500) / 900);
        g.visible = ms > R + 150 + i * 260;
        g.userData.parts.forEach(q => q.mesh.geometry.setDrawRange(0, Math.floor(q.n * p / 6) * 6));
        g.position.z = 14 * Math.sin(t * 1.3 + i * 1.7) * id; g.position.y = 6 * Math.sin(t * 1.1 + i) * id;
      });
      o.d.rotation.y = .16 * Math.sin(t * .8) * clamp01((ms - R) / 1500); o.d.rotation.x = .07 * Math.sin(t * .6 + 1);
      o.icons.forEach((b, i) => pose(b, ms, R + 1250 + i * 170, { dur: 900, z: 300, spin: 1.2, tilt: 0, roll: .4, s0: 0, zeta: .4, amp: 7, seed: i }));
    },
  },

  dinara: {
    palette: ['#1d1150', '#4a1a9e', '#a53091', '#ee6a40'], bg: { mode: 'flow' }, rim: '#ff6a9a',
    build(root) {
      const hR = place(glass(heart(200), 8, 6, frosted({ color: '#ffd0f2', att: '#ff4ac0', glow: '#e040b0', gi: .4 })), 342, 588, -60, -.45);
      const hL = place(glass(heart(215), 8, 6, frosted({ color: '#e8d0ff', att: '#b060ff', glow: '#9a40e0', gi: .4 })), 52, 560, -90, .42);
      const hC = place(glass(heart(300), 10, 6, frosted({ color: '#ffe0d0', att: '#ff6a3a', glow: '#ff4a1a', gi: .75 })), 196, 500, 0, -.18);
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
    palette: ['#0d6b66', '#31a69c', '#f74c06', '#fb9450'], bg: { mode: 'diag', bias: .2 }, rim: '#ff8a3c',
    build() { return {}; }, animate() {},
  },

  friday: {
    palette: ['#6f7cf0', '#fe3f86', '#fe6f4f', '#f2a6f0'], bg: { mode: 'flow', bias: .05 }, rim: '#ff6aa0',
    build(root) {
      const pm = c => frosted({ color: c, att: '#ff6a6a', glow: '#ff5a7a', gi: .28, tr: .7 });
      const page = (w, h, r, x, y, z, c) => { const s = rrect(w, h, r); const g = extrude(s, 6, 5); g.translate(0, -h / 2, 0);  // hinge on the top edge
        const m = place(new THREE.Mesh(g, pm(c)), x, y - h / 2 + h / 2 - 0, z); m.position.y = H / 2 - (y - h / 2); m.userData.base.p.copy(m.position); return m; };
      const pages = [page(250, 262, 46, 248, 500, -90, '#ffd8d0'), page(150, 190, 36, 28, 468, -140, '#ffd0e0'),
        page(140, 160, 34, 372, 470, -160, '#ffd8c8'), page(262, 170, 40, 150, 680, -110, '#ffdcd0')];
      pages.forEach(p => root.add(p));
      const hrt = place(glass(heart(290), 10, 6, frosted({ color: '#dcd0ff', att: '#6a3aff', glow: '#5a2aff', gi: .55 })), 262, 588, 40, -.55);
      root.add(hrt); return { pages, hrt };
    },
    animate(o, ms, R) {
      o.pages.forEach((p, i) => pose(p, ms, R + 200 + i * 120, { dur: 1200, z: -200, spin: 0, tilt: -1.5, roll: 0, zeta: .5, amp: 4, seed: i }));
      pose(o.hrt, ms, R + 950, { dur: 1400, spin: -2.4, seed: 3 });
      o.hrt.scale.multiplyScalar(1 + .05 * beat(ms / 1000) * clamp01((ms - R - 2100) / 600));
    },
  },

  purchase: {
    palette: ['#14041f', '#4a1478', '#a43ccc', '#e8a2f2'], bg: { mode: 'flow', bias: -.05 }, rim: '#e070ff',
    build(root) {
      const w = 290, h = 318, n = 11, d = 13, S = new THREE.Shape(), tw = w / n;
      S.moveTo(-w / 2, -h / 2);
      for (let i = 0; i < n; i++) { S.lineTo(-w / 2 + tw * (i + .5), -h / 2 + d); S.lineTo(-w / 2 + tw * (i + 1), -h / 2); }
      S.lineTo(w / 2, h / 2);
      for (let i = n - 1; i >= 0; i--) { S.lineTo(-w / 2 + tw * (i + .5), h / 2 - d); S.lineTo(-w / 2 + tw * i, h / 2); }
      S.closePath();
      S.holes.push(new THREE.Path(starPts(120, 50).map(([x, y]) => new THREE.Vector2(x, y - 6))));
      const rc = place(glass(S, 10, 5, frosted({ color: '#f0dcff', att: '#c070f0', glow: '#a040d0', gi: .3, tr: .66 })), 195, 565, 0, 0);
      root.add(rc); return { rc };
    },
    animate(o, ms, R) {                            // fed up from below like a printed receipt, then turns slowly
      pose(o.rc, ms, R + 250, { dur: 1600, z: -300, dy: -760, spin: .9, tilt: 1.1, roll: .1, zeta: .55, amp: 7 });
    },
  },

  taxi: {
    palette: ['#08082a', '#e2701e', '#2cb2c6', '#f4b0d4'], bg: { mode: 'flow', lift: 1, bias: .1 }, rim: '#ffb040',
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

  gold: {                                          // only the light; the receipt is drawn by the app, money.mp4 when it opens
    palette: ['#0b063d', '#2f42e0', '#0a86f4', '#9a6ae2'], bg: { mode: 'flow', spot: [.5, .74, .22, -.55] }, rim: '#5aa0ff',
    build(root, opt) { return opt.money ? { rain: moneyRain(root) } : {}; },
    animate(o, ms, R, opt) { if (o.rain) o.rain(ms - opt.from); },
  },

  top: {
    palette: ['#f2441c', '#fe7a40', '#fea867', '#ffd4bc'], bg: { mode: 'flow', bias: .05 }, rim: '#ffffff',
    build(root) {
      const m = (c, g) => frosted({ color: c, att: '#ffb080', glow: g, gi: .55, tr: .62, sheen: '#ffffff' });
      const big = place(glass(star(152, 66), 12, 7, m('#fff2ea', '#ffd8c0')), 188, 556, 0, 0);
      const small = [[98, 461, 38, -.25], [309, 465, 44, .3], [40, 661, 56, .22], [334, 636, 32, -.1]]
        .map(([x, y, R, rz], i) => place(glass(star(R, R * .44), 7, 4, m('#ffe2d2', '#ffb090')), x, y, -60 - i * 20, rz));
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
    palette: ['#040208', '#3a1050', '#de3a10', '#ffa040'], bg: { mode: 'flow', lift: 1, bias: -.08 }, rim: '#ff7a30',
    build(root) {
      const orange = () => frosted({ color: '#ffe0c8', att: '#ff8a3a', glow: '#ff6a1a', gi: .5, tr: .66 });
      const f = (w, h, tip, x, y, z, mat, rz = 0) => { const m = place(glass(flame(w, h, tip), 9, 5, mat), x, y, z, rz);
        m.userData.p0 = m.geometry.attributes.position.array.slice(); m.userData.h = h; return m; };
      const back = f(135, 165, 8, 272, 540, -170, orange(), -.1);
      const left = f(150, 230, -10, 34, 672, -80, orange(), .15);
      const right = f(140, 190, 10, 332, 692, -60, orange(), -.12);
      const main = f(250, 345, 30, 196, 700, 0, frosted({ color: '#f2d4ff', att: '#c040ff', glow: '#c834f0', gi: .7, tr: .62 }));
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
    palette: ['#0c0301', '#4b447b', '#e4631a', '#f2a6cc'], bg: { mode: 'beams' }, rim: '#ff8a3c',
    build(root) {
      const clock = place(new THREE.Group(), 200, 505, 0, 0); clock.rotation.y = -.34; clock.rotation.x = .1;
      clock.userData.base.r.copy(clock.rotation); root.add(clock);
      clock.add(new THREE.Mesh(extrude(rrect(250, 250, 16), 10, 5), frosted({ color: '#ffd8b4', att: '#ff8030', glow: '#ff7020', gi: .45, tr: .66 })));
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
    palette: ['#0a0a22', '#8c2410', '#f05a14', '#ffb85e'], bg: { mode: 'beams', spot: [.5, .45, .3, -.5], bias: .12 }, rim: '#ffa040',
    build(root) {
      const S = new THREE.Shape(); S.absarc(0, 0, 150, 0, Math.PI * 2, false);
      const m = new THREE.Path(); m.moveTo(-104, -12); m.lineTo(104, -12); m.absarc(0, -12, 104, 0, -Math.PI, true); S.holes.push(m);
      const face = place(glass(S, 12, 6, frosted({ color: '#a4a4b4', att: '#2a2a36', glow: '#14141c', gi: .2, tr: .62, rough: .45, sheen: '#d8d8ff' })), 195, 560, 0, 0);
      root.add(face);
      const yellow = (c, g) => new THREE.MeshPhysicalMaterial({ color: c, emissive: new THREE.Color(g), emissiveIntensity: .4, roughness: .35,
        transmission: .3, thickness: 6, clearcoat: 1, clearcoatRoughness: .15, envMapIntensity: 1.1 });
      const eye = (x, y, rz) => {
        const e = place(new THREE.Group(), x, y, 34, rz); root.add(e);
        const back = new THREE.Mesh(extrude(rrect(132, 64, 6), 4, 2), yellow('#e2a400', '#a06a00')); back.position.set(5, 9, -7); e.add(back);
        e.add(new THREE.Mesh(extrude(rrect(136, 68, 6), 5, 2.5), yellow('#ffd44a', '#d89400')));
        const coin = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 4, 40), yellow('#ffb400', '#ff9a00')); coin.rotation.x = Math.PI / 2; coin.position.z = 5; e.add(coin);
        [-44, 44].forEach(dx => { const d = new THREE.Mesh(extrude(rrect(22, 7, 3), 3, 1), yellow('#ffb400', '#ff9a00')); d.position.set(dx, 0, 5); e.add(d); });
        return e;
      };
      return { face, eyes: [eye(117, 486, .07), eye(271, 484, -.06)] };
    },
    animate(o, ms, R) {                            // the smile spins in, money drops into the eyes: ka-ching
      const t = ms / 1000;
      pose(o.face, ms, R + 250, { dur: 1400, spin: -2.4, amp: 6 });
      const laugh = prog(ms, R + 1750, 1300);
      o.face.position.y += 9 * Math.abs(Math.sin(laugh * Math.PI * 3)) * (1 - laugh);
      o.eyes.forEach((e, i) => {
        pose(e, ms, R + 1000 + i * 160, { dur: 1100, z: 120, dy: 820, spin: 3.2, tilt: .8, roll: (i ? -1 : 1) * .9, zeta: .5, amp: 0, seed: i });
        e.position.y = e.position.y + (o.face.position.y - o.face.userData.base.p.y);
        e.rotation.x += .1 * Math.sin(t * 3.1 + i) * clamp01((ms - R - 2200) / 600);
        const k = Math.max(beat((ms - R - 1750) / 1000 * .25) * (ms > R + 1750 ? 1 : 0), beat(Math.max(0, ms - R - 4300) / 1000 * .25) * (ms > R + 4300 ? 1 : 0));
        e.scale.multiplyScalar(1 + .14 * k);
      });
    },
  },

  valeriya: {
    palette: ['#12012a', '#4510b0', '#9a62f4', '#dcc8ff'], bg: { mode: 'flow', lift: -1 }, rim: '#b080ff',
    build(root) {
      const km = frosted({ color: '#ece2ff', att: '#a080ff', glow: '#7a50ff', gi: .22, tr: .7 });
      const kg = extrude(rrect(33, 46, 9), 10, 4), keys = [];
      [[9, 13, 506], [9, 13, 566], [7, 58, 626]].forEach(([n, x0, y], row) => {
        for (let i = 0; i < n; i++) keys.push(place(new THREE.Mesh(kg, km), x0 + 16.5 + i * 41.4, y, -40, 0));
      });
      keys.push(place(new THREE.Mesh(extrude(rrect(194, 30, 9), 10, 4), km), 195, 677, -40, 0));
      keys.forEach(k => root.add(k));
      const hrt = place(glass(heart(240), 10, 6, frosted({ color: '#d8dcff', att: '#5a5aff', glow: '#5a3aff', gi: .55 })), 178, 470, 40, -.2);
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
    palette: ['#050000', '#3a1000', '#a8360a', '#f09030'], bg: { mode: 'beams' }, rim: '#ff8a3c',
    build(root) {
      const top = [195, 362], rt = [352, 493], ri = [298, 565], br = [326, 692], bi = [212, 624], bl = [124, 649],
        li = [119, 552], lt = [23, 470];
      const tl = isect(top, [150, 443], lt, [102, 459]), tr = isect(top, [250, 452], [292, 472], rt);
      const C = [205, 532];                                         // star centre in the mockup
      const st = new THREE.Group(); root.add(st); st.position.set(C[0] - W / 2, H / 2 - C[1], 0);
      st.add(new THREE.Mesh(extrude(shapeOf([top, tr, rt, ri, br, bi, bl, li, lt, tl], C), 8, 6), frosted({ color: '#f6dcc8', att: '#e7b08a', glow: '#7a5a48' })));
      // sunglasses, sitting on the star
      const glasses = new THREE.Group(); st.add(glasses);
      const G0 = [200, 452]; glasses.position.set(G0[0] - C[0], -(G0[1] - C[1]), 30);
      const lens = cx => { const s = new THREE.Shape(); s.moveTo(cx + 47 - G0[0], 0);
        s.absellipse(cx - G0[0], -3, 47, 59, 0, -Math.PI, true); s.lineTo(cx + 47 - G0[0], 0); return s; };
      const gl = darkGlass(), frame = new THREE.MeshPhysicalMaterial({ color: '#4a4a4a', roughness: 0.3, transmission: 0.3, thickness: 6,
        clearcoat: 0.8, clearcoatRoughness: 0.15, envMapIntensity: 1.2, attenuationColor: new THREE.Color('#3a3a3a'), attenuationDistance: 12 });
      [151, 249].forEach(cx => glasses.add(new THREE.Mesh(extrude(lens(cx), 6, 3.5), gl)));
      const barM = new THREE.Mesh(extrude(rrect(195, 9, 4, new THREE.Shape(), 198.5 - G0[0], -4.5), 6, 2.5), frame); barM.position.z = 4; glasses.add(barM);
      [[[106, 456], [141, 409], [155, 427]], [[293, 456], [256, 409], [243, 427]]].forEach(pts => {
        const path = new THREE.CatmullRomCurve3(pts.map((p, i) => new THREE.Vector3(p[0] - G0[0], -(p[1] - G0[1]), 4 - i * 14)), false, 'catmullrom', .1);
        glasses.add(new THREE.Mesh(new THREE.TubeGeometry(path, 40, 4.8, 16), frame));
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
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const fov = 30, dist = H / 2 / Math.tan(fov * Math.PI / 360);
  const cam = new THREE.PerspectiveCamera(fov, W / H, 10, 6000); cam.position.set(0, 0, dist);
  const key = new THREE.DirectionalLight('#fff0e0', 2.2); key.position.set(-300, 500, 600); scene.add(key);
  const rim = new THREE.DirectionalLight(S.rim || '#ff8a3c', 1.2); rim.position.set(400, -200, -300); scene.add(rim);
  // background plane far behind, filling the view (seen through the glass)
  const bgMat = background(S), bz = -1500, k = (dist - bz) / dist;
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(W * k * 1.15, H * k * 1.15), bgMat); bg.position.z = bz; scene.add(bg);
  const root = new THREE.Group(); scene.add(root);
  const o = S.build(root, opt);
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
    const on = clamp01((ms - (R - 300)) / 800);
    bgMat.uniforms.uLight.value = 0.22 + 0.78 * outCubic(on);
    bgMat.uniforms.uSoft.value = 1 - outCubic(on);
    pp.uniforms.uGrain.value = 0.07 - 0.035 * on;
    S.animate(o, ms, R, opt);
    // camera: slow drift (periodic, so a looping story loops cleanly)
    cam.position.z = dist * (1 - 0.02 * (1 - Math.cos(2 * Math.PI * ms / PERIOD)) * clamp01(ms / R));
    cam.position.x = 6 * Math.sin(2 * Math.PI * ms / PERIOD);
    renderer.setRenderTarget(rt); renderer.render(scene, cam);
    renderer.setRenderTarget(null); pp.uniforms.tex.value = rt.texture; renderer.render(pscene, ocam);
  }
  return { seek, resize, dispose() { renderer.dispose(); } };
}
