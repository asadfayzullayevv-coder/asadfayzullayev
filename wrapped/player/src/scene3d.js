/*  Real-time 3D for the story art: a flowing light background (shader) and glass objects that
 *  turn in depth, so highlights and refraction move across them like on a real object.
 *  Rendered into the video by tools/render.js; deterministic: seek(ms) always gives the same frame.
 *
 *    const s = Scene3D.create(canvas, 'yaraslav', { reveal: 2500 }); s.seek(ms);
 *  Build: npm run build:3d  →  player/scene3d.js
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const W = 390, H = 852;
const spring = z => { const w = 6.9 / z, wd = w * Math.sqrt(Math.max(1 - z * z, 1e-4));
  return t => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t))); };
const outCubic = t => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3);
const clamp01 = t => Math.min(Math.max(t, 0), 1);
const prog = (ms, at, dur) => clamp01((ms - at) / dur);
const isect = (a, b, c, d) => {        // lines a-b and c-d
  const den = (a[0] - b[0]) * (c[1] - d[1]) - (a[1] - b[1]) * (c[0] - d[0]);
  const p = a[0] * b[1] - a[1] * b[0], q = c[0] * d[1] - c[1] * d[0];
  return [(p * (c[0] - d[0]) - (a[0] - b[0]) * q) / den, (p * (c[1] - d[1]) - (a[1] - b[1]) * q) / den];
};

// ---- background: flowing stage light ------------------------------------------------------
const NOISE = `
  vec2 hash(vec2 p){ p = vec2(dot(p,vec2(127.1,311.7)), dot(p,vec2(269.5,183.3))); return -1.0 + 2.0*fract(sin(p)*43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
    return mix(mix(dot(hash(i), f), dot(hash(i+vec2(1,0)), f-vec2(1,0)), u.x),
               mix(dot(hash(i+vec2(0,1)), f-vec2(0,1)), dot(hash(i+vec2(1,1)), f-vec2(1,1)), u.x), u.y); }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a*noise(p); p = p*2.03 + 17.1; a *= 0.5; } return v; }
  float fbm3(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 3; i++){ v += a*noise(p); p = p*2.03 + 17.1; a *= 0.45; } return v; }`;
function background(pal) {
  return new THREE.ShaderMaterial({
    depthWrite: false,
    uniforms: { uT: { value: 0 }, uLight: { value: 1 }, uSoft: { value: 0 },
      c0: { value: new THREE.Color(pal[0]) }, c1: { value: new THREE.Color(pal[1]) },
      c2: { value: new THREE.Color(pal[2]) }, c3: { value: new THREE.Color(pal[3]) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uT, uLight, uSoft; uniform vec3 c0, c1, c2, c3; ${NOISE}
      void main(){
        vec2 p = vec2(vUv.x*1.5, vUv.y*0.8);
        float w = fbm(p*1.2 + vec2(uT*0.07, -uT*0.05));                              // slow large flow
        float sway = sin(uT*0.42 + p.y*2.6)*0.22 + sin(uT*0.23 - p.y*1.4)*0.18;     // the beams sway
        float b = fbm3(vec2(p.x*2.3 + 1.5*w + sway, p.y*0.35 - uT*0.06));           // broad soft vertical beams
        b = mix(b, w*0.8, uSoft);
        float s = clamp(b*1.9 + 0.5, 0.0, 1.0);
        float lift = smoothstep(0.98, 0.3, vUv.y);                                    // dark top, lit bottom
        s *= mix(0.55, 1.4, lift);
        vec3 col = mix(c0, c1, smoothstep(0.18, 0.42, s));
        col = mix(col, c2, smoothstep(0.38, 0.66, s));
        col = mix(col, c3, smoothstep(0.62, 0.95, s));
        gl_FragColor = vec4(col*uLight, 1.0);
      }`,
  });
}

// ---- film grain + vignette over the whole frame ---------------------------------------------
function post() {
  return new THREE.ShaderMaterial({
    uniforms: { tex: { value: null }, uT: { value: 0 }, uGrain: { value: .06 }, res: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D tex; uniform float uT, uGrain; uniform vec2 res;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)))*43758.5453); }
      void main(){
        vec4 c = texture2D(tex, vUv);
        vec2 px = floor(vUv*res/1.5);
        float g = h(px + floor(uT*24.0)*vec2(17.0, 31.0)) - 0.5;
        float v = smoothstep(1.25, 0.35, length((vUv - 0.5)*vec2(0.9, 1.0)));
        gl_FragColor = vec4(c.rgb*mix(0.72, 1.0, v) + g*uGrain, 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
}

// ---- materials ---------------------------------------------------------------------------
const frosted = (color, att, glow) => new THREE.MeshPhysicalMaterial({        // milky frosted glass
  color, transmission: 0.72, roughness: 0.6, thickness: 22, ior: 1.3, attenuationColor: new THREE.Color(att),
  attenuationDistance: 160, clearcoat: 0.5, clearcoatRoughness: 0.25, specularIntensity: 1, envMapIntensity: 1.0,
  sheen: 0.5, sheenColor: new THREE.Color('#fff0e4'), sheenRoughness: 0.45, emissive: new THREE.Color(glow), emissiveIntensity: 0.35,
});
const darkGlass = () => new THREE.MeshPhysicalMaterial({
  color: '#a4a4a4', transmission: 0.74, roughness: 0.32, thickness: 6, ior: 1.45, clearcoat: 1, clearcoatRoughness: 0.08,
  envMapIntensity: 1.2, attenuationColor: new THREE.Color('#262626'), attenuationDistance: 9,
});
const extrude = (shape, depth, bevel) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * .8,
    bevelSegments: 6, curveSegments: 48 });
  g.translate(0, 0, -depth / 2); g.computeVertexNormals(); return g;
};
const shapeOf = (pts, c) => new THREE.Shape(pts.map(p => new THREE.Vector2(p[0] - c[0], -(p[1] - c[1]))));

// ---- stories -----------------------------------------------------------------------------
const STORIES = {
  yaraslav: {
    palette: ['#0c0100', '#6a2604', '#d4691a', '#f8c66e'],
    build(root) {
      const top = [195, 362], rt = [352, 493], ri = [298, 565], br = [326, 692], bi = [212, 624], bl = [124, 649],
        li = [119, 552], lt = [23, 470];
      const tl = isect(top, [150, 443], lt, [102, 459]), tr = isect(top, [250, 452], [292, 472], rt);
      const C = [205, 532];                                         // star centre in the mockup
      const star = new THREE.Group(); root.add(star); star.position.set(C[0] - W / 2, H / 2 - C[1], 0);
      const body = new THREE.Mesh(extrude(shapeOf([top, tr, rt, ri, br, bi, bl, li, lt, tl], C), 8, 6), frosted('#f6dcc8', '#e7b08a', '#7a5a48'));
      star.add(body);
      // sunglasses, sitting on the star
      const glasses = new THREE.Group(); star.add(glasses);
      const G0 = [200, 452]; glasses.position.set(G0[0] - C[0], -(G0[1] - C[1]), 30);
      const lens = cx => { const s = new THREE.Shape(); s.moveTo(cx + 47 - G0[0], 0);
        s.absellipse(cx - G0[0], -3, 47, 59, 0, -Math.PI, true); s.lineTo(cx + 47 - G0[0], 0); return s; };
      const glass = darkGlass(), frame = new THREE.MeshPhysicalMaterial({ color: '#9a9a9a', roughness: 0.3, transmission: 0.4, thickness: 6,
        clearcoat: 0.8, clearcoatRoughness: 0.15, envMapIntensity: 1.2, attenuationColor: new THREE.Color('#3a3a3a'), attenuationDistance: 12 });
      [151, 249].forEach(cx => glasses.add(new THREE.Mesh(extrude(lens(cx), 6, 3.5), glass)));
      const bar = new THREE.Shape(); { const x0 = 101 - G0[0], x1 = 296 - G0[0], r = 4, y0 = 0, y1 = -9;
        bar.moveTo(x0 + r, y0); bar.lineTo(x1 - r, y0); bar.quadraticCurveTo(x1, y0, x1, y0 - r); bar.lineTo(x1, y1 + r);
        bar.quadraticCurveTo(x1, y1, x1 - r, y1); bar.lineTo(x0 + r, y1); bar.quadraticCurveTo(x0, y1, x0, y1 + r);
        bar.lineTo(x0, y0 - r); bar.quadraticCurveTo(x0, y0, x0 + r, y0); }
      const barM = new THREE.Mesh(extrude(bar, 6, 2.5), frame); barM.position.z = 4; glasses.add(barM);
      [[[106, 456], [141, 409], [155, 427]], [[293, 456], [256, 409], [243, 427]]].forEach(pts => {
        const path = new THREE.CatmullRomCurve3(pts.map((p, i) => new THREE.Vector3(p[0] - G0[0], -(p[1] - G0[1]), 4 - i * 14)), false, 'catmullrom', .1);
        glasses.add(new THREE.Mesh(new THREE.TubeGeometry(path, 40, 4.8, 16), frame));
      });
      return { star, glasses };
    },
    animate(o, ms, R) {
      // star: spins in from depth on a spring, then floats and turns slowly in 3D
      const a = spring(0.45)(prog(ms, R + 250, 1500)), seen = ms > R + 250;
      o.star.visible = seen;
      const t = (ms - R) / 1000;
      const idle = clamp01((ms - R - 1500) / 900);
      o.star.position.z = -1400 * (1 - a);
      o.star.rotation.y = -2.4 * Math.PI * (1 - a) + idle * (0.32 * Math.sin(t * 1.35) + 0.08 * Math.sin(t * 3.1));
      o.star.rotation.x = 0.5 * (1 - a) + idle * 0.16 * Math.sin(t * 0.95 + 1);
      o.star.rotation.z = -0.35 * (1 - a) + idle * 0.05 * Math.sin(t * 0.7);
      o.star.position.y = o.base.y + idle * 9 * Math.sin(t * 1.9);
      // impact when the glasses land
      const imp = prog(ms, R + 1520, 600); const sq = Math.sin(imp * Math.PI) * Math.exp(-imp * 3) * 0.07;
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
  const rim = new THREE.DirectionalLight('#ff8a3c', 1.2); rim.position.set(400, -200, -300); scene.add(rim);
  // background plane far behind, filling the view (seen through the glass)
  const bgMat = background(S.palette), bz = -1500, k = (dist - bz) / dist;
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(W * k * 1.15, H * k * 1.15), bgMat); bg.position.z = bz; scene.add(bg);
  const root = new THREE.Group(); scene.add(root);
  const o = S.build(root); o.base = o.star.position.clone(); o.gbase = o.glasses.position.clone();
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
    bgMat.uniforms.uT.value = t;
    const on = clamp01((ms - (R - 300)) / 800);
    bgMat.uniforms.uLight.value = 0.22 + 0.78 * outCubic(on);
    bgMat.uniforms.uSoft.value = 1 - outCubic(on);
    pp.uniforms.uGrain.value = 0.1 - 0.05 * on;
    pp.uniforms.uT.value = t;
    S.animate(o, ms, R);
    // camera: slow push in, slight drift
    cam.position.z = dist * (1 - 0.04 * clamp01(ms / 9500)); cam.position.x = 6 * Math.sin(t * 0.4);
    renderer.setRenderTarget(rt); renderer.render(scene, cam);
    renderer.setRenderTarget(null); pp.uniforms.tex.value = rt.texture; renderer.render(pscene, ocam);
  }
  return { seek, resize, dispose() { renderer.dispose(); } };
}
