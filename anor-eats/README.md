# Anor Eats — “Bankdan somsa keldi.”

> **Revised story:** the 40-second “Ovqatlandingmi?” film is in [`ovqatlandingmi/`](ovqatlandingmi/README.md).

A realistic photomatic of the 60-second launch film and the out-of-home key visual.
The frames are photoreal stills generated from the script and edited into a film with camera moves,
sound design, a score and subtitles. It shows the film as it would play once shot. It is not shot footage.

## What's here

| File | What it is |
|---|---|
| `film/anor-eats-60s.mp4` | 60" film, 1920×1080, 30 fps, stereo. Uzbek subtitles with a small English line for reviewers |
| `film/anor-eats-60s-uz.mp4` | Same film, Uzbek subtitles only |
| `kv/billboard_6x3.png` | 6×3 m billboard layout, 3000×1500 |
| `kv/citylight_2x3.png` | City-light poster, 1200×1800 |
| `kv/street_mockup.jpg` | The billboard placed on a Tashkent street |
| `storyboard/storyboard.pdf` · `.jpg` | One-sheet storyboard: 19 frames, timings, action, lines, sound |
| `frames/` | The source stills (AI-generated, 1536×864) |

## The edit

The score runs at 120 BPM and every cut lands on a beat.

| # | Time (s) | Shot | Line / sound |
|---|---|---|---|
| 1 | 0–3 | Anorbank branch, morning. The kiosk prints a ticket | room tone, printer |
| 2 | 3–6.5 | He sits and looks at his ticket | |
| 3 | 6.5–9 | Insert: **2 ta somsa** | three plucks: “huh?” |
| 4 | 9–11.5 | The woman beside him quietly checks hers | |
| 5 | 11.5–13.5 | Insert: **Achchiq lagʻmon** | |
| 6 | 13.5–17.5 | Frosted teller glass; someone chopping onions behind it | chopping sets the tempo |
| 7 | 17.5–20 | The camera slips through the opening under the window | rush of air |
| 8 | 20–23.5 | The counter runs the length of an enormous kitchen | doira + dutar groove |
| 9–11 | 23.5–29.5 | Tandir · lagʻmon pulled · order slip torn off with floury fingers | hits on the beat |
| 12 | 29.5–33.5 | Two somsa into a paper bag, top folded, a hand reaches in | groove peaks, then stops dead |
| 13 | 33.5–37 | **Cut on the gesture:** the mother takes the same bag at her door | silence, slippers, paper |
| 14 | 37–41 | *“Oʻgʻlim, bankdan somsa keldi.”* | tender theme enters |
| 15 | 41–44.5 | *“Ha, oyi. Men buyurtma berdim.”* | |
| 16 | 44.5–47.5 | His phone: the Anor Eats order in Anorbank flips to *Yetkazildi* | delivery chime |
| 17 | 47.5–51.5 | She opens the bag, sees two. *“Ikkinchisi kimga?”* | |
| 18 | 51.5–55 | He is already reaching for his jacket. *“Hozir boraman.”* | |
| 19 | 55–60 | Burgundy. **Anor Eats. Endi Anorbank ilovasida.** | resolve, logo sting |

## Before this goes anywhere public

- **Logo.** The layouts use a plain `anorbank` wordmark as a stand-in. Put the official logo at `brand/logo.svg`
  (or `brand/logo.png`) and re-render. The film, posters and storyboard all pick it up.
- **Dialogue.** The four lines are subtitled. Record them with the cast; the timings above are the slots.
- **People.** Everyone in the frames is AI-generated. Use them as a casting and wardrobe reference, not as talent.
- **Price and app screen.** The order screen (16 000 soʻm for two somsa, card •• 4417) is a mock.
  Swap in the real Anor Eats UI and prices before release.

## Re-rendering

Needs Node with Playwright, Python 3 with NumPy, ImageMagick and ffmpeg.

```bash
cd anor-eats/film
mkdir -p cache && for f in ../frames/s*.jpg ../frames/kv_hero.jpg; do convert "$f" -filter Lanczos -resize 2880x1620 -unsharp 0x0.8+0.45+0.02 -quality 93 "cache/$(basename "$f")"; done
python3 sound.py            # -> sound.wav
node render.js              # -> anor-eats-60s.mp4
node render.js --clean      # -> anor-eats-60s-uz.mp4 (no English line)
node render.js stills 20 45 # -> still_20.png, still_45.png
```

```bash
cd anor-eats/kv && node render.js          # billboard, city-light, street mockup
cd anor-eats/storyboard && node render.js  # storyboard.jpg + storyboard.pdf
```

The shot list, camera moves and subtitles are the `SHOTS` and `SUBS` tables at the top of the script in `film/index.html`.
