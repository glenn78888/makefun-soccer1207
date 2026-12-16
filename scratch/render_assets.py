"""Generate cohesive, hand-inked editorial sports illustration assets for Pitchline.

Produces 4x supersampled, paper-grained, ink-outlined PNG assets in game/assets/:
- turf-tile.png     (256x256 seamless painted emerald grass tile)
- crowd-stand.png   (640x112 terraced stadium grandstand filled with illustrated spectators)
- ball-sprite.png   (96x96 hand-inked shaded classic match football)
- crest-sol.png     (96x96 Solaris City heraldic sun shield)
- crest-hbr.png     (96x96 Harbor Athletic heraldic anchor shield)
- crest-amb.png     (96x96 Amber United heraldic lightning shield)
- crest-vlt.png     (96x96 Violet Crown heraldic crown shield)
- player-sol.png    (96x96 top-down illustrated crimson/gold player sprite)
- player-hbr.png    (96x96 top-down illustrated cobalt/sky player sprite)
- player-amb.png    (96x96 top-down illustrated amber/charcoal player sprite)
- player-vlt.png    (96x96 top-down illustrated violet/silver player sprite)
- player-gk.png     (96x96 top-down illustrated neon-mint/slate goalkeeper sprite)
"""

from pathlib import Path
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT_DIR = Path("/Users/a1/makefun-soccer1207/game/assets")
OUT_DIR.mkdir(parents=True, exist_ok=True)

INK = (20, 27, 42, 255)


def add_grain(img: Image.Image, strength: float = 4.5, seed: int = 1) -> Image.Image:
    rng = np.random.default_rng(seed)
    arr = np.array(img, dtype=np.float32)
    h, w = arr.shape[:2]
    noise = rng.normal(0.0, strength, size=(h, w, 1))
    if arr.shape[2] == 4:
        mask = (arr[..., 3:4] > 0).astype(np.float32)
        arr[..., :3] = np.clip(arr[..., :3] + noise * mask, 0, 255)
    else:
        arr[..., :3] = np.clip(arr[..., :3] + noise, 0, 255)
    return Image.fromarray(arr.astype(np.uint8), mode=img.mode)


def periodic_value_noise(size: int, grid: int, rng: np.random.Generator) -> np.ndarray:
    coarse = rng.random((grid, grid), dtype=np.float32)
    xs = np.linspace(0, grid, size, endpoint=False)
    ys = np.linspace(0, grid, size, endpoint=False)
    xi = np.floor(xs).astype(int)
    yi = np.floor(ys).astype(int)
    xf = xs - xi
    yf = ys - yi
    # Smoothstep
    u = xf * xf * (3.0 - 2.0 * xf)
    v = yf * yf * (3.0 - 2.0 * yf)
    x1 = (xi + 1) % grid
    y1 = (yi + 1) % grid
    c00 = coarse[yi[:, None], xi[None, :]]
    c10 = coarse[yi[:, None], x1[None, :]]
    c01 = coarse[y1[:, None], xi[None, :]]
    c11 = coarse[y1[:, None], x1[None, :]]
    top = c00 * (1 - u[None, :]) + c10 * u[None, :]
    bot = c01 * (1 - u[None, :]) + c11 * u[None, :]
    return top * (1 - v[:, None]) + bot * v[:, None]


