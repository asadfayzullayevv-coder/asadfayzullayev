// node render.js  -> billboard_6x3.png, citylight_2x3.png, street_mockup.jpg
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const { execFileSync } = require('child_process');
const path = require('path');
const here = f => path.join(__dirname, f);

(async () => {
  const browser = await chromium.launch();
  const jobs = [
    ['billboard', 1500, 750, 2, 'billboard_6x3.png'],
    ['citylight', 1200, 1800, 1, 'citylight_2x3.png'],
  ];
  for (const [fmt, w, h, dsf, out] of jobs) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dsf });
    await page.goto('file://' + here('kv.html') + '?fmt=' + fmt);
    await page.evaluate(() => Promise.all([document.fonts.ready, window.logoReady, window.imgReady]));
    await page.waitForTimeout(200);
    await page.screenshot({ path: here(out) });
    await page.close();
  }
  await browser.close();

  // put the billboard onto the blank board in the street photo
  // face corners measured on frames/street_billboard.jpg (1536x864): TL, TR, BR, BL
  const [W, H] = [3000, 1500];
  const pts = [[0, 0, 468, 89], [W, 0, 1057, 138], [W, H, 1058, 370], [0, H, 467, 348]];
  const persp = pts.map(p => `${p[0]},${p[1]} ${p[2]},${p[3]}`).join('  ');
  execFileSync('convert', [
    here('../frames/street_billboard.jpg'),
    '(', here('billboard_6x3.png'), '-alpha', 'set', '-virtual-pixel', 'transparent',
         '-modulate', '96,92', '-fill', '#ffd9a8', '-colorize', '6%',
         '+distort', 'Perspective', persp, ')',
    '-layers', 'flatten', '-filter', 'Lanczos', '-resize', '200%', '-unsharp', '0x0.7+0.5+0.02',
    '-quality', '92', here('street_mockup.jpg'),
  ]);
  console.log('done');
})();
