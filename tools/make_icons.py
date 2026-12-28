from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "extension" / "icons"
OUT.mkdir(parents=True, exist_ok=True)


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def make_icon(size: int) -> Image.Image:
    s = 512
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    grad = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    px = grad.load()
    start, end = (77, 150, 255), (106, 79, 240)
    for y in range(s):
        for x in range(s):
            t = max(0.0, min(1.0, (x * 0.55 + y * 0.45) / s))
            px[x, y] = (*lerp(start, end, t), 255)
    mask = Image.new("L", (s, s), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle((24, 24, s - 24, s - 24), radius=126, fill=255)
    img.paste(grad, (0, 0), mask)

    # Subtle highlight in the upper-left corner.
    overlay = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    od.ellipse((-110, -160, 330, 260), fill=(255, 255, 255, 26))
    img = Image.alpha_composite(img, Image.composite(overlay, Image.new("RGBA", (s, s), (0, 0, 0, 0)), mask))

    # White bolt with a soft shadow.
    bolt = [(294, 62), (116, 292), (226, 292), (188, 450), (406, 210), (278, 210)]
    shadow = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.polygon([(x + 3, y + 12) for x, y in bolt], fill=(24, 37, 120, 72))
    from PIL import ImageFilter
    shadow = shadow.filter(ImageFilter.GaussianBlur(12))
    img = Image.alpha_composite(img, shadow)
    d = ImageDraw.Draw(img)
    d.polygon(bolt, fill=(255, 255, 255, 255))
    return img.resize((size, size), Image.Resampling.LANCZOS)


def main():
    for size in (16, 32, 48, 128):
        make_icon(size).save(OUT / f"icon{size}.png")
        print("wrote", OUT / f"icon{size}.png")


if __name__ == "__main__":
    main()