def build_turf_tile() -> None:
    size = 256
    rng = np.random.default_rng(707)
    n1 = periodic_value_noise(size, 8, rng)
    n2 = periodic_value_noise(size, 24, rng)
    n3 = periodic_value_noise(size, 64, rng)
    fbm = 0.45 * n1 + 0.35 * n2 + 0.20 * n3

    # Warm sunlit emerald gouache turf base
    r = 46.0 + fbm * 28.0
    g = 132.0 + fbm * 34.0
    b = 58.0 + fbm * 20.0
    arr = np.stack([r, g, b], axis=-1)
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="RGB")
    draw = ImageDraw.Draw(img, "RGBA")

    # Fine hand-painted grass blades wrapped across tile boundaries
    for _ in range(1800):
        x = int(rng.integers(0, size))
        y = int(rng.integers(0, size))
        length = float(rng.uniform(3.0, 7.5))
        angle = float(rng.uniform(-0.45, 0.45)) - math.pi / 2
        dx = math.cos(angle) * length
        dy = math.sin(angle) * length
        tone = rng.random()
        if tone < 0.45:
            col = (34, 112, 46, 95)
        elif tone < 0.85:
            col = (84, 174, 82, 90)
        else:
            col = (124, 196, 98, 70)
        for ox in (-size, 0, size):
            for oy in (-size, 0, size):
                x0, y0 = x + ox, y + oy
                if -10 <= x0 <= size + 10 and -10 <= y0 <= size + 10:
                    draw.line((x0, y0, x0 + dx, y0 + dy), fill=col, width=1)

    img = add_grain(img, strength=3.2, seed=101)
    img.save(OUT_DIR / "turf-tile.png", optimize=True)


def build_crowd_stand() -> None:
    # 2x supersampled terraced stadium grandstand strip (final 640x112)
    W, H = 1280, 224
    rng = np.random.default_rng(909)
    img = Image.new("RGB", (W, H), (36, 46, 64))
    draw = ImageDraw.Draw(img, "RGBA")

    # Concrete terrace tiers (5 rows from back to front)
    rows = 5
    row_h = H / rows
    for row in range(rows):
        y0 = int(row * row_h)
        y1 = int((row + 1) * row_h)
        shade = 42 + row * 7
        draw.rectangle([0, y0, W, y1], fill=(shade, shade + 10, shade + 24))
        # Bench seat rail
        draw.rectangle([0, y0 + int(row_h * 0.62), W, y0 + int(row_h * 0.78)], fill=(shade + 16, shade + 24, shade + 38))
        # Row lip shadow
        draw.rectangle([0, y0, W, y0 + 5], fill=(22, 28, 40))

    # Concrete aisles/stairs with golden safety handrails
    aisles = [210, 640, 1070]
    for ax in aisles:
        draw.rectangle([ax - 22, 0, ax + 22, H], fill=(74, 84, 102))
        for sy in range(0, H, 16):
            draw.rectangle([ax - 22, sy, ax + 22, sy + 5], fill=(54, 62, 78))
        draw.line([(ax, 0), (ax, H)], fill=(235, 190, 72), width=4)

    # Spectator palette: home crimson, away cobalt, amber gold, cream white, navy, teal, coral
    shirt_palette = [
        (218, 56, 58), (218, 56, 58), (218, 56, 58),
        (42, 104, 232), (42, 104, 232), (42, 104, 232),
        (238, 184, 48), (242, 240, 232), (242, 240, 232),
        (54, 72, 112), (26, 152, 146), (138, 86, 224),
        (232, 114, 78), (68, 84, 98),
    ]
    skin_palette = [
        (244, 206, 174), (228, 182, 144), (196, 146, 108),
        (158, 108, 76), (112, 74, 52),
    ]
    hair_palette = [
        (30, 28, 34), (66, 46, 34), (132, 92, 52), (186, 150, 92), (206, 210, 218),
    ]

    for row in range(rows):
        base_y = int((row + 0.54) * row_h)
        step = 24
        offset = 10 if row % 2 else 0
        for sx in range(14 + offset, W - 14, step):
            # Skip aisle zones
            if any(abs(sx - ax) < 34 for ax in aisles):
                continue
            if rng.random() < 0.06:
                continue  # occasional empty seat for realism
            jx = int(rng.integers(-3, 4))
            jy = int(rng.integers(-3, 4))
            cx, cy = sx + jx, base_y + jy
            shirt = shirt_palette[int(rng.integers(0, len(shirt_palette)))]
            skin = skin_palette[int(rng.integers(0, len(skin_palette)))]
            hair = hair_palette[int(rng.integers(0, len(hair_palette)))]

            # Drop shadow
            draw.ellipse([cx - 11, cy - 5, cx + 11, cy + 12], fill=(16, 20, 30, 120))
            # Shoulders / torso
            draw.rounded_rectangle([cx - 10, cy - 6, cx + 10, cy + 9], radius=6, fill=shirt, outline=INK, width=2)
            # Optional raised scarf or cheering arms
            if rng.random() < 0.16:
                scarf = (244, 196, 78) if rng.random() < 0.5 else (246, 248, 252)
                draw.rounded_rectangle([cx - 13, cy - 13, cx + 13, cy - 7], radius=2, fill=scarf, outline=INK, width=2)
            # Head
            draw.ellipse([cx - 6, cy - 12, cx + 6, cy], fill=skin, outline=INK, width=2)
            # Hair or cap
            if rng.random() < 0.25:
                cap = shirt_palette[int(rng.integers(0, len(shirt_palette)))]
                draw.pieslice([cx - 6, cy - 13, cx + 6, cy - 2], 180, 360, fill=cap, outline=INK, width=2)
            else:
                draw.pieslice([cx - 6, cy - 13, cx + 6, cy - 2], 190, 350, fill=hair)

    # Front barrier wall with subtle architectural rail
    draw.rectangle([0, H - 12, W, H], fill=(228, 234, 242))
    draw.rectangle([0, H - 14, W, H - 10], fill=INK)
    draw.rectangle([0, 0, W, 6], fill=(18, 24, 36))

    final = img.resize((640, 112), Image.Resampling.LANCZOS)
    final = add_grain(final, strength=4.2, seed=202)
    final.save(OUT_DIR / "crowd-stand.png", optimize=True)


