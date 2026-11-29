"""Generate full-bleed Web/PWA, Android adaptive/launcher, splash, and Windows icons from nimbus-icon.png/jpg."""

from __future__ import annotations

import os
from collections import deque
from pathlib import Path
from typing import Iterable, Tuple

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT_DIR = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT_DIR / "assets"
PUBLIC_DIR = ROOT_DIR / "frontend" / "public"
ANDROID_RES_DIR = ROOT_DIR / "frontend" / "android" / "app" / "src" / "main" / "res"

OBSIDIAN_RGB = (8, 8, 10)
OBSIDIAN_HEX = "#08080a"

ANDROID_MIPMAPS = {
    "mipmap-mdpi": (48, 108),
    "mipmap-hdpi": (72, 162),
    "mipmap-xhdpi": (96, 216),
    "mipmap-xxhdpi": (144, 324),
    "mipmap-xxxhdpi": (192, 432),
}


def find_source_icon() -> Path:
    for name in ("nimbus-icon.png", "nimbus-icon.jpg", "nimbus-icon.jpeg", "nimbus-icon.webp"):
        candidate = ROOT_DIR / name
        if candidate.is_file():
            return candidate
    raise FileNotFoundError(
        f"Could not find nimbus-icon.png or nimbus-icon.jpg in {ROOT_DIR}"
    )


def clean_outer_background(img: Image.Image) -> Image.Image:
    """Replace any light outer rounded-corner border or residual vignette with uniform #08080a."""
    rgb = img.convert("RGB")
    w, h = rgb.size
    arr = np.array(rgb, dtype=np.uint8)

    # Check if outer corners are light/white (squircle cutout export) -> flood-fill light outer border
    corners = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
    avg_corner_luma = sum(sum(int(c) for c in arr[y, x]) / 3.0 for x, y in corners) / 4.0
    if avg_corner_luma > 180:
        visited = np.zeros((h, w), dtype=bool)
        q: deque[Tuple[int, int]] = deque(corners)
        for cx, cy in corners:
            visited[cy, cx] = True
        while q:
            x, y = q.popleft()
            r, g, b = int(arr[y, x, 0]), int(arr[y, x, 1]), int(arr[y, x, 2])
            if min(r, g, b) > 175 and max(abs(r - g), abs(g - b)) < 35:
                arr[y, x] = OBSIDIAN_RGB
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and not visited[ny, nx]:
                        visited[ny, nx] = True
                        q.append((nx, ny))

    # Measure emblem bounding box to keep full glow centered and remove corner banding
    f_arr = arr.astype(np.float32)
    diff = np.max(np.abs(f_arr - np.array(OBSIDIAN_RGB, dtype=np.float32)), axis=2)
    core_ys, core_xs = np.where(diff > 35.0)
    if len(core_xs) > 0:
        cx = (float(core_xs.min()) + float(core_xs.max())) / 2.0
        cy = (float(core_ys.min()) + float(core_ys.max())) / 2.0
        core_span = max(float(core_xs.max() - core_xs.min()), float(core_ys.max() - core_ys.min()))
        # Crop so core emblem occupies ~60% of the 1024x1024 master icon canvas
        crop_side = int(max(core_span / 0.60, core_span + 160))
        crop_side = min(crop_side, min(w, h))
        half = crop_side / 2.0
        left = int(round(max(0.0, min(w - crop_side, cx - half))))
        top = int(round(max(0.0, min(h - crop_side, cy - half))))
        cropped = Image.fromarray(arr).crop((left, top, left + crop_side, top + crop_side))
        master = cropped.resize((1024, 1024), Image.Resampling.LANCZOS)
    else:
        master = Image.fromarray(arr).resize((1024, 1024), Image.Resampling.LANCZOS)

    # Softly clamp low-level dark JPEG noise near outer edges to exact OBSIDIAN_RGB
    m_arr = np.array(master, dtype=np.float32)
    yy, xx = np.mgrid[0:1024, 0:1024]
    dist = np.sqrt(((xx - 511.5) / 511.5) ** 2 + ((yy - 511.5) / 511.5) ** 2)
    edge_fade = np.clip((dist - 0.72) / 0.24, 0.0, 1.0)[..., None]
    bg = np.array(OBSIDIAN_RGB, dtype=np.float32).reshape((1, 1, 3))
    m_arr = m_arr * (1.0 - edge_fade) + bg * edge_fade

    # Subtle noise floor clamp to keep outer background solid #08080a
    intensity = np.max(np.abs(m_arr - bg), axis=2)
    noise_mask = intensity < 4.0
    m_arr[noise_mask] = bg.reshape((3,))

    return Image.fromarray(np.clip(np.round(m_arr), 0, 255).astype(np.uint8), mode="RGB")


