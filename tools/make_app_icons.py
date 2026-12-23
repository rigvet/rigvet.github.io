#!/usr/bin/env python3
"""Render the Rigvet web app (PWA) icons from the same geometry as site/favicon.svg.

    python tools/make_app_icons.py      # -> site/app/icons/*.png

Needs Pillow. Mirrors packaging/icon/make_icon.py in rigvet/rigvet (the desktop .ico); keep all three in sync.
- icon-192.png, icon-512.png: the favicon as is (rounded square), purpose "any".
- icon-maskable-512.png: full-bleed background, glyph inside the 80 % safe zone, purpose "maskable" (Android, Windows).
- apple-touch-icon.png (180 px): full-bleed square; iOS rounds the corners itself.
"""

from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / "site" / "app" / "icons"

BG = "#161616"
ACCENT = "#E5383B"
LIGHT = "#F2F2F2"


def render(px: int, *, full_bleed: bool, glyph_scale: float = 1.0) -> Image.Image:
    """Draw at 8x and downsample for smooth edges. glyph_scale < 1 shrinks the glyph around the centre."""
    ss = px * 8
    u = ss / 32 * glyph_scale
    off = (ss - 32 * u) / 2
    img = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    def pt(x, y):
        return (off + x * u, off + y * u)

    def stroke(points, width, colour):
        w = width * u
        d.line([pt(*p) for p in points], fill=colour, width=round(w), joint="curve")
        for x, y in points:
            cx, cy = pt(x, y)
            d.ellipse([cx - w / 2, cy - w / 2, cx + w / 2, cy + w / 2], fill=colour)

    if full_bleed:
        d.rectangle([0, 0, ss - 1, ss - 1], fill=BG)
    else:
        d.rounded_rectangle([0, 0, ss - 1, ss - 1], radius=6 * ss / 32, fill=BG)
    stroke([(8, 9), (24, 9)], 2.5, LIGHT)
    stroke([(8.5, 17.5), (14, 23), (24, 13)], 3.5, ACCENT)
    return img.resize((px, px), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    outputs = {
        "icon-192.png": render(192, full_bleed=False),
        "icon-512.png": render(512, full_bleed=False),
        # The glyph spans about 17 of 32 units; at 0.8 it stays well inside the maskable safe circle (radius 40 %).
        "icon-maskable-512.png": render(512, full_bleed=True, glyph_scale=0.8),
        "apple-touch-icon.png": render(180, full_bleed=True, glyph_scale=0.9),
    }
    for name, img in outputs.items():
        path = OUT / name
        img.save(path, optimize=True)
        print(f"wrote {path.relative_to(OUT.parents[2])} ({path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
