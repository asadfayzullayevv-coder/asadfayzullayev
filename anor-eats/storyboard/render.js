// node render.js -> storyboard.jpg + storyboard.pdf
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const { execFileSync } = require('child_process');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 2400, height: 1000 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.join(__dirname, 'storyboard.html'));
  await p.evaluate(() => window.ready);
  await p.waitForTimeout(300);
  const png = path.join(__dirname, 'storyboard.png');
  await p.screenshot({ path: png, fullPage: true });
  const h = await p.evaluate(() => document.body.scrollHeight);
  await p.pdf({ path: path.join(__dirname, 'storyboard.pdf'), width: '2400px', height: (h + 2) + 'px', printBackground: true, pageRanges: '1' });
  await b.close();
  execFileSync('convert', [png, '-quality', '88', path.join(__dirname, 'storyboard.jpg')]);
  require('fs').unlinkSync(png);
})();
