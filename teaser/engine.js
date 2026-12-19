// Gradient-style compositor.
// Scene pass: dark base + soft gooey gradient blobs (bg), glyphs filled with a moving mesh gradient
// (soft edges, faint halo), crisp 2D overlay on top. Post pass: zoom / directional blur, defocus, grain.
'use strict';
const W = 1080, H = 1920;

function mkCanvas(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  return { cv, ctx: cv.getContext('2d'), w, h };
}

const VS = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = vec2(aPos.x*0.5+0.5, 0.5-aPos.y*0.5); gl_Position = vec4(aPos,0.,1.); }`;

const COMMON = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform vec2 uRes; uniform float uT;
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),u.x), mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),u.x), u.y); }
`;

const FS_SCENE = COMMON + `
uniform sampler2D uMask, uBlurS, uBlurL, uOvl, uUnder;
uniform vec4 uCam;                 // focus x,y (px), zoom, rot
uniform vec3 uBase;
uniform float uBlobAmt, uBlobSoft;
uniform vec3 uBlobP[6];            // x, y (world px), radius
uniform vec3 uBlobC[6];
uniform vec3 uFillC[4];
uniform vec2 uFillP[4];            // world px
uniform float uSoftEdge, uHalo, uRim, uShadow, uMaskOn, uOvlOn, uUnderOn;

vec2 toWorld(vec2 px){
  vec2 d = (px - uRes*.5)/uCam.z;
  float s = sin(-uCam.w), c = cos(-uCam.w);
  return uCam.xy + mat2(c, s, -s, c)*d;
}
vec2 warp(vec2 w, float k){
  vec2 q = w*.0012;
  return w + k*vec2(vnoise(q + vec2(uT*.15, 0.)) - .5, vnoise(q + vec2(7.3, -uT*.13)) - .5);
}
// mesh gradient: inverse-distance blend of 4 moving colour points
vec3 meshFill(vec2 w){
  w = warp(w, 420.);
  vec3 acc = vec3(0.); float ws = 0.;
  for (int i=0;i<4;i++){
    float d = length(w - uFillP[i]) + 60.;
    float k = 1./pow(d, 2.4);
    acc += uFillC[i]*k; ws += k;
  }
  return acc/ws;
}
void main(){
  vec2 uv = vUv, px = uv*uRes, w = toWorld(px);
  vec3 col = uBase;
  // gooey gradient blobs (metaball field), coloured by weighted blend
  if (uBlobAmt > .001){
    vec2 ww = warp(w, 260.);
    float f = 0.; vec3 cc = vec3(0.); float cw = 0.;
    for (int i=0;i<6;i++){
      if (uBlobP[i].z < 1.) continue;
      vec2 d = ww - uBlobP[i].xy;
      float r2 = uBlobP[i].z*uBlobP[i].z;
      float k = r2/(dot(d,d) + r2*.04);
      f += k; cc += uBlobC[i]*k*k; cw += k*k;
    }
    vec3 bc = cc/max(cw, 1e-4);
    float a = smoothstep(1. - uBlobSoft, 1. + uBlobSoft*1.6, f);
    // lighter core, darker falloff: reads as a soft volume, not a flat disc
    bc *= .75 + .35*smoothstep(1., 3., f);
    col = mix(col, bc, a*uBlobAmt);
  }
  if (uUnderOn > .5){
    vec4 un = texture(uUnder, uv);
    col = col*(1. - un.a) + un.rgb;
  }
  if (uMaskOn > .5){
    float m = texture(uMask, uv).r;
    float bs = texture(uBlurS, uv).r;
    float bl = texture(uBlurL, uv).r;
    float a = mix(m, smoothstep(.18, .82, bs), uSoftEdge);
    vec3 fill = meshFill(w);
    // gentle lift towards the edges (like light inside frosted glass), no specular
    fill = mix(fill, fill*1.25 + .06, uRim*(1. - smoothstep(.35, .95, bs)));
    col *= 1. - uShadow*smoothstep(0., .6, bl)*(1. - a);
    col += fill*pow(bl, 1.5)*uHalo*(1. - a);
    col = mix(col, fill, a);
  }
  if (uOvlOn > .5){
    vec4 ov = texture(uOvl, uv);
    col = col*(1. - ov.a) + ov.rgb;
  }
  o = vec4(col, 1.);
}`;

const FS_POST = COMMON + `
uniform sampler2D uScene;
uniform float uZB; uniform vec2 uZC; uniform vec2 uDB; uniform float uDefocus;
uniform float uExpo, uGrain, uVig; uniform vec3 uFlashC; uniform float uFlash;
vec3 scene(vec2 uv){ return texture(uScene, vec2(uv.x, 1.-uv.y)).rgb; }
void main(){
  vec2 uv = vUv;
  float j = hash12(gl_FragCoord.xy + fract(uT*7.)*100.);
  vec3 col;
  if (uZB > .0005 || length(uDB) > .0005 || uDefocus > .0005){
    vec3 acc = vec3(0.);
    const int N = 24;
    for (int i=0;i<N;i++){
      float k = (float(i)+j)/float(N) - .5;
      vec2 u = uZC + (uv-uZC)*(1. - uZB*k) + uDB*k;
      // defocus: golden-angle disc
      float a = float(i)*2.39996 + j*6.283, r = sqrt((float(i)+.5)/float(N));
      u += vec2(cos(a), sin(a)*uRes.x/uRes.y)*r*uDefocus;
      acc += scene(u);
    }
    col = acc/float(N);
  } else col = scene(uv);
  col *= uExpo;
  col = mix(col, uFlashC, clamp(uFlash, 0., 1.));
  vec2 vq = (vUv-.5)*vec2(1.,.62);
  col *= 1. - uVig*smoothstep(.2, .8, length(vq)*1.35);
  col += (j - .5)*uGrain;
  o = vec4(clamp(col, 0., 1.), 1.);
}`;

