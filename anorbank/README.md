# Anorbank "Live Stitches": keynote craftsmanship film

`anorbank_live_stitches_keynote_4k60.mp4`: 7.000 s, 3840x2160 (16:9 UHD), 60 fps,
420 frames, H.264 High, BT.709. No text, no audio.

Every pixel comes from `source.mp4`, the original 1080x2340 / 60 fps / 2 s app
animation. Nothing is redrawn: the logo, the fabric and the thread motion are
the source frames, viewed through a virtual camera.

| Time | What happens |
| --- | --- |
| 0.0–2.0 s | The original animation, frame for frame at original speed, as a phone screen centred in the frame. No added effects. |
| 2.0–5.5 s | The finished frame dissolves into a slow-motion replay (≈0.3x easing into ≈0.17x). Optical-flow in-betweens are built from the real frames. A macro camera pushes in about 7.5x, tilts 9° onto the fabric and tracks the knitting front from the base of the logo up to the crown. Focus follows the newest rows. |
| 5.5–7.0 s | Speed ramps back through ≈1.6x while the camera pulls out. Snowflakes and borders complete. The camera settles on the original framing at 6.8 s and holds the final design. |

Look: raking key light and yarn relief taken from the source's own luminance,
depth of field that grows away from the focal row, a 180° shutter
(up to 24 sub-frame samples of motion blur) and fine grain in macro only. Colour
is only ever multiplied by neutral light, so the burgundy and white keep their
hue.

## Re-render

Requires `ffmpeg` and `pip install opencv-python-headless numpy`.

```bash
python3 render.py prep     # decode source + optical flow (~3.2 GB cache)
python3 render.py render   # writes the mp4
```

`python3 render.py stills 150 300` writes individual frames for review. Set
`ANOR_CACHE` to put the cache somewhere other than `./.cache`.
