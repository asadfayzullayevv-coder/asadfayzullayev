# Free AI video generators

Two free, open-source text-to-video tools. Both have no account, no API key and no watermark.

| Script | Model | Look | Speed |
| --- | --- | --- | --- |
| `realistic.py` | **Wan 2.2** (Alibaba) | Realistic 720p, 24 fps, up to 5 s | Needs a strong GPU to be quick |
| `generate.py` | AnimateDiff-Lightning (ByteDance) | Stylised 512×512, 8 fps, 2 s | Quick, even on CPU |

## Install (once)

You need Python 3.10 or newer.

```
cd ai_video
python -m venv .venv
# Windows:      .venv\Scripts\activate
# Mac / Linux:  source .venv/bin/activate
pip install -r requirements.txt
```

On Windows or Linux with an NVIDIA GPU, install PyTorch with GPU support first
(pick your system at https://pytorch.org/get-started/locally/).

---

## Realistic videos: `realistic.py` (Wan 2.2)

[Wan 2.2](https://github.com/Wan-Video/Wan2.2) is one of the strongest open-source video models.
This script uses its 5B text/image-to-video model (Apache 2.0 license, commercial use allowed).
By default it runs [FastWan 2.2](https://github.com/hao-ai-lab/FastVideo), a version distilled
to 3 steps that is many times faster.

`sample_realistic.mp4` was made on CPU with:

```
python realistic.py "A young woman with curly hair walks along a rainy Tokyo street at night, neon signs reflecting on the wet pavement, she glances toward the camera, handheld cinematic shot, shallow depth of field, photorealistic" --seconds 3 --seed 7 --out sample_realistic.mp4
```

### Text to video

```
python realistic.py "a surfer riding a huge wave at sunset, drone shot following him, photorealistic"
```

### Photo to video (animate a picture)

```
python realistic.py "she smiles and turns her head toward the camera, wind in her hair" --image photo.jpg
```

The photo becomes the first frame, and the prompt describes what happens next.

### Options

| Option | What it does |
| --- | --- |
| `--out clip.mp4` | output file name (default `video.mp4`) |
| `--seconds 5` | length, up to about 5 seconds (default 5) |
| `--aspect portrait` | vertical 704×1280 for Reels/TikTok/Shorts (default is landscape 1280×704) |
| `--quality best` | the original 50-step Wan 2.2 model: a little better, about 30× slower |
| `--seed 7` | same seed + same prompt = same video |
| `--image photo.jpg` | animate a photo |

**Prompt tips:** describe the subject, what moves, the camera ("slow dolly in", "handheld",
"drone shot"), the light ("golden hour", "neon") and the look ("photorealistic", "35mm film").
Longer, specific prompts give better results.

### What you need

- **NVIDIA GPU with 24 GB** (RTX 3090 / 4090 / 5090) is the comfortable option; 16 GB may work.
- **Mac with Apple Silicon** and 32 GB+ memory should work, more slowly.
- **CPU only** works but is slow. On a 4-core server CPU, `sample_realistic.mp4` (3 seconds, 720p)
  took 38 minutes: 11 to generate and 26 to turn the result into frames.
- **16 GB RAM** and **25 GB of disk** (`--quality best`: 35 GB, 32 GB RAM).
  The model downloads automatically the first time.

Tested on CPU only: text to video at 720p, and text and photo to video at a small size.
The GPU and Mac paths use the same code but haven't been run here.

---

## Quick stylised clips: `generate.py` (AnimateDiff-Lightning)

```
python generate.py "a cat surfing a big wave at sunset"
```

- **Model:** [AnimateDiff-Lightning](https://huggingface.co/ByteDance/AnimateDiff-Lightning) with
  the [epiCRealism](https://huggingface.co/emilianJR/epiCRealism) look (CreativeML OpenRAIL-M license)
- About 5 minutes per clip on a 4-core CPU (measured), seconds on a GPU
- `sample.mp4` was made with
  `python generate.py "a red sports car driving fast through a neon-lit city at night, cinematic" --seed 42 --out sample.mp4`

| Option | What it does |
| --- | --- |
| `--out clip.mp4` | output file name (`.gif` works too) |
| `--steps 8` | quality: 1, 2, 4 (default) or 8 |
| `--seed 7` | same seed + same prompt = same video |
| `--width 768 --height 432` | widescreen (multiples of 8) |
| `--base <model>` | any Stable Diffusion 1.5 model on Hugging Face, for a different style |
