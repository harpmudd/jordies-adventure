"""Writes the home-screen icons (an acorn-capped face) with the standard library only."""
import struct, zlib, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent


def pixel(x, y):
    def oval(cx, cy, rx, ry):
        return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
    if oval(.42, .60, .035, .055) or oval(.58, .60, .035, .055):
        return (43, 26, 20)
    if (oval(.50, .40, .31, .23) and y <= .47) or (abs(x - .5) < .025 and .09 < y < .2):
        return (122, 76, 34) if int((x + y) * 18) % 3 == 0 else (168, 107, 50)
    if oval(.50, .58, .23, .22):
        return (244, 199, 156)
    if y > .76 and abs(x - .5) < (y - .70) * 1.1:
        return (79, 166, 74)
    t = y
    return (int(20 + 27 * t), int(14 + 92 * t), int(34 + 56 * t))


def write(size):
    rows = b''
    for j in range(size):
        rows += b'\0' + bytes(c for i in range(size) for c in pixel((i + .5) / size, (j + .5) / size))
    chunk = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d))
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b'')
    (ROOT / f'icon-{size}.png').write_bytes(png)


for s in (180, 512):
    write(s)

