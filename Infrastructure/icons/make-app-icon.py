#!/usr/bin/env python3
"""Draws the IPS Primi app icon and writes every launcher asset.

The mark is a gold coin circled by two white transfer arrows — money moving
from one account to another — on the app's indigo → violet gradient.

Run from anywhere (needs Pillow):

    python3 Infrastructure/icons/make-app-icon.py

Outputs:
  ios/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png
  android/app/src/main/res/mipmap-*/ic_launcher.png             (legacy, rounded)
  android/app/src/main/res/mipmap-*/ic_launcher_round.png       (legacy, circle)
  android/app/src/main/res/mipmap-*/ic_launcher_background.png  (adaptive icon)
  android/app/src/main/res/mipmap-*/ic_launcher_foreground.png  (adaptive icon)
  android/app/src/main/res/mipmap-*/ic_launcher_monochrome.png  (themed icons)
"""
import math
import os

from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
IOS_ICON = os.path.join(ROOT, "ios/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png")
ANDROID_RES = os.path.join(ROOT, "android/app/src/main/res")

# Geometry as fractions of the canvas: the arrows reach 0.320, which stays
# inside both the iOS corner mask and the 66dp adaptive-icon safe zone.
ARC_RADIUS = 0.285
ARC_WIDTH = 0.070
COIN_RADIUS = 0.148
SAFE_FRACTION = 66 / 108

GRADIENT_STOPS = [
    (0.00, (67, 56, 202)),    # indigo-700
    (0.55, (109, 40, 217)),   # violet-700
    (1.00, (168, 85, 247)),   # purple-500
]
GOLD_INNER = (254, 240, 199)
GOLD_OUTER = (245, 158, 11)
INK = (30, 27, 75)
WHITE = (255, 255, 255)


def lerp(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def gradient_at(t):
    t = min(max(t, 0.0), 1.0)
    for index in range(len(GRADIENT_STOPS) - 1):
        start_t, start = GRADIENT_STOPS[index]
        end_t, end = GRADIENT_STOPS[index + 1]
        if t <= end_t or index == len(GRADIENT_STOPS) - 2:
            span = end_t - start_t
            local = 0.0 if span == 0 else (t - start_t) / span
            return lerp(start, end, min(max(local, 0.0), 1.0))
    return GRADIENT_STOPS[-1][1]


def diagonal_gradient(size):
    """Diagonal indigo → violet gradient, drawn small and scaled up smoothly."""
    samples = 256
    small = Image.new("RGB", (samples, samples))
    pixels = small.load()
    for y in range(samples):
        for x in range(samples):
            pixels[x, y] = gradient_at((x + y) / (2 * (samples - 1)))
    return small.resize((size, size), Image.LANCZOS)


def radial_mask(size, cx, cy, radius, peak):
    """Soft round alpha mask; cx, cy and radius are normalised to the canvas."""
    samples = 160
    small = Image.new("L", (samples, samples), 0)
    pixels = small.load()
    for y in range(samples):
        for x in range(samples):
            distance = math.hypot((x + 0.5) / samples - cx, (y + 0.5) / samples - cy)
            falloff = max(0.0, 1.0 - distance / radius)
            pixels[x, y] = round(peak * falloff * falloff)
    return small.resize((size, size), Image.LANCZOS)


def vignette_mask(size):
    samples = 160
    small = Image.new("L", (samples, samples), 0)
    pixels = small.load()
    for y in range(samples):
        for x in range(samples):
            distance = math.hypot((x + 0.5) / samples - 0.5, (y + 0.5) / samples - 0.5)
            pixels[x, y] = min(255, round(560 * max(0.0, distance - 0.36) ** 1.7))
    return small.resize((size, size), Image.LANCZOS)


def background(size):
    layer = diagonal_gradient(size).convert("RGBA")

    glow = Image.new("RGBA", (size, size), (255, 255, 255, 0))
    glow.putalpha(radial_mask(size, 0.30, 0.24, 0.62, 48))
    layer = Image.alpha_composite(layer, glow)

    shade = Image.new("RGBA", (size, size), INK + (0,))
    shade.putalpha(vignette_mask(size))
    return Image.alpha_composite(layer, shade)


def stamp_arc(draw, size, start_deg, end_deg, radius, width, colour, steps=320):
    """Draws the arc as overlapping round stamps so it stays perfectly smooth."""
    centre = size / 2
    half = width / 2
    for index in range(steps + 1):
        angle = math.radians(start_deg + (end_deg - start_deg) * index / steps)
        x = centre + radius * math.cos(angle)
        y = centre + radius * math.sin(angle)
        draw.ellipse([x - half, y - half, x + half, y + half], fill=colour)


def draw_arrows(size, solid=None):
    colour = WHITE + (255,) if solid is None else solid
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    centre = size / 2
    radius = ARC_RADIUS * size
    width = round(ARC_WIDTH * size)
    head_length = width * 1.30
    head_half = width * 0.78

    # Two crescents circling the coin the same way: the top one flows right,
    # the bottom one left. Gaps at 3 and 9 o'clock keep the flow readable.
    for start_deg, end_deg in ((-166, -30), (14, 150)):
        stamp_arc(draw, size, start_deg, end_deg, radius, width, colour)

        angle = math.radians(end_deg)
        base = (centre + radius * math.cos(angle), centre + radius * math.sin(angle))
        direction = (-math.sin(angle), math.cos(angle))
        normal = (-direction[1], direction[0])
        apex = (base[0] + direction[0] * head_length, base[1] + direction[1] * head_length)
        draw.polygon(
            [
                apex,
                (base[0] + normal[0] * head_half, base[1] + normal[1] * head_half),
                (base[0] - normal[0] * head_half, base[1] - normal[1] * head_half),
            ],
            fill=colour,
        )

    return layer


def draw_coin(size, solid=None):
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    centre = size / 2
    radius = COIN_RADIUS * size

    if solid is not None:
        draw.ellipse(
            [centre - radius, centre - radius, centre + radius, centre + radius],
            fill=solid,
        )
        return layer

    steps = 160
    for step in range(steps, 0, -1):
        t = step / steps
        colour = lerp(GOLD_OUTER, GOLD_INNER, t ** 1.35)
        spread = radius * t
        draw.ellipse(
            [centre - spread, centre - spread, centre + spread, centre + spread],
            fill=colour + (255,),
        )

    highlight = Image.new("RGBA", (size, size), (255, 255, 255, 0))
    ImageDraw.Draw(highlight).ellipse(
        [centre - radius * 0.95, centre - radius * 1.10,
         centre + radius * 0.30, centre + radius * 0.20],
        fill=(255, 255, 255, 78),
    )
    layer = Image.alpha_composite(
        layer, highlight.filter(ImageFilter.GaussianBlur(radius * 0.16)))

    rim = radius * 0.78
    ring = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(ring).ellipse(
        [centre - rim, centre - rim, centre + rim, centre + rim],
        outline=(255, 255, 255, 90),
        width=max(1, round(size * 0.009)),
    )
    return Image.alpha_composite(layer, ring)


def motif(size, solid=None):
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    layer = Image.alpha_composite(layer, draw_arrows(size, solid))
    return Image.alpha_composite(layer, draw_coin(size, solid))


def with_shadow(size, layer):
    alpha = layer.getchannel("A").filter(ImageFilter.GaussianBlur(size * 0.018))
    shadow = Image.new("RGBA", (size, size), INK + (0,))
    shadow.putalpha(alpha.point(lambda value: int(value * 0.45)))

    shifted = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    shifted.paste(shadow, (0, round(size * 0.012)))
    return Image.alpha_composite(shifted, layer)


def rounded_mask(size, radius):
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    return mask


def circular_mask(size):
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, size - 1, size - 1], fill=255)
    return mask