class Engine {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
    this.mask = mkCanvas(W, H); this.blurS = mkCanvas(W / 2, H / 2); this.blurL = mkCanvas(W / 4, H / 4); this.ovl = mkCanvas(W, H); this.under = mkCanvas(W, H);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.pScene = this.prog(FS_SCENE); this.pPost = this.prog(FS_POST);
    this.tex = {}; for (const k of ['mask', 'blurS', 'blurL', 'ovl', 'under']) this.tex[k] = this.mkTex();
    this.sceneTex = this.mkTex();
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sceneTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  prog(fs) {
    const gl = this.gl;
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const loc = gl.getAttribLocation(p, 'aPos');
    p.vao = gl.createVertexArray(); gl.bindVertexArray(p.vao);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    p.loc = {};
    return p;
  }
  mkTex() {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return t;
  }
  begin() {
    this.u = {
      cam: [W / 2, H / 2, 1, 0], base: [.03, .012, .03],
      blobAmt: 0, blobSoft: .6, blobP: new Float32Array(18), blobC: new Float32Array(18),
      fillC: new Float32Array(12), fillP: new Float32Array(8), softEdge: .35, halo: .5, rim: .4, shadow: 0,
      zb: 0, zc: [.5, .5], db: [0, 0], defocus: 0, expo: 1, grain: .045, vig: .45, flash: 0, flashC: [1, 1, 1],
    };
    this.used = { mask: false, ovl: false, under: false };
    const m = this.mask.ctx; m.setTransform(1, 0, 0, 1, 0, 0); m.globalAlpha = 1; m.fillStyle = '#000'; m.fillRect(0, 0, W, H);
    for (const c of [this.ovl.ctx, this.under.ctx]) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.filter = 'none'; c.clearRect(0, 0, W, H); }
  }
  upload(k, cv, premul) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex[k]);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!premul);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  }
  set(p, n, v) {
    const gl = this.gl;
    if (!(n in p.loc)) p.loc[n] = gl.getUniformLocation(p, n);
    const l = p.loc[n];
    if (typeof v === 'number') gl.uniform1f(l, v);
    else if (v.length === 2) gl.uniform2fv(l, v);
    else if (v.length === 3) gl.uniform3fv(l, v);
    else if (v.length === 4) gl.uniform4fv(l, v);
  }
  draw(t) {
    const gl = this.gl, u = this.u;
    if (this.used.mask) {
      const bs = this.blurS.ctx, bl = this.blurL.ctx;
      bs.filter = 'none'; bs.fillStyle = '#000'; bs.fillRect(0, 0, W / 2, H / 2);
      bs.filter = 'blur(7px)'; bs.drawImage(this.mask.cv, 0, 0, W / 2, H / 2); bs.filter = 'none';
      bl.filter = 'none'; bl.fillStyle = '#000'; bl.fillRect(0, 0, W / 4, H / 4);
      bl.filter = 'blur(18px)'; bl.drawImage(this.mask.cv, 0, 0, W / 4, H / 4); bl.filter = 'none';
      this.upload('mask', this.mask.cv); this.upload('blurS', this.blurS.cv); this.upload('blurL', this.blurL.cv);
    }
    if (this.used.ovl) this.upload('ovl', this.ovl.cv, true);
    if (this.used.under) this.upload('under', this.under.cv, true);
    let p = this.pScene;
    gl.useProgram(p); gl.bindVertexArray(p.vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, W, H);
    ['mask', 'blurS', 'blurL', 'ovl', 'under'].forEach((k, i) => {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[k]);
      if (!(k in p.loc)) p.loc[k] = gl.getUniformLocation(p, 'u' + k[0].toUpperCase() + k.slice(1));
      gl.uniform1i(p.loc[k], i);
    });
    const S = (n, v) => this.set(p, n, v);
    S('uRes', [W, H]); S('uT', t); S('uCam', u.cam); S('uBase', u.base);
    S('uBlobAmt', u.blobAmt); S('uBlobSoft', u.blobSoft);
    gl.uniform3fv(gl.getUniformLocation(p, 'uBlobP'), u.blobP); gl.uniform3fv(gl.getUniformLocation(p, 'uBlobC'), u.blobC);
    gl.uniform3fv(gl.getUniformLocation(p, 'uFillC'), u.fillC); gl.uniform2fv(gl.getUniformLocation(p, 'uFillP'), u.fillP);
    S('uSoftEdge', u.softEdge); S('uHalo', u.halo); S('uRim', u.rim); S('uShadow', u.shadow);
    S('uMaskOn', this.used.mask ? 1 : 0); S('uOvlOn', this.used.ovl ? 1 : 0); S('uUnderOn', this.used.under ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    p = this.pPost;
    gl.useProgram(p); gl.bindVertexArray(p.vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.uniform1i(gl.getUniformLocation(p, 'uScene'), 0);
    const P = (n, v) => this.set(p, n, v);
    P('uRes', [W, H]); P('uT', t); P('uZB', u.zb); P('uZC', u.zc); P('uDB', u.db); P('uDefocus', u.defocus);
    P('uExpo', u.expo); P('uGrain', u.grain); P('uVig', u.vig); P('uFlash', u.flash); P('uFlashC', u.flashC);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.finish();
  }
}
window.Engine = Engine; window.W = W; window.H = H;
