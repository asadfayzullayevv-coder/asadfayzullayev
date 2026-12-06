# Anor Eats — “Ovqatlandingmi?”

The revised 40-second launch film, spoken in Uzbek, as a realistic photomatic.
The frames are photoreal AI stills. The edit adds camera moves, two app screens, sound design, a score and subtitles.
It shows the film as it would play once shot. It is not shot footage.

## What's here

| File | What it is |
|---|---|
| `film/ovqatlandingmi-40s.mp4` | 40" film, 1920×1080, 30 fps, stereo. Uzbek subtitles with a small English line for reviewers |
| `film/ovqatlandingmi-40s-uz.mp4` | Same film, Uzbek subtitles only |
| `storyboard/storyboard.pdf` · `.jpg` | One-sheet storyboard: 17 frames, timings, action, lines, sound |
| `frames/` | The 14 source stills (AI-generated, 1536×864) |

## The edit

| # | Time (s) | Shot | Line / sound |
|---|---|---|---|
| 1 | 0–2.5 | **Then.** University corridor. He's on the phone; his friend is mid-somsa | *“Ovqatlandingmi?” “Ha, oyi.”* · corridor, no music |
| 2 | 2.5–4.8 | The friend leans into the phone. He shuts his eyes | *“Bitta somsa ikkimizga yetadimi?”* |
| 3 | 4.8–6 | His mother at her sewing machine keeps a straight face | quiet workshop |
| 4 | 6–8 | **Anorbank on screen:** transfer to *Oʻgʻlim*, 30 000 soʻm, note *“Ikkita olinglar.”*, Yuborish | typing, tap, sent chime |
| 5 | 8–10.2 | Two hot somsa land on brown paper on the steps | a light dutar and doira tune |
| 6 | 10.2–12.5 | One bites too early; his friend laughs | crunch, “hhah!” |
| 7 | 12.5–15 | **Now. Cut on the laugh:** the son, older, at work at lunchtime | music stops dead · *“Ovqatlandingmi?” “Oʻzingiz-chi, oyi?”* |
| 8 | 15–17.4 | Her workshop, cold tea by the machine | *“Ha, bolam.”* · silence, then **the machine starts again** (16.9) |
| 9 | 17.4–19.5 | He hears it down the line and knows | the machine, phone-filtered |
| 10 | 19.5–23 | **Anor Eats inside Anorbank:** Tandir somsa ×2 → *Oyim — ustaxona* → Buyurtma berish | taps, order chime; a quiet theme comes in |
| 11 | 23–25 | A courier hands her the bag as she clears the worktable | shop door bell, paper |
| 12 | 25–28.6 | She calls him, opening the bag | *“Bolam… bankdan somsa keldi-ku.”* · music out |
| 13 | 28.6–31 | She takes out the second one | *“Ikkalasini ham yeymanmi?”* |
| 14 | 31–33 | Wide: he's already outside her window | *“Bittasi meniki, oyi.”* · the theme returns |
| 15 | 33–35 | Through the window, she hooks the spare stool out with her foot | stool scrape; music opens up |
| 16 | 35–37.6 | They eat at the worktable; she brushes flakes off his good shirt | |
| 17 | 37.6–40 | Burgundy. **Anor Eats. Endi Anorbank ilovasida.** | resolve, logo sting |

The brief's notes are followed as written:

- Anorbank is on screen by second 6.
- Anor Eats is legible: a home-screen tile, the page title, then the order.
- There's no music under either of the mother's calls.
- The sewing machine starts again in near silence, with no music, so you hear it clearly.

## Before this goes anywhere public

- **Logo.** The end card uses a plain `anorbank` wordmark. Put the official logo at `../brand/logo.svg` (or `.png`) and re-render.
- **Dialogue.** The lines are subtitled; the timings above are the slots. Run the phone rehearsal from the brief with the cast before the shoot.
- **People.** Everyone in the frames is AI-generated: a casting, wardrobe and location reference, not talent.
  The mother is the same woman in both timelines; cast her first.
- **App screens.** The Anorbank transfer and the Anor Eats order are mocks (balances, card numbers, 8 000 soʻm a somsa).
  Swap in the approved launch build before release.
- **Sewing machine.** The sound here is synthesised. Record the real workshop machine on set.

## Re-rendering

Needs Node with Playwright, Python 3 with NumPy, ImageMagick and ffmpeg.

```bash
cd anor-eats/ovqatlandingmi/film
mkdir -p cache && for f in ../frames/f*.jpg; do convert "$f" -filter Lanczos -resize 2880x1620 -unsharp 0x0.8+0.45+0.02 -quality 93 "cache/$(basename "$f")"; done
python3 sound.py            # -> sound.wav
node render.js              # -> ovqatlandingmi-40s.mp4
node render.js --clean      # -> ovqatlandingmi-40s-uz.mp4 (no English line)
node render.js stills 7 21  # -> still_7.png, still_21.png
```

```bash
cd anor-eats/ovqatlandingmi/storyboard && node render.js   # storyboard.jpg + storyboard.pdf
```

The shot list, camera moves and subtitles are the `SHOTS` and `SUBS` tables at the top of the script in `film/index.html`.
The app screens are the `#pgTransfer`, `#pgHome` and `#pgEats` blocks in the same file.