def build_ball_sprite() -> None:
    # 4x supersampled (384 -> 96) hand-inked shaded classic pentagon football
    S = 384
    cx = cy = S / 2.0
    R = 152.0
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    arr = np.zeros((S, S, 4), dtype=np.float32)

    yy, xx = np.mgrid[0:S, 0:S]
    dx = (xx - cx) / R
    dy = (yy - cy) / R
    r2 = dx * dx + dy * dy
    inside = r2 <= 1.0
    dz = np.sqrt(np.clip(1.0 - r2, 0.0, 1.0))

    # Light direction from top-left sunlit stadium
    lx, ly, lz = -0.45, -0.48, 0.75
    ndotl = np.clip(dx * lx + dy * ly + dz * lz, 0.0, 1.0)
    # Specular highlight
    hx, hy, hz = lx, ly, lz + 1.0
    hn = math.sqrt(hx * hx + hy * hy + hz * hz)
    spec = np.power(np.clip((dx * hx + dy * hy + dz * hz) / hn, 0.0, 1.0), 18.0)

    # 3D sphere coordinates for classic truncated icosahedron panels
    # Center pentagon + 5 surrounding pentagons on sphere
    centers = [(0.0, 0.0, 1.0)]
    tilt = 1.08
    for k in range(5):
        ang = k * (2 * math.pi / 5) - math.pi / 2
        centers.append((math.sin(tilt) * math.cos(ang), math.sin(tilt) * math.sin(ang), math.cos(tilt)))
    # Back ring hints near silhouette
    for k in range(5):
        ang = (k + 0.5) * (2 * math.pi / 5) - math.pi / 2
        centers.append((math.sin(1.92) * math.cos(ang), math.sin(1.92) * math.sin(ang), math.cos(1.92)))

    max_dot = np.full((S, S), -2.0, dtype=np.float32)
    second_dot = np.full((S, S), -2.0, dtype=np.float32)
    for px, py, pz in centers:
        d = dx * px + dy * py + dz * pz
        better = d > max_dot
        second_dot = np.where(better, max_dot, np.maximum(second_dot, d))
        max_dot = np.where(better, d, max_dot)

    is_pentagon = max_dot > 0.938
    is_seam = ((np.abs(max_dot - 0.938) < 0.012) | (np.abs(max_dot - second_dot) < 0.018)) & inside

    # Base leather colors
    white_col = np.array([252.0, 250.0, 244.0])
    dark_col = np.array([28.0, 36.0, 54.0])
    seam_col = np.array([82.0, 92.0, 110.0])

    shade = 0.66 + 0.36 * ndotl
    for c in range(3):
        base = np.where(is_pentagon, dark_col[c], white_col[c])
        base = np.where(is_seam, seam_col[c], base)
        lit = base * shade + spec * 78.0
        # Slight warm rim bounce
        rim = np.power(1.0 - dz, 2.5) * 18.0
        arr[..., c] = np.clip(lit + rim, 0, 255)

    # Crisp dark ink outline around sphere
    outline = (r2 > 0.91) & (r2 <= 1.055)
    for c, val in enumerate((18.0, 24.0, 38.0)):
        arr[..., c] = np.where(outline, val, arr[..., c])
    arr[..., 3] = np.where(r2 <= 1.055, 255.0, 0.0)

    img = Image.fromarray(arr.astype(np.uint8), mode="RGBA")
    final = img.resize((96, 96), Image.Resampling.LANCZOS)
    final = add_grain(final, strength=2.6, seed=303)
    final.save(OUT_DIR / "ball-sprite.png", optimize=True)


