// Финал (award): the glyph outlines the 3D trophy needs, as three.js typeface JSON (stories/award/glyphs.json → art.js).
//   SUPER STAR — Inter Display Black Italic (OFL); the engraving ANOR AWARDS 2026 — Anor Display Upright (fonts/).
//   node tools/awardfont.mjs
import fs from 'fs';
import path from 'path';
import { TTFLoader } from 'three/examples/jsm/loaders/TTFLoader.js';

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const pick = (file, chars, reversed = false) => {        // reversed: CFF outlines wind the other way (Inter)
  const L = new TTFLoader(); L.reversed = reversed;
  const b = fs.readFileSync(file), j = L.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const glyphs = {}; for (const c of new Set(chars)) { if (!j.glyphs[c]) throw new Error(file + ': no ' + c); glyphs[c] = j.glyphs[c]; }
  const r = n => Math.round(n);                     // integer outline points: a much smaller file
  for (const g of Object.values(glyphs)) g.o = g.o.split(' ').map(v => (isNaN(parseFloat(v)) ? v : r(parseFloat(v)))).join(' ');
  return { glyphs, familyName: j.familyName, resolution: j.resolution, boundingBox: j.boundingBox, underlineThickness: j.underlineThickness, ascender: j.ascender, descender: j.descender };
};
const out = {
  star: pick('/usr/share/fonts/opentype/inter/InterDisplay-BlackItalic.otf', 'SUPERTA', true),
  engrave: pick(path.join(ROOT, 'fonts', 'AnorDisplay-Upright.otf'), 'ANORWDS 2026'),
};
fs.mkdirSync(path.join(ROOT, 'stories', 'award'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'stories', 'award', 'glyphs.json'), JSON.stringify(out));
console.log('glyphs.json', fs.statSync(path.join(ROOT, 'stories', 'award', 'glyphs.json')).size, 'bytes');