def build_foreground_rgba(master_rgb: Image.Image, fill_scale: float = 0.70) -> Image.Image:
    """Create a 1024x1024 transparent RGBA foreground safe-zone asset for adaptive/maskable icons."""
    scaled_size = int(round(1024 * fill_scale))
    resized = master_rgb.resize((scaled_size, scaled_size), Image.Resampling.LANCZOS)
    padded = Image.new("RGB", (1024, 1024), OBSIDIAN_RGB)
    offset = (1024 - scaled_size) // 2
    padded.paste(resized, (offset, offset))

    arr = np.array(padded, dtype=np.float32)
    bg = np.array(OBSIDIAN_RGB, dtype=np.float32)
    delta = np.maximum(0.0, arr - bg)
    peak = np.max(delta, axis=2)

    # Smooth Gaussian envelope removes JPEG DCT grain while preserving silky neon bloom alpha
    smooth_env = np.array(
        Image.fromarray(np.clip(peak, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius=14)),
        dtype=np.float32,
    )
    core_alpha = np.clip((peak - 38.0) / 48.0, 0.0, 1.0)
    glow_alpha = np.clip((smooth_env - 4.5) / 62.0, 0.0, 1.0) ** 1.25
    alpha = np.maximum(core_alpha, glow_alpha)

    # Radial safety clamp so outer ~10% of the adaptive canvas stays pure alpha=0
    yy, xx = np.mgrid[0:1024, 0:1024]
    dist = np.sqrt(((xx - 511.5) / 511.5) ** 2 + ((yy - 511.5) / 511.5) ** 2)
    radial_gate = np.clip((0.88 - dist) / 0.14, 0.0, 1.0)
    alpha = alpha * radial_gate

    # Recover pure radiant foreground color without amplifying dark background grain
    alpha_3 = alpha[..., None]
    denom = np.maximum(alpha_3, 0.18)
    fg_rgb = np.clip(bg * np.minimum(1.0, alpha_3 * 1.4) + delta / denom, 0.0, 255.0)
    fg_rgb[alpha <= 0.004] = 0.0

    fg_rgba = np.dstack([fg_rgb, np.clip(alpha * 255.0, 0.0, 255.0)]).astype(np.uint8)
    return Image.fromarray(fg_rgba, mode="RGBA")


def make_circular_icon(master_rgb: Image.Image, size: int) -> Image.Image:
    base = master_rgb.convert("RGBA").resize((size, size), Image.Resampling.LANCZOS)
    mask_scale = 4
    hi_mask = Image.new("L", (size * mask_scale, size * mask_scale), 0)
    draw = ImageDraw.Draw(hi_mask)
    draw.ellipse((0, 0, size * mask_scale - 1, size * mask_scale - 1), fill=255)
    mask = hi_mask.resize((size, size), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(base, (0, 0), mask)
    return out


def update_xml_colors() -> None:
    bg_xml = ANDROID_RES_DIR / "values" / "ic_launcher_background.xml"
    bg_xml.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        "<resources>\n"
        f'    <color name="ic_launcher_background">{OBSIDIAN_HEX}</color>\n'
        "</resources>\n",
        encoding="utf-8",
    )