def draw_shield_base(draw: ImageDraw.ImageDraw, S: int, primary, secondary, trim) -> list[tuple[float, float]]:
    # Classic heraldic shield contour
    pts = [
        (S * 0.16, S * 0.12),
        (S * 0.84, S * 0.12),
        (S * 0.84, S * 0.54),
        (S * 0.72, S * 0.76),
        (S * 0.50, S * 0.90),
        (S * 0.28, S * 0.76),
        (S * 0.16, S * 0.54),
    ]
    # Outer dark ink silhouette
    outer = [(x + (x - S * 0.5) * 0.08, y + (y - S * 0.5) * 0.08) for x, y in pts]
    draw.polygon(outer, fill=INK)
    # Trim border
    mid = [(x + (x - S * 0.5) * 0.03, y + (y - S * 0.5) * 0.03) for x, y in pts]
    draw.polygon(mid, fill=trim)
    # Main shield fill
    draw.polygon(pts, fill=primary)
    # Right-half subtle shading split for heraldic depth (opaque darker primary)
    right_half = [
        (S * 0.50, S * 0.12),
        (S * 0.84, S * 0.12),
        (S * 0.84, S * 0.54),
        (S * 0.72, S * 0.76),
        (S * 0.50, S * 0.90),
    ]
    draw.polygon(right_half, fill=secondary)
    return pts


