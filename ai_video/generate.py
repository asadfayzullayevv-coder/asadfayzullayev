"""Free, open-source text-to-video generator.

Uses AnimateDiff-Lightning (ByteDance) on top of a Stable Diffusion 1.5 model,
run through Hugging Face diffusers (https://github.com/huggingface/diffusers).
Works on an NVIDIA GPU, an Apple Silicon Mac, or plain CPU (slower).

Example:
    python generate.py "a red sports car driving through a neon city at night"
"""

import argparse
import time

import torch
from diffusers import AnimateDiffPipeline, EulerDiscreteScheduler, MotionAdapter
from diffusers.utils import export_to_gif, export_to_video
from huggingface_hub import hf_hub_download
from safetensors.torch import load_file

LIGHTNING_REPO = "ByteDance/AnimateDiff-Lightning"
DEFAULT_BASE = "emilianJR/epiCRealism"


def pick_device():
    if torch.cuda.is_available():
        return "cuda", torch.float16
    if torch.backends.mps.is_available():
        return "mps", torch.float16
    return "cpu", torch.float32


def main():
    p = argparse.ArgumentParser(description="Generate a short video from a text prompt.")
    p.add_argument("prompt", help="what the video should show")
    p.add_argument("--out", default="video.mp4", help="output file (.mp4 or .gif)")
    p.add_argument("--steps", type=int, default=4, choices=[1, 2, 4, 8],
                   help="more steps = better quality, slower")
    p.add_argument("--frames", type=int, default=16, help="number of frames (16 is best)")
    p.add_argument("--fps", type=int, default=8, help="frames per second of the output")
    p.add_argument("--width", type=int, default=512)
    p.add_argument("--height", type=int, default=512)
    p.add_argument("--seed", type=int, default=None, help="fix for repeatable results")
    p.add_argument("--base", default=DEFAULT_BASE,
                   help="any Stable Diffusion 1.5 model on Hugging Face (sets the look)")
    args = p.parse_args()

    device, dtype = pick_device()
    print(f"Device: {device}")
    t0 = time.time()

    ckpt = hf_hub_download(LIGHTNING_REPO, f"animatediff_lightning_{args.steps}step_diffusers.safetensors")
    adapter = MotionAdapter().to(device, dtype)
    adapter.load_state_dict(load_file(ckpt, device=device))

    pipe = AnimateDiffPipeline.from_pretrained(
        args.base, motion_adapter=adapter, torch_dtype=dtype, use_safetensors=True
    ).to(device)
    pipe.scheduler = EulerDiscreteScheduler.from_config(
        pipe.scheduler.config, timestep_spacing="trailing", beta_schedule="linear"
    )
    pipe.vae.enable_slicing()  # decode one frame at a time to save memory
    print(f"Model loaded in {time.time() - t0:.0f}s, generating...")

    generator = None
    if args.seed is not None:
        generator = torch.Generator("cpu").manual_seed(args.seed)

    t1 = time.time()
    frames = pipe(
        prompt=args.prompt,
        num_frames=args.frames,
        width=args.width,
        height=args.height,
        guidance_scale=1.0,  # Lightning models are distilled for guidance 1.0
        num_inference_steps=args.steps,
        generator=generator,
    ).frames[0]

    if args.out.lower().endswith(".gif"):
        export_to_gif(frames, args.out, fps=args.fps)
    else:
        export_to_video(frames, args.out, fps=args.fps)
    print(f"Generated in {time.time() - t1:.0f}s -> {args.out}")


if __name__ == "__main__":
    main()
