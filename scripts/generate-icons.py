#!/usr/bin/env python3
"""Generate simple PNG PWA icons without third-party image libraries."""

from __future__ import annotations

import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "static" / "icons"


def chunk(tag: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def write_png(path: Path, size: int, pixels: list[tuple[int, int, int, int]]) -> None:
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            raw.extend(pixels[y * size + x])
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(bytes(raw), 9))
    png += chunk(b"IEND", b"")
    path.write_bytes(png)


def lerp(a: int, b: int, t: float) -> int:
    return int(a + (b - a) * t)


def draw_icon(size: int) -> list[tuple[int, int, int, int]]:
    pixels: list[tuple[int, int, int, int]] = []
    radius = size * 0.22
    for y in range(size):
        for x in range(size):
            # Rounded square mask
            dx = min(x, size - 1 - x)
            dy = min(y, size - 1 - y)
            inside = True
            if dx < radius and dy < radius:
                inside = (radius - dx) ** 2 + (radius - dy) ** 2 <= radius**2
            if not inside:
                pixels.append((0, 0, 0, 0))
                continue

            t = y / max(size - 1, 1)
            r = lerp(18, 12, t)
            g = lerp(42, 78, t)
            b = lerp(66, 92, t)

            # Stylized "T" mark
            cx, cy = size / 2, size / 2
            bar_top = abs(y - size * 0.32) < size * 0.055 and abs(x - cx) < size * 0.28
            stem = abs(x - cx) < size * 0.07 and size * 0.32 <= y <= size * 0.74
            if bar_top or stem:
                pixels.append((244, 239, 228, 255))
            else:
                pixels.append((r, g, b, 255))
    return pixels


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for size in (180, 192, 512):
        write_png(OUT / f"icon-{size}.png", size, draw_icon(size))
    write_png(ROOT / "static" / "apple-touch-icon.png", 180, draw_icon(180))
    write_png(ROOT / "static" / "favicon.png", 192, draw_icon(192))


if __name__ == "__main__":
    main()