def update_android_splashes(master_rgb: Image.Image) -> Iterable[Path]:
    updated = []
    for splash_path in sorted(ANDROID_RES_DIR.glob("drawable*/splash.png")):
        with Image.open(splash_path) as existing:
            w, h = existing.size
        canvas = Image.new("RGB", (w, h), OBSIDIAN_RGB)
        logo_size = max(72, int(round(min(w, h) * 0.34)))
        emblem = master_rgb.resize((logo_size, logo_size), Image.Resampling.LANCZOS)
        canvas.paste(emblem, ((w - logo_size) // 2, (h - logo_size) // 2))
        canvas.save(splash_path, format="PNG", optimize=True)
        updated.append(splash_path)
    return updated


def main() -> None:
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)

    src_path = find_source_icon()
    print(f"[Icons] Source: {src_path}")

    with Image.open(src_path) as src_img:
        master_rgb = clean_outer_background(src_img)

    # 1. Master and padded foreground assets
    master_path = ASSETS_DIR / "icon-master.png"
    master_rgb.save(master_path, format="PNG", optimize=True)

    fg_rgba = build_foreground_rgba(master_rgb, fill_scale=0.70)
    fg_path = ASSETS_DIR / "icon-foreground.png"
    fg_rgba.save(fg_path, format="PNG", optimize=True)

    # Composited opaque safe-zone icon (used for maskable PWA icon)
    maskable_1024 = Image.new("RGB", (1024, 1024), OBSIDIAN_RGB)
    maskable_1024.paste(fg_rgba, (0, 0), fg_rgba)

    # 2. Web / PWA / Desktop Icons
    master_rgb.resize((192, 192), Image.Resampling.LANCZOS).save(PUBLIC_DIR / "icon-192.png", format="PNG", optimize=True)
    master_rgb.resize((512, 512), Image.Resampling.LANCZOS).save(PUBLIC_DIR / "icon-512.png", format="PNG", optimize=True)
    maskable_1024.resize((512, 512), Image.Resampling.LANCZOS).save(PUBLIC_DIR / "icon-512-maskable.png", format="PNG", optimize=True)
    master_rgb.resize((180, 180), Image.Resampling.LANCZOS).save(PUBLIC_DIR / "apple-touch-icon.png", format="PNG", optimize=True)
    master_rgb.resize((32, 32), Image.Resampling.LANCZOS).save(PUBLIC_DIR / "favicon-32x32.png", format="PNG", optimize=True)

    master_rgb.save(
        PUBLIC_DIR / "favicon.ico",
        format="ICO",
        sizes=[(16, 16), (32, 32), (48, 48)],
    )
    ico_sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    master_rgb.save(PUBLIC_DIR / "icon.ico", format="ICO", sizes=ico_sizes)
    master_rgb.save(ASSETS_DIR / "nimbus.ico", format="ICO", sizes=ico_sizes)

    # 3. Android Launcher & Adaptive Icons
    for folder, (launcher_px, fg_px) in ANDROID_MIPMAPS.items():
        out_dir = ANDROID_RES_DIR / folder
        out_dir.mkdir(parents=True, exist_ok=True)
        master_rgb.resize((launcher_px, launcher_px), Image.Resampling.LANCZOS).save(
            out_dir / "ic_launcher.png", format="PNG", optimize=True
        )
        make_circular_icon(master_rgb, launcher_px).save(
            out_dir / "ic_launcher_round.png", format="PNG", optimize=True
        )
        fg_rgba.resize((fg_px, fg_px), Image.Resampling.LANCZOS).save(
            out_dir / "ic_launcher_foreground.png", format="PNG", optimize=True
        )

    update_xml_colors()
    splash_paths = list(update_android_splashes(master_rgb))

    print(f"[Icons] Master: {master_path}")
    print(f"[Icons] Foreground: {fg_path}")
    print(f"[Icons] Public icons updated in: {PUBLIC_DIR}")
    print(f"[Icons] Android mipmaps ({len(ANDROID_MIPMAPS)} densities) + {len(splash_paths)} splash PNGs updated.")


if __name__ == "__main__":
    main()
