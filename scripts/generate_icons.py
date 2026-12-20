"""Generate original EchoCoach PWA icons.

Run from the project root:
    python scripts/generate_icons.py

The mark is original: a lime speech bubble with three sound bars and a warm
recording dot, drawn on a deep forest gradient. No third-party logo is used.
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / "static" / "icons"

FOREST_TOP = (25, 50, 42)
FOREST_BOTTOM = (8, 23, 20)
LIME = (215, 251, 101)
CREAM = (255, 249, 233)
CORAL = (255, 142, 110)
INK = (15, 36, 30)


def _gradient(size: int) -> Image.Image:
    image = Image.new("RGB", (size, size), FOREST_BOTTOM)
    pixels = image.load()
    for y in range(size):
        t = y / max(1, size - 1)
        r = round(FOREST_TOP[0] * (1 - t) + FOREST_BOTTOM[0] * t)
        g = round(FOREST_TOP[1] * (1 - t) + FOREST_BOTTOM[1] * t)
        b = round(FOREST_TOP[2] * (1 - t) + FOREST_BOTTOM[2] * t)
        for x in range(size):
            pixels[x, y] = (r, g, b)
    return image


def _scaled_box(
    box: tuple[float, float, float, float], factor: float, center: float
) -> tuple[int, int, int, int]:
    """Scale a box around the canvas centre."""
    return tuple(  # type: ignore[return-value]
        round((value - 512.0) * factor + center)
        for i, value in enumerate(box)
    )


def _make_icon(size: int, *, safe_scale: float = 1.0) -> Image.Image:
    # Draw at 2048 and downsample for smooth edges, including the small favicon.
    render = 2048
    factor = render / 1024
    image = _gradient(render).convert("RGBA")
    overlay = Image.new("RGBA", (render, render), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    # Soft halo behind the bubble adds depth without needing a bitmap texture.
    halo_box = _scaled_box((140, 130, 900, 900), factor * safe_scale, render / 2)
    draw.ellipse(halo_box, fill=(127, 179, 111, 26))

    def sbox(box: tuple[float, float, float, float]) -> tuple[int, int, int, int]:
        return _scaled_box(box, factor * safe_scale, render / 2)

    # Speech bubble + tail.
    bubble = sbox((238, 256, 786, 704))
    radius = round(138 * factor * safe_scale)
    draw.rounded_rectangle(bubble, radius=radius, fill=LIME + (255,))
    # Tail points are scaled around the centre like all other geometry.
    raw_tail = [(322, 650), (322, 788), (492, 659)]
    tail = [
        (
            round((x - 512) * factor * safe_scale + render / 2),
            round((y - 512) * factor * safe_scale + render / 2),
        )
        for x, y in raw_tail
    ]
    draw.polygon(tail, fill=LIME + (255,))
    # Re-cover the seam between the rounded rectangle and the tail.
    draw.rounded_rectangle(sbox((322, 606, 520, 690)), radius=round(40 * factor * safe_scale), fill=LIME + (255,))

    # Three sound bars: an E-like rhythm that reads at 32 px.
    bars = [
        (418, 474, 460, 600, 21),
        (491, 378, 533, 600, 21),
        (564, 434, 606, 600, 21),
    ]
    for left, top, right, bottom, r in bars:
        draw.rounded_rectangle(
            sbox((left, top, right, bottom)),
            radius=round(r * factor * safe_scale),
            fill=INK + (255,),
        )

    # Warm coral "record" dot: a subtle nod to speaking practice.
    dot = sbox((704, 300, 780, 376))
    draw.ellipse(dot, fill=CORAL + (255,))

    image = Image.alpha_composite(image, overlay).convert("RGB")
    return image.resize((size, size), Image.Resampling.LANCZOS)


def main() -> None:
    ICONS.mkdir(parents=True, exist_ok=True)
    _make_icon(512).save(ICONS / "icon-512.png", optimize=True)
    _make_icon(192).save(ICONS / "icon-192.png", optimize=True)
    _make_icon(180).save(ICONS / "apple-touch-icon.png", optimize=True)
    _make_icon(32).save(ICONS / "favicon-32.png", optimize=True)
    _make_icon(512, safe_scale=0.80).save(ICONS / "icon-maskable-512.png", optimize=True)
    print(f"Generated icons in {ICONS}")


if __name__ == "__main__":
    main()