def full_icon(size, corner_radius=None, circle=False):
    """Gradient background plus the shadowed coin-and-arrows mark."""
    layer = background(size)
    layer = Image.alpha_composite(layer, with_shadow(size, motif(size)))

    if circle:
        mask = circular_mask(size)
    elif corner_radius is not None:
        mask = rounded_mask(size, round(size * corner_radius))
    else:
        return layer

    result = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    result.paste(layer, (0, 0), mask)
    return result


def adaptive_layer(size, solid=None):
    """Motif on a transparent canvas, scaled into the 66dp adaptive safe zone."""
    scale = (SAFE_FRACTION / 2) / (ARC_RADIUS + ARC_WIDTH / 2)
    inner = round(size * scale)
    scaled = motif(inner, solid).resize((inner, inner), Image.LANCZOS)

    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    offset = (size - inner) // 2
    layer.paste(scaled, (offset, offset), scaled)
    return layer


def downsample(layer, size):
    return layer.resize((size, size), Image.LANCZOS)


LEGACY_SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
ADAPTIVE_SIZES = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}
SUPERSAMPLE = 4


def main():
    os.makedirs(os.path.dirname(IOS_ICON), exist_ok=True)

    # iOS applies its own corner mask, so the 1024 master is full bleed and opaque.
    master = downsample(full_icon(1024 * SUPERSAMPLE), 1024)
    master.convert("RGB").save(IOS_ICON, optimize=True)
    print("wrote", os.path.relpath(IOS_ICON, ROOT))

    for density, pixels in LEGACY_SIZES.items():
        folder = os.path.join(ANDROID_RES, f"mipmap-{density}")
        os.makedirs(folder, exist_ok=True)
        downsample(
            full_icon(pixels * SUPERSAMPLE, corner_radius=0.22), pixels
        ).save(os.path.join(folder, "ic_launcher.png"), optimize=True)
        downsample(
            full_icon(pixels * SUPERSAMPLE, circle=True), pixels
        ).save(os.path.join(folder, "ic_launcher_round.png"), optimize=True)

    for density, pixels in ADAPTIVE_SIZES.items():
        folder = os.path.join(ANDROID_RES, f"mipmap-{density}")
        os.makedirs(folder, exist_ok=True)
        downsample(background(pixels * SUPERSAMPLE), pixels).save(
            os.path.join(folder, "ic_launcher_background.png"), optimize=True)
        downsample(
            adaptive_layer(pixels * SUPERSAMPLE), pixels
        ).save(os.path.join(folder, "ic_launcher_foreground.png"), optimize=True)
        downsample(
            adaptive_layer(pixels * SUPERSAMPLE, solid=WHITE + (255,)), pixels
        ).save(os.path.join(folder, "ic_launcher_monochrome.png"), optimize=True)

    print("wrote Android mipmaps under", os.path.relpath(ANDROID_RES, ROOT))


if __name__ == "__main__":
    main()
