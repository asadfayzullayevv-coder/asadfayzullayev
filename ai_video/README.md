# Free AI video generator

Type a sentence and get a short video. It's free and open source, with no account or API key.

- **Model:** [AnimateDiff-Lightning](https://huggingface.co/ByteDance/AnimateDiff-Lightning) by ByteDance
  (a fast 4-step version of [AnimateDiff](https://github.com/guoyww/AnimateDiff))
- **Runs through:** Hugging Face [diffusers](https://github.com/huggingface/diffusers)
- **Look/style:** [epiCRealism](https://huggingface.co/emilianJR/epiCRealism) (Stable Diffusion 1.5)
- **License:** CreativeML OpenRAIL-M, free for personal and commercial use with the usual
  "no harmful content" rules

`sample.mp4` was made with:

```
python generate.py "a red sports car driving fast through a neon-lit city at night, cinematic" --seed 42 --out sample.mp4
```

## Install (once)

You need Python 3.10 or newer.

```
cd ai_video
python -m venv .venv
# Windows:      .venv\Scripts\activate
# Mac / Linux:  source .venv/bin/activate
pip install -r requirements.txt
```

The first run downloads about 3 GB of model files from Hugging Face. After that it works offline.

## Make a video

```
python generate.py "a cat surfing a big wave at sunset"
```

The result is saved to `video.mp4`: 16 frames at 8 fps, 512×512, about 2 seconds.

| Option | What it does |
| --- | --- |
| `--out clip.mp4` | output file name (`.gif` works too) |
| `--steps 8` | quality: 1, 2, 4 (default) or 8; more steps look better but take longer |
| `--seed 7` | same seed + same prompt = same video |
| `--width 768 --height 432` | widescreen (use multiples of 8) |
| `--frames 24 --fps 12` | more frames (16 looks best) |
| `--base <model>` | any Stable Diffusion 1.5 model on Hugging Face, for a different style |

## How fast is it?

| Hardware | Time for one 2-second clip |
| --- | --- |
| NVIDIA GPU | around 5–15 seconds (estimate) |
| Apple Silicon Mac | around 1 minute (estimate) |
| CPU only (4 cores) | around 5 minutes (measured) |

It picks the GPU automatically when one is available.

**No GPU?** Google Colab has a free GPU. Open a new notebook, choose *Runtime → Change runtime type → T4 GPU*, then run:

```
!git clone -b claude/zen-hopper-tbj6tv https://github.com/asadfayzullayevv-coder/asadfayzullayev
%cd asadfayzullayev/ai_video
!pip install -q diffusers transformers accelerate imageio imageio-ffmpeg
!python generate.py "a cat surfing a big wave at sunset"
```
