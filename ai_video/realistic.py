"""Realistic AI video generator: Wan 2.2 (free, open source, Apache 2.0).

Model:  Wan2.2-TI2V-5B by Alibaba (https://github.com/Wan-Video/Wan2.2)
Fast:   FastWan2.2 3-step distilled version (https://github.com/hao-ai-lab/FastVideo)
Runs through Hugging Face diffusers on an NVIDIA GPU, an Apple Silicon Mac or CPU.

Text to video:
    python realistic.py "a woman walking through Tokyo at night, rain, neon reflections"
Photo to video (animate a picture):
    python realistic.py "she turns her head and smiles" --image photo.jpg
"""

import argparse
import ctypes
import gc
import time

import torch
from diffusers import (
    AutoencoderKLWan,
    FlowMatchEulerDiscreteScheduler,
    WanImageToVideoPipeline,
    WanPipeline,
    WanTransformer3DModel,
)
from diffusers.utils import export_to_video, load_image
from diffusers.utils.torch_utils import randn_tensor
from transformers import T5TokenizerFast, UMT5EncoderModel

MODELS = {
    "fast": "FastVideo/FastWan2.2-TI2V-5B-FullAttn-Diffusers",  # 3 steps
    "best": "Wan-AI/Wan2.2-TI2V-5B-Diffusers",  # 50 steps, about 33x slower
}
NEGATIVE = (
    "Bright tones, overexposed, static, blurred details, subtitles, style, works, paintings, "
    "images, static, overall gray, worst quality, low quality, JPEG compression residue, ugly, "
    "incomplete, extra fingers, poorly drawn hands, poorly drawn faces, deformed, disfigured, "
    "misshapen limbs, fused fingers, still picture, messy background, three legs, many people in "
    "the background, walking backwards"
)
SIZES = {"landscape": (1280, 704), "portrait": (704, 1280)}
FPS = 24


class DMDScheduler(FlowMatchEulerDiscreteScheduler):
    """3-step sampler used by FastWan: predict the clean video, re-noise, repeat."""

    dmd_timesteps = (1000, 757, 522)
    generator = None

    def set_timesteps(self, num_inference_steps=None, device=None, **kwargs):
        self.timesteps = torch.tensor(self.dmd_timesteps, dtype=torch.float32, device=device)
        self.sigmas = torch.cat([self.timesteps / 1000, torch.zeros(1, device=device)])
        self.num_inference_steps = len(self.dmd_timesteps)
        self._step_index = None
        self._begin_index = None

    def step(self, model_output, timestep, sample, return_dict=True, **kwargs):
        i = int((self.timesteps == timestep).nonzero()[0])
        sigma, sigma_next = self.sigmas[i], self.sigmas[i + 1]
        clean = sample.float() - sigma * model_output.float()
        if sigma_next > 0:
            noise = randn_tensor(clean.shape, generator=self.generator, device=clean.device, dtype=clean.dtype)
            clean = (1 - sigma_next) * clean + sigma_next * noise
        return (clean.to(sample.dtype),)


def pick_device():
    if torch.cuda.is_available():
        return "cuda"
    if torch.backends.mps.is_available():
        return "mps"
    return "cpu"


def free_memory():
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()
    try:
        ctypes.CDLL("libc.so.6").malloc_trim(0)  # Linux: hand freed RAM back to the system
    except OSError:
        pass


def encode_prompt(repo, prompt, negative, use_cfg, device):
    """Step 1: turn the text into embeddings, then free the 11 GB text encoder."""
    tokenizer = T5TokenizerFast.from_pretrained(repo, subfolder="tokenizer")
    text_encoder = UMT5EncoderModel.from_pretrained(repo, subfolder="text_encoder", torch_dtype=torch.bfloat16)
    text_encoder.to(device)
    helper = WanPipeline(tokenizer=tokenizer, text_encoder=text_encoder, vae=None,
                         scheduler=FlowMatchEulerDiscreteScheduler(), transformer=None)
    with torch.no_grad():
        embeds, neg_embeds = helper.encode_prompt(
            prompt, negative_prompt=negative, do_classifier_free_guidance=use_cfg,
            max_sequence_length=512, device=device, dtype=torch.bfloat16,
        )
    del helper, text_encoder
    free_memory()
    return embeds, neg_embeds