def build_crests() -> None:
    S = 384

    # 1. Solaris City — Crimson + Gold radiant sunburst
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    draw_shield_base(d, S, (217, 56, 58, 255), (168, 32, 38, 255), (244, 196, 78, 255))
    cx, cy = S * 0.5, S * 0.48
    for i in range(12):
        a = i * math.pi / 6
        a1 = a - 0.11
        a2 = a + 0.11
        r_in, r_out = 52, 92 if i % 2 == 0 else 76
        tri = [
            (cx + math.cos(a1) * r_in, cy + math.sin(a1) * r_in),
            (cx + math.cos(a) * r_out, cy + math.sin(a) * r_out),
            (cx + math.cos(a2) * r_in, cy + math.sin(a2) * r_in),
        ]
        d.polygon(tri, fill=(248, 206, 86, 255), outline=INK)
    d.ellipse([cx - 42, cy - 42, cx + 42, cy + 42], fill=(252, 220, 108, 255), outline=INK, width=7)
    d.ellipse([cx - 24, cy - 24, cx + 24, cy + 24], fill=(217, 56, 58, 255))
    add_grain(img.resize((96, 96), Image.Resampling.LANCZOS), 2.5, 401).save(OUT_DIR / "crest-sol.png", optimize=True)

    # 2. Harbor Athletic — Cobalt + Sky anchor over waves
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    draw_shield_base(d, S, (37, 99, 235, 255), (24, 68, 184, 255), (224, 240, 255, 255))
    # Horizontal wave chevrons at bottom
    for wy in (S * 0.63, S * 0.72):
        pts = []
        for i in range(9):
            wx = S * 0.24 + i * (S * 0.52 / 8)
            dy = -10 if i % 2 == 0 else 10
            pts.append((wx, wy + dy))
        d.line(pts, fill=(147, 197, 253, 255), width=11)
    # Stylized anchor
    cx = S * 0.5
    d.ellipse([cx - 22, S * 0.22, cx + 22, S * 0.33], outline=(248, 251, 255, 255), width=11)
    d.line([(cx, S * 0.33), (cx, S * 0.64)], fill=(248, 251, 255, 255), width=14)
    d.line([(cx - 46, S * 0.42), (cx + 46, S * 0.42)], fill=(248, 251, 255, 255), width=12)
    d.arc([cx - 64, S * 0.42, cx + 64, S * 0.68], 15, 165, fill=(248, 251, 255, 255), width=14)
    add_grain(img.resize((96, 96), Image.Resampling.LANCZOS), 2.5, 402).save(OUT_DIR / "crest-hbr.png", optimize=True)

    # 3. Amber United — Sunburst Amber + Charcoal dynamic chevron bolt
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    draw_shield_base(d, S, (234, 179, 8, 255), (202, 138, 4, 255), (31, 41, 55, 255))
    # Dark diagonal sash
    d.polygon([(S * 0.22, S * 0.22), (S * 0.38, S * 0.22), (S * 0.76, S * 0.64), (S * 0.64, S * 0.74)], fill=(31, 41, 55, 255))
    # Bold lightning bolt
    bolt = [
        (S * 0.56, S * 0.20),
        (S * 0.34, S * 0.52),
        (S * 0.50, S * 0.52),
        (S * 0.42, S * 0.80),
        (S * 0.68, S * 0.45),
        (S * 0.52, S * 0.45),
    ]
    d.polygon(bolt, fill=(254, 249, 195, 255), outline=INK)
    d.line(bolt + [bolt[0]], fill=INK, width=7)
    add_grain(img.resize((96, 96), Image.Resampling.LANCZOS), 2.5, 403).save(OUT_DIR / "crest-amb.png", optimize=True)

    # 4. Violet Crown — Royal Violet + Silver 3-point crown & star
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    draw_shield_base(d, S, (124, 58, 237, 255), (91, 33, 182, 255), (241, 245, 249, 255))
    # Heraldic crown
    crown = [
        (S * 0.28, S * 0.54),
        (S * 0.25, S * 0.34),
        (S * 0.40, S * 0.45),
        (S * 0.50, S * 0.26),
        (S * 0.60, S * 0.45),
        (S * 0.75, S * 0.34),
        (S * 0.72, S * 0.54),
    ]
    d.polygon(crown, fill=(248, 250, 252, 255), outline=INK)
    d.line(crown + [crown[0]], fill=INK, width=7)
    d.rounded_rectangle([S * 0.28, S * 0.54, S * 0.72, S * 0.62], radius=6, fill=(244, 196, 78, 255), outline=INK, width=6)
    # 5-point star beneath
    star = []
    for i in range(10):
        a = i * math.pi / 5 - math.pi / 2
        rad = 34 if i % 2 == 0 else 15
        star.append((S * 0.5 + math.cos(a) * rad, S * 0.74 + math.sin(a) * rad))
    d.polygon(star, fill=(244, 196, 78, 255), outline=INK)
    add_grain(img.resize((96, 96), Image.Resampling.LANCZOS), 2.5, 404).save(OUT_DIR / "crest-vlt.png", optimize=True)


