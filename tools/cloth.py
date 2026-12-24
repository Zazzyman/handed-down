"""Weaves the book cloth, a small see-through tile laid over the cover color: python tools/cloth.py"""
import math
import pathlib
import random
import struct
import zlib

OUT = pathlib.Path(__file__).resolve().parent.parent / "css" / "cloth.png"
SIZE, THREAD = 336, 4  # drawn at half size, so a thread is two points wide
LEVELS = 15


def smooth(n, spread, rnd):
    """Random thickness along a thread that joins up with itself at the ends."""
    v = [rnd.gauss(0, 1) for _ in range(n)]
    out = [sum(v[(i + d) % n] * math.exp(-(d / spread) ** 2) for d in range(-3 * spread, 3 * spread + 1)) for i in range(n)]
    top = max(map(abs, out))
    return [x / top for x in out]


def main():
    rnd = random.Random(1225)
    n = SIZE // THREAD
    warp = [rnd.gauss(0, 0.5) for _ in range(n)]
    weft = [rnd.gauss(0, 0.5) for _ in range(n)]
    warp_slub = [smooth(SIZE, 9, rnd) for _ in range(n)]
    weft_slub = [smooth(SIZE, 9, rnd) for _ in range(n)]
    rows = []
    for y in range(SIZE):
        row = []
        for x in range(SIZE):
            i, j = x // THREAD, y // THREAD
            u, v = (x % THREAD + 0.5) / THREAD, (y % THREAD + 0.5) / THREAD
            if (i + j) % 2:  # the upright thread is on top here
                light = math.sin(math.pi * u) * 1.15 + math.sin(math.pi * v) * 0.45 - 1.02 + warp[i] * 0.42 + warp_slub[i][y] * 0.36
            else:
                light = math.sin(math.pi * v) * 1.15 + math.sin(math.pi * u) * 0.45 - 1.16 + weft[j] * 0.42 + weft_slub[j][x] * 0.36
            light += rnd.gauss(0, 0.12)
            row.append(max(0, min(LEVELS - 1, round((light + 1.25) / 2.5 * (LEVELS - 1)))))
        rows.append(row)
    # Dark levels are see-through black, light levels are see-through white.
    mid = (LEVELS - 1) / 2
    rgb = b"".join((b"\0\0\0" if k < mid else b"\xff\xff\xff") for k in range(LEVELS)) + b"\0\0\0"
    alpha = bytes(round(abs(k - mid) / mid * (92 if k < mid else 58)) for k in range(LEVELS)) + b"\0"
    raw = b"".join(b"\0" + bytes((r[x] << 4) | r[x + 1] for x in range(0, SIZE, 2)) for r in rows)
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))  # noqa: E731
    OUT.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", SIZE, SIZE, 4, 3, 0, 0, 0)) + chunk(b"PLTE", rgb) + chunk(b"tRNS", alpha)
                    + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))
    print(OUT.name, OUT.stat().st_size, "bytes")


main()