def main():
    p = argparse.ArgumentParser(description="Generate a realistic video from text (and optionally a photo).")
    p.add_argument("prompt", help="describe the scene, the subject, the motion and the camera")
    p.add_argument("--image", help="photo to animate (becomes the first frame)")
    p.add_argument("--out", default="video.mp4", help="output .mp4 file")
    p.add_argument("--quality", choices=MODELS, default="fast",
                   help="fast = 3 steps (default); best = original 50-step model, much slower")
    p.add_argument("--seconds", type=float, default=5, help="length in seconds, at 24 fps (max about 5)")
    p.add_argument("--aspect", choices=SIZES, default="landscape",
                   help="landscape 1280x704 or portrait 704x1280 (for Reels/TikTok)")
    p.add_argument("--width", type=int, help="custom width (multiple of 32; quality may drop)")
    p.add_argument("--height", type=int, help="custom height (multiple of 32; quality may drop)")
    p.add_argument("--seed", type=int, default=None, help="same seed + same prompt = same video")
    p.add_argument("--negative", default=NEGATIVE, help="what to avoid (only used with --quality best)")
    args = p.parse_args()

    device = pick_device()
    repo = MODELS[args.quality]
    width, height = SIZES[args.aspect]
    width, height = args.width or width, args.height or height
    if width % 32 or height % 32:
        p.error("--width and --height must be multiples of 32")
    num_frames = int(args.seconds * FPS) // 4 * 4 + 1  # the model needs 4*k + 1 frames
    use_cfg = args.quality == "best"
    print(f"Device: {device} | model: {repo} | {width}x{height}, {num_frames} frames")

    seed = args.seed if args.seed is not None else torch.seed() % 2**32
    generator = torch.Generator("cpu").manual_seed(seed)

    t0 = time.time()
    embeds, neg_embeds = encode_prompt(repo, args.prompt, args.negative, use_cfg, device)
    print(f"Prompt encoded in {time.time() - t0:.0f}s, loading video model...")

    transformer = WanTransformer3DModel.from_pretrained(repo, subfolder="transformer", torch_dtype=torch.bfloat16)
    # bf16 decodes about 2x faster on CPU; GPUs keep the recommended fp32.
    vae_dtype = torch.bfloat16 if device == "cpu" else torch.float32
    vae = AutoencoderKLWan.from_pretrained(repo, subfolder="vae", torch_dtype=vae_dtype)
    pipe_cls = WanImageToVideoPipeline if args.image else WanPipeline
    extra = {"image_encoder": None, "image_processor": None} if args.image else {}
    pipe = pipe_cls.from_pretrained(repo, transformer=transformer, vae=vae, text_encoder=None,
                                    tokenizer=None, torch_dtype=torch.bfloat16, **extra).to(device)
    del transformer
    if args.quality == "fast":
        pipe.scheduler = DMDScheduler.from_config(pipe.scheduler.config)
        pipe.scheduler.generator = generator

    kwargs = dict(
        prompt_embeds=embeds, negative_prompt_embeds=neg_embeds,
        width=width, height=height, num_frames=num_frames,
        num_inference_steps=50 if use_cfg else 3,
        guidance_scale=5.0 if use_cfg else 1.0,
        generator=generator,
    )
    if args.image:
        kwargs["image"] = load_image(args.image)

    t1 = time.time()
    with torch.no_grad():
        latents = pipe(**kwargs, output_type="latent").frames
    print(f"Video generated in {time.time() - t1:.0f}s, turning it into frames...")

    # Step 3: free the 10 GB video model, then decode the latents into frames.
    pipe.transformer = None
    free_memory()
    vae = pipe.vae
    if device != "cpu" and (device == "mps" or torch.cuda.get_device_properties(0).total_memory < 40e9):
        vae.enable_tiling()  # decode in pieces to fit in GPU memory
    latents = latents.to(device, vae.dtype)
    mean = torch.tensor(vae.config.latents_mean).view(1, -1, 1, 1, 1).to(latents)
    std = torch.tensor(vae.config.latents_std).view(1, -1, 1, 1, 1).to(latents)
    t2 = time.time()
    with torch.no_grad():
        video = vae.decode(latents * std + mean, return_dict=False)[0]
    frames = pipe.video_processor.postprocess_video(video, output_type="np")[0]
    export_to_video(frames, args.out, fps=FPS)
    print(f"Frames decoded in {time.time() - t2:.0f}s. Total {time.time() - t0:.0f}s (seed {seed}) -> {args.out}")


if __name__ == "__main__":
    main()
