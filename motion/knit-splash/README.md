# Anorbank — knitted New Year splash

A 3.6-second, 60 fps vertical splash (9 : 19.5, 1080 × 2340) in which the
Anorbank mark knits itself into a Christmas sweater. Every element is drawn
procedurally in a WebGL fragment shader, stitch by stitch; nothing fades in.
The wool is modelled as plied yarn: twisted plies, surface fibres, a fuzzy
fibre halo around every loop, soft wool sheen and light scattered at the
edges. Stitches vary slightly in size and angle, as hand knitting does.
The choreography is written on a 4 s clock and played back at 4/3.6 speed.

| Time (s) | What happens |
|---|---|
| 0.00–0.11 | Plain deep burgundy. |
| 0.11–0.68 | Two white yarn strands lay the logo outline from the tail of the mark, meeting at the crown; the counter is outlined the same way. |
| 0.36–1.53 | The logo patch is knitted row by row from the bottom: a working thread runs along each row and loops form behind it. The outline strands are taken into the edge as the rows reach them. |
| 1.26–2.43 | The chunky burgundy stockinette knits itself outwards from the logo across the whole screen. |
| 1.35 → | Snow starts falling. |
| 1.94–2.59 | Two large flakes settle beside the logo (1.94 s, 2.05 s), fray into six yarn strands and knit up into the snowflake ornaments. |
| 2.18–3.15 | Flakes land on the top band, then the bottom band: each becomes a heart, the zigzag cord and chain line grow out from it, and the four-bobble dot appears. |
| 3.15–3.60 | Finished composition holds; light snow and an almost invisible breathing of the fabric. |

The last frame (`t = 3.6`) is the finished composition and is exported as a
PNG for the hand-off to the PIN screen.

## Sources

- `reference.jpg` — the vertical screen reference. It sets the logo's size and
  position (bounding box 648 × 750 px, centred at 538, 1188 in design px).
- `icon-reference.jpg` — the Christmas app icon. It sets the look: chunky
  stockinette, the white knitted logo patch, the snowflakes, hearts, dots and
  borders. The logo outline is traced from it because its edges are clean, then
  scaled uniformly (no stretching) into the screen reference's bounding box.

## Files

- `index.html` — the renderer (shader + choreography). Open it in a browser
  to play live; click to replay. `?render&w=1080&ss=4` is the mode the
  renderer uses.
- `logo-sdf.js` — generated logo distance field and outline parameter.
- `build_assets.py` — regenerates `logo-sdf.js` from the two references.
- `render.js` — renders the video or stills with headless Chromium + ffmpeg.
- `anorbank-knit-splash.mp4`, `anorbank-knit-splash-final-frame.png` — outputs.

## Rebuild

```sh
python3 build_assets.py                 # needs numpy, scipy, scikit-image, pillow
node render.js                          # 1080x2340, 60 fps, 4x supersampled (~80 min on 4 CPU cores)
node render.js stills 0.8 2.3 4 --ss 1  # quick previews
node render.js --w 1440                 # 1440x3120 master
```

## Integration notes

- Set the native launch screen to the burgundy of frame 0 so the hand-off from
  the OS launch screen into the video is seamless.
- Hold the last frame, then cross-fade (≈250 ms) into the PIN screen.
