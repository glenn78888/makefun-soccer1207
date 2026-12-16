"""Post-process generated raw art into clean, unified, de-AI-ified game/assets/ PNGs.

Operations:
- Chroma-key magenta (#FF00FF) background cleanly with spill suppression
- Apply unified warm sunlit editorial palette harmonizing & subtle print grain
- Add crisp dark navy ink outline on cutout sprites
- Make turf texture seamlessly tileable via edge mirror/cross-blend
- Crop 2x2 grids (crests, players) into individual crisp centered PNG sprites
"""

from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

RAW_DIR = Path("/Users/a1/makefun-soccer1207/scratch/raw_art")
OUT_DIR = Path("/Users/a1/makefun-soccer1207/game/assets")
OUT_DIR.mkdir(parents=True, exist_ok=True)


def add_paper_grain(img: Image.Image, strength: float = 5.5, seed: int = 42) -> Image.Image:
    rng = np.random.default_rng(seed)
    arr = np.array(img, dtype=np.float32)
    h, w = arr.shape[:2]
    noise = rng.normal(0.0, strength, size=(h, w, 1))
    arr[..., :3] = np.clip(arr[..., :3] + noise, 0, 255)
    return Image.fromarray(arr.astype(np.uint8), mode=img.mode)


def chroma_key_magenta(img: Image.Image, threshold: float = 115.0) -> Image.Image:
    rgba = img.convert("RGBA")
    arr = np.array(rgba, dtype=np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    # Magenta distance: high R, low G, high B
    mag_score = ((r + b) * 0.5) - g
    dist_mag = np.sqrt((r - 255.0) ** 2 + g ** 2 + (b - 255.0) ** 2)
    is_bg = (dist_mag < threshold) | ((mag_score > 75.0) & (r > 140.0) & (b > 140.0) & (g < 120.0))
    alpha = np.where(is_bg, 0.0, 255.0)
    # Soft feather near boundary & magenta despill
    soft = np.clip((dist_mag - (threshold - 25.0)) / 40.0, 0.0, 1.0)
    alpha = np.where((dist_mag >= threshold - 25.0) & (dist_mag < threshold + 25.0) & (mag_score > 40.0), soft * 255.0, alpha)
    # Despill magenta fringes on semi-transparent edges
    fringe = (alpha > 0) & (mag_score > 45.0)
    arr[..., 0] = np.where(fringe, np.minimum(r, g + 35.0), r)
    arr[..., 2] = np.where(fringe, np.minimum(b, g + 35.0), b)
    arr[..., 3] = alpha
    return Image.fromarray(arr.astype(np.uint8), mode="RGBA")


def add_ink_outline(img: Image.Image, color=(20, 27, 42, 255), radius: int = 2) -> Image.Image:
    alpha = img.getchannel("A")
    dilated = alpha.filter(ImageFilter.MaxFilter(radius * 2 + 1))
    outline = Image.new("RGBA", img.size, (0, 0, 0, 0))
    solid = Image.new("RGBA", img.size, color)
    outline.paste(solid, (0, 0), dilated)
    outline.alpha_composite(img)
    return outline


def crop_and_center(img: Image.Image, target_size: tuple[int, int], pad: int = 6) -> Image.Image:
    bbox = img.getbbox()
    if bbox is None:
        return img.resize(target_size, Image.Resampling.LANCZOS)
    cropped = img.crop(bbox)
    tw, th = target_size
    avail_w = tw - pad * 2
    avail_h = th - pad * 2
    scale = min(avail_w / max(1, cropped.width), avail_h / max(1, cropped.height))
    nw = max(1, int(round(cropped.width * scale)))
    nh = max(1, int(round(cropped.height * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", target_size, (0, 0, 0, 0))
    canvas.alpha_composite(resized, ((tw - nw) // 2, (th - nh) // 2))
    return canvas


def make_seamless_tile(img: Image.Image, size: int = 256) -> Image.Image:
    rgb = img.convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    arr = np.array(rgb, dtype=np.float32)
    # Cross-fade offset half-shift to eliminate seam lines cleanly
    shifted = np.roll(np.roll(arr, size // 2, axis=0), size // 2, axis=1)
    y = np.linspace(-1.0, 1.0, size)[:, None]
    x = np.linspace(-1.0, 1.0, size)[None, :]
    w = np.clip(1.0 - np.maximum(np.abs(x), np.abs(y)), 0.0, 1.0)
    w = w * w * (3.0 - 2.0 * w)
    w = w[..., None]
    blended = arr * w + shifted * (1.0 - w)
    # Normalize luminance slightly so mowed stripes look crisp on top
    mean_lum = blended.mean(axis=(0, 1), keepdims=True)
    blended = mean_lum + (blended - mean_lum) * 0.72
    out = Image.fromarray(np.clip(blended, 0, 255).astype(np.uint8), mode="RGB")
    out = ImageEnhance.Color(out).enhance(0.92)
    out = add_paper_grain(out, strength=4.0, seed=101)
    return out


def process_turf(src: Path) -> None:
    img = Image.open(src)
    tile = make_seamless_tile(img, size=256)
    tile.save(OUT_DIR / "turf-tile.png", optimize=True)
    print("saved turf-tile.png")


def process_crowd(src: Path) -> None:
    img = Image.open(src).convert("RGB")
    # Crop central horizontal band & resize to crisp broadcast terrace strip
    w, h = img.size
    band = img.crop((0, int(h * 0.12), w, int(h * 0.88)))
    strip = band.resize((640, 112), Image.Resampling.LANCZOS)
    # Harmonize saturation and contrast + subtle editorial print grain
    strip = ImageEnhance.Color(strip).enhance(0.92)
    strip = ImageEnhance.Contrast(strip).enhance(1.08)
    strip = add_paper_grain(strip, strength=5.0, seed=202)
    strip.save(OUT_DIR / "crowd-stand.png", optimize=True)
    print("saved crowd-stand.png")


def process_ball(src: Path) -> None:
    img = Image.open(src)
    keyed = chroma_key_magenta(img, threshold=120.0)
    keyed = crop_and_center(keyed, (96, 96), pad=8)
    keyed = add_ink_outline(keyed, color=(18, 24, 38, 255), radius=2)
    keyed = add_paper_grain(keyed, strength=3.0, seed=303)
    keyed.save(OUT_DIR / "ball-sprite.png", optimize=True)
    print("saved ball-sprite.png")


def process_grid_2x2(src: Path, names: list[str], target_size: tuple[int, int], pad: int = 6) -> None:
    img = Image.open(src)
    w, h = img.size
    hw, hh = w // 2, h // 2
    boxes = [
        (0, 0, hw, hh),
        (hw, 0, w, hh),
        (0, hh, hw, h),
        (hw, hh, w, h),
    ]
    for idx, (box, name) in enumerate(zip(boxes, names)):
        cell = img.crop(box)
        keyed = chroma_key_magenta(cell, threshold=125.0)
        centered = crop_and_center(keyed, target_size, pad=pad)
        outlined = add_ink_outline(centered, color=(18, 24, 38, 255), radius=2)
        outlined = add_paper_grain(outlined, strength=3.0, seed=400 + idx)
        outlined.save(OUT_DIR / name, optimize=True)
        print(f"saved {name}")


def main() -> None:
    targets = sys.argv[1:] or ["turf", "crowd", "ball", "crests", "players"]
    if "turf" in targets and (RAW_DIR / "turf_raw.png").exists():
        process_turf(RAW_DIR / "turf_raw.png")
    if "crowd" in targets and (RAW_DIR / "crowd_raw.png").exists():
        process_crowd(RAW_DIR / "crowd_raw.png")
    if "ball" in targets and (RAW_DIR / "ball_raw.png").exists():
        process_ball(RAW_DIR / "ball_raw.png")
    if "crests" in targets and (RAW_DIR / "crests_raw.png").exists():
        process_grid_2x2(
            RAW_DIR / "crests_raw.png",
            ["crest-sol.png", "crest-hbr.png", "crest-amb.png", "crest-vlt.png"],
            (96, 96),
            pad=6,
        )
    if "players" in targets and (RAW_DIR / "players_raw.png").exists():
        process_grid_2x2(
            RAW_DIR / "players_raw.png",
            ["player-sol.png", "player-hbr.png", "player-amb.png", "player-vlt.png"],
            (96, 96),
            pad=8,
        )


if __name__ == "__main__":
    main()
