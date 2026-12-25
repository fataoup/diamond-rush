#!/usr/bin/env python3
"""Generate crisp retro pixel-art red diamond icons (.png, .ico, .icns) with zero external deps."""
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD_DIR = os.path.join(ROOT, "build")
os.makedirs(BUILD_DIR, exist_ok=True)


def encode_png(width: int, height: int, rgba: bytes) -> bytes:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        raw.extend(rgba[y * stride : (y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")


def render_icon(size: int) -> bytes:
    """Render a 32x32 pixel-art emblem upscaled crisply to `size`x`size`."""
    grid_n = 32
    pixels = [[(0, 0, 0, 0) for _ in range(grid_n)] for _ in range(grid_n)]

    for y in range(grid_n):
        for x in range(grid_n):
            dx = abs(x - 15.5)
            dy = abs(y - 15.5)
            in_badge = (dx <= 14.5 and dy <= 14.5) and not (dx > 11.5 and dy > 11.5 and (dx - 11.5) ** 2 + (dy - 11.5) ** 2 > 9.5)
            if not in_badge:
                continue

            border = dx > 13.0 or dy > 13.0 or (dx > 10.5 and dy > 10.5 and (dx - 10.5) ** 2 + (dy - 10.5) ** 2 > 8.5)
            if border:
                shade = 1.0 if y < 16 else 0.78
                pixels[y][x] = (int(235 * shade), int(186 * shade), int(62 * shade), 255)
                continue

            dist = ((x - 15.5) ** 2 + (y - 15.5) ** 2) ** 0.5
            bg_r = max(14, int(44 - dist * 1.4))
            bg_g = max(16, int(36 - dist * 1.1))
            bg_b = max(28, int(68 - dist * 1.6))
            pixels[y][x] = (bg_r, bg_g, bg_b, 255)

            in_gem = False
            if 5 <= y <= 11:
                half_w = 5.5 + (y - 5) * 0.9
                if abs(x - 15.5) <= half_w:
                    in_gem = True
            elif 12 <= y <= 26:
                half_w = 10.8 * (1.0 - (y - 11.5) / 15.2)
                if abs(x - 15.5) <= half_w:
                    in_gem = True

            if in_gem:
                if (
                    y == 5
                    or (5 < y <= 11 and abs(x - 15.5) >= (5.5 + (y - 5) * 0.9 - 1.0))
                    or (12 <= y <= 26 and abs(x - 15.5) >= (10.8 * (1.0 - (y - 11.5) / 15.2) - 1.1))
                ):
                    pixels[y][x] = (120, 12, 34, 255)
                elif y <= 11:
                    if x < 12:
                        pixels[y][x] = (255, 118, 138, 255)
                    elif x <= 19:
                        pixels[y][x] = (255, 58, 92, 255)
                    else:
                        pixels[y][x] = (212, 26, 62, 255)
                else:
                    if x < 13:
                        pixels[y][x] = (232, 38, 74, 255)
                    elif x <= 18:
                        pixels[y][x] = (204, 18, 56, 255)
                    else:
                        pixels[y][x] = (156, 12, 42, 255)

                if (x, y) in [(11, 8), (12, 8), (11, 9), (14, 7), (15, 7)]:
                    pixels[y][x] = (255, 240, 244, 255)

            if (x, y) in [(7, 7), (25, 22)]:
                pixels[y][x] = (255, 232, 140, 255)

    out = bytearray(size * size * 4)
    for y in range(size):
        sy = (y * grid_n) // size
        row_off = y * size * 4
        for x in range(size):
            sx = (x * grid_n) // size
            r, g, b, a = pixels[sy][sx]
            i = row_off + x * 4
            out[i] = r
            out[i + 1] = g
            out[i + 2] = b
            out[i + 3] = a
    return bytes(out)


def write_ico(path: str, sizes=(16, 32, 48, 64, 128, 256)) -> None:
    images = [(s, encode_png(s, s, render_icon(s))) for s in sizes]
    header = struct.pack("<HHH", 0, 1, len(images))
    entries = bytearray()
    offset = 6 + 16 * len(images)
    body = bytearray()
    for s, data in images:
        dim = 0 if s >= 256 else s
        entries.extend(struct.pack("<BBBBHHII", dim, dim, 0, 0, 1, 32, len(data), offset))
        body.extend(data)
        offset += len(data)
    with open(path, "wb") as f:
        f.write(header + entries + body)


def write_icns(path: str) -> None:
    """Write a standard macOS ICNS container using PNG icon types (ic07..ic10)."""
    chunks = bytearray()
    for tag, sz in [(b"ic07", 128), (b"ic08", 256), (b"ic09", 512), (b"ic10", 1024)]:
        png = encode_png(sz, sz, render_icon(sz))
        chunks.extend(tag + struct.pack(">I", len(png) + 8) + png)
    total = 8 + len(chunks)
    with open(path, "wb") as f:
        f.write(b"icns" + struct.pack(">I", total) + chunks)


if __name__ == "__main__":
    with open(os.path.join(BUILD_DIR, "icon.png"), "wb") as f:
        f.write(encode_png(512, 512, render_icon(512)))
    write_ico(os.path.join(BUILD_DIR, "icon.ico"))
    write_icns(os.path.join(BUILD_DIR, "icon.icns"))
    print("Generated icon.png, icon.ico, icon.icns in", BUILD_DIR)