def build_player_sprite(name: str, jersey, shade, trim, hair, skin, stripe_mode: str, seed: int) -> None:
    # 4x supersampled (384 -> 96) top-down broadcast view player facing RIGHT (+X)
    S = 384
    cx, cy = S * 0.5, S * 0.5
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")

    # Arms / sleeves slightly angled forward
    d.rounded_rectangle([cx - 32, cy - 118, cx + 44, cy - 64], radius=24, fill=trim, outline=INK, width=10)
    d.rounded_rectangle([cx - 32, cy + 64, cx + 44, cy + 118], radius=24, fill=trim, outline=INK, width=10)
    # Forearms/hands peeking out slightly
    d.ellipse([cx + 26, cy - 108, cx + 62, cy - 72], fill=skin, outline=INK, width=8)
    d.ellipse([cx + 26, cy + 72, cx + 62, cy + 108], fill=skin, outline=INK, width=8)

    # Broad athletic torso / jersey shoulders (facing right)
    d.rounded_rectangle([cx - 66, cy - 96, cx + 52, cy + 96], radius=48, fill=jersey, outline=INK, width=12)

    # Kit stripe / sash pattern for club individuality
    if stripe_mode == "stripes":
        d.rectangle([cx - 56, cy - 52, cx + 40, cy - 26], fill=trim)
        d.rectangle([cx - 56, cy + 26, cx + 40, cy + 52], fill=trim)
    elif stripe_mode == "hoops":
        d.rounded_rectangle([cx - 44, cy - 84, cx - 10, cy + 84], radius=14, fill=trim)
    elif stripe_mode == "chevron":
        d.polygon([(cx - 48, cy - 78), (cx - 16, cy - 78), (cx + 22, cy), (cx - 16, cy + 78), (cx - 48, cy + 78), (cx - 12, cy)], fill=trim)
    elif stripe_mode == "gk":
        d.polygon([(cx - 50, cy - 82), (cx + 38, cy - 82), (cx + 38, cy - 42), (cx - 50, cy - 42)], fill=trim)
        d.polygon([(cx - 50, cy + 42), (cx + 38, cy + 42), (cx + 38, cy + 82), (cx - 50, cy + 82)], fill=trim)
        # Goalkeeper gloves!
        d.ellipse([cx + 24, cy - 114, cx + 70, cy - 68], fill=(248, 250, 252, 255), outline=INK, width=8)
        d.ellipse([cx + 24, cy + 68, cx + 70, cy + 114], fill=(248, 250, 252, 255), outline=INK, width=8)

    # Back-side gouache shading crescent on left/bottom of torso
    d.arc([cx - 60, cy - 90, cx + 46, cy + 90], 110, 250, fill=shade, width=18)
    # Re-stroke torso outline cleanly
    d.rounded_rectangle([cx - 66, cy - 96, cx + 52, cy + 96], radius=48, outline=INK, width=12)

    # Collar rim
    d.ellipse([cx - 32, cy - 46, cx + 42, cy + 46], fill=trim, outline=INK, width=8)

    # Head (offset slightly forward along +X)
    hx, hy = cx + 12, cy
    d.ellipse([hx - 48, hy - 48, hx + 48, hy + 48], fill=skin, outline=INK, width=11)
    # Hair cap covering back & top of head so facing direction (+X) is unmistakable!
    d.pieslice([hx - 47, hy - 47, hx + 47, hy + 47], 78, 282, fill=hair, outline=INK, width=9)
    # Sunlit top-left specular highlight on hair
    d.arc([hx - 34, hy - 34, hx + 22, hy + 22], 195, 265, fill=(255, 255, 255, 90), width=8)

    final = img.resize((96, 96), Image.Resampling.LANCZOS)
    final = add_grain(final, strength=2.4, seed=seed)
    final.save(OUT_DIR / name, optimize=True)


def main() -> None:
    build_turf_tile()
    build_crowd_stand()
    build_ball_sprite()
    build_crests()
    build_player_sprite("player-sol.png", (217, 56, 58, 255), (156, 28, 34, 255), (244, 196, 78, 255), (34, 28, 32, 255), (236, 192, 156, 255), "stripes", 501)
    build_player_sprite("player-hbr.png", (37, 99, 235, 255), (22, 62, 168, 255), (226, 240, 255, 255), (62, 42, 30, 255), (218, 168, 130, 255), "hoops", 502)
    build_player_sprite("player-amb.png", (234, 179, 8, 255), (186, 130, 4, 255), (34, 42, 56, 255), (28, 26, 30, 255), (184, 132, 96, 255), "chevron", 503)
    build_player_sprite("player-vlt.png", (124, 58, 237, 255), (86, 32, 178, 255), (241, 245, 249, 255), (124, 86, 48, 255), (242, 202, 168, 255), "stripes", 504)
    build_player_sprite("player-gk.png", (20, 184, 166, 255), (15, 118, 110, 255), (250, 204, 21, 255), (36, 34, 42, 255), (232, 188, 152, 255), "gk", 505)
    print("Generated all 12 illustrated assets in", OUT_DIR)


if __name__ == "__main__":
    main()
