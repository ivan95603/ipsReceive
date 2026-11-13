#!/usr/bin/env python3
"""Generate a QR-code-style icon for the F-Droid repository.

Runs inside the builder container (Pillow is installed with fdroidserver).
Outputs /build/icon.png, which fdroidserver copies into the repo.
"""
from PIL import Image, ImageDraw
import random

SIZE = 512
N = 21                      # 21x21 module grid (like a version-1 QR code)
CELL = SIZE // N
BG = (23, 67, 146, 255)     # deep blue
FG = (255, 255, 255, 255)   # white
R = 96                      # corner radius

img = Image.new("RGBA", (SIZE, SIZE), BG)
d = ImageDraw.Draw(img)
rng = random.Random(42)


def finder(r0, c0):
    d.rectangle([c0 * CELL, r0 * CELL, (c0 + 7) * CELL - 1, (r0 + 7) * CELL - 1], fill=FG)
    d.rectangle([(c0 + 1) * CELL, (r0 + 1) * CELL, (c0 + 6) * CELL - 1, (r0 + 6) * CELL - 1], fill=BG)
    d.rectangle([(c0 + 2) * CELL, (r0 + 2) * CELL, (c0 + 5) * CELL - 1, (r0 + 5) * CELL - 1], fill=FG)


# Reserve the three finder patterns + separators and the timing-pattern rows.
reserved = set()
for r0, c0 in [(0, 0), (0, 14), (14, 0)]:
    for r in range(r0, r0 + 8):
        for c in range(c0, c0 + 8):
            reserved.add((r, c))
for i in range(N):
    reserved.add((6, i))
    reserved.add((i, 6))

for r in range(N):
    for c in range(N):
        if (r, c) in reserved:
            continue
        if rng.random() < 0.5:
            d.rectangle([c * CELL, r * CELL, (c + 1) * CELL - 1, (r + 1) * CELL - 1], fill=FG)

# Timing patterns (alternating modules between the finder patterns).
for i in range(8, N - 8):
    color = FG if i % 2 == 0 else BG
    d.rectangle([i * CELL, 6 * CELL, (i + 1) * CELL - 1, 7 * CELL - 1], fill=color)
    d.rectangle([6 * CELL, i * CELL, 7 * CELL - 1, (i + 1) * CELL - 1], fill=color)

finder(0, 0)
finder(0, 14)
finder(14, 0)

# Rounded corners.
mask = Image.new("L", (SIZE, SIZE), 0)
md = ImageDraw.Draw(mask)
md.rounded_rectangle([0, 0, SIZE - 1, SIZE - 1], radius=R, fill=255)
out = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
out.paste(img, (0, 0), mask)
out.save("/build/icon.png")
print("wrote /build/icon.png")
