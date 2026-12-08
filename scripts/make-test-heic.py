#!/usr/bin/env python3
"""Makes the HEIC test pictures in test/heic/ from colours drawn here, laid out as a phone lays them out (a grid of tiles).

Needs ffmpeg with libx265 on the developer's computer. Neither ships with the app. Run: python3 scripts/make-test-heic.py
Each picture is four blocks: red top left, green top right, blue bottom left, white bottom right.
"""
import struct
import subprocess
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "test" / "heic"
COLOURS = {(0, 0): (220, 30, 30), (1, 0): (30, 180, 30), (0, 1): (30, 30, 220), (1, 1): (240, 240, 240)}


def encode(rgb, w, h):
    """One HEVC key frame: (parameter sets, picture data with 4-byte lengths)."""
    stream = subprocess.run(
        ["ffmpeg", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-i", "-",
         "-vf", "scale=out_color_matrix=bt601:out_range=pc,format=yuv420p", "-frames:v", "1", "-c:v", "libx265",
         "-x265-params", "log-level=none:range=full:colormatrix=smpte170m:colorprim=bt709:transfer=iec61966-2-1:info=0",
         "-f", "hevc", "-"], input=rgb, capture_output=True, check=True).stdout
    nals = [n.rstrip(b"\0") for n in stream.split(b"\0\0\1")[1:]]
    sets = {kind: n for n in nals for kind in [(n[0] >> 1) & 63] if kind in (32, 33, 34)}
    data = b"".join(struct.pack(">I", len(n)) + n for n in nals if ((n[0] >> 1) & 63) < 32)
    return sets, data


def hvcc(sets):
    sps = sets[33].replace(b"\0\0\3", b"\0\0")
    out = bytes([1]) + sps[3:15] + bytes([0xF0, 0, 0xFC, 0xFD, 0xF8, 0xF8, 0, 0, 0x0F, 3])
    for kind in (32, 33, 34):
        out += bytes([0x80 | kind]) + struct.pack(">HH", 1, len(sets[kind])) + sets[kind]
    return out


def box(kind, *parts):
    body = b"".join(parts)
    return struct.pack(">I", len(body) + 8) + kind.encode() + body


def full(kind, version, flags, *parts):
    return box(kind, struct.pack(">I", (version << 24) | flags), *parts)


def heic(name, width, height, tile_w, tile_h, rotate=0, icc=None):
    columns, rows = -(-width // tile_w), -(-height // tile_h)
    tiles = []
    sets = None
    for row in range(rows):
        for column in range(columns):
            rgb = bytearray()
            for y in range(row * tile_h, (row + 1) * tile_h):
                for x in range(column * tile_w, (column + 1) * tile_w):
                    rgb += bytes(COLOURS[(int(x >= width // 2), int(y >= height // 2))])
            sets, data = encode(bytes(rgb), tile_w, tile_h)
            tiles.append(data)
    grid = columns * rows > 1
    ids = list(range(2, 2 + len(tiles))) if grid else [1]

    colour = box("colr", b"prof", icc) if icc else box("colr", b"nclx", struct.pack(">HHHB", 1, 13, 6, 0x80))
    properties = [box("hvcC", hvcc(sets)), full("ispe", 0, 0, struct.pack(">II", tile_w, tile_h)), colour,
                  full("ispe", 0, 0, struct.pack(">II", width, height)), box("irot", bytes([rotate]))]
    # Which properties each item has, by number from 1. The top bit marks one a reader must understand.
    on_picture = [0x80 | 5] if rotate else []
    if grid:
        associations = {1: [4, 3] + on_picture, **{i: [0x80 | 1, 2, 3] for i in ids}}
    else:
        associations = {1: [0x80 | 1, 2, 3] + on_picture}
    ipma = struct.pack(">I", len(associations)) + b"".join(
        struct.pack(">HB", item, len(a)) + bytes(a) for item, a in sorted(associations.items()))

    def infe(item, kind, hidden):
        return full("infe", 2, int(hidden), struct.pack(">HH", item, 0), kind.encode(), b"\0")

    entries = ([infe(1, "grid", False)] if grid else []) + [infe(i, "hvc1", grid) for i in ids]
    descriptor = struct.pack(">BBBBHH", 0, 0, rows - 1, columns - 1, width, height)

    def meta(first_offset):
        where = []
        if grid:
            where.append(struct.pack(">HHHHII", 1, 1, 0, 1, 0, len(descriptor)))   # in idat
        offset = first_offset
        for item, data in zip(ids, tiles):
            where.append(struct.pack(">HHHHII", item, 0, 0, 1, offset, len(data)))  # in the file
            offset += len(data)
        parts = [full("hdlr", 0, 0, bytes(4), b"pict", bytes(12), b"\0"), full("pitm", 0, 0, struct.pack(">H", 1)),
                 full("iloc", 1, 0, bytes([0x44, 0]), struct.pack(">H", len(where)), *where),
                 full("iinf", 0, 0, struct.pack(">H", len(entries)), *entries)]
        if grid:
            parts.append(full("iref", 0, 0, box("dimg", struct.pack(">HH", 1, len(ids)), *[struct.pack(">H", i) for i in ids])))
        parts.append(box("iprp", box("ipco", *properties), full("ipma", 0, 0, ipma)))
        if grid:
            parts.append(box("idat", descriptor))
        return full("meta", 0, 0, *parts)

    ftyp = box("ftyp", b"heic", bytes(4), b"mif1", b"heic")
    start = len(ftyp) + len(meta(0)) + 8
    OUT.joinpath(name).write_bytes(ftyp + meta(start) + box("mdat", *tiles))


def profile(description, swap):
    """A small colour profile of our own: sRGB's three colours and gamma, with red and green exchanged if asked."""
    def xyz(*v):
        return b"XYZ " + bytes(4) + struct.pack(">3i", *[round(x * 65536) for x in v])
    red, green, blue = (0.4361, 0.2225, 0.0139), (0.3851, 0.7169, 0.0971), (0.1431, 0.0606, 0.7141)
    if swap:
        red, green = green, red
    curve = b"curv" + bytes(4) + struct.pack(">IH", 1, round(2.2 * 256))
    text = description.encode()
    desc = b"desc" + bytes(4) + struct.pack(">I", len(text) + 1) + text + b"\0" + bytes(4 + 4 + 2 + 1 + 67)
    tags = [(b"desc", desc), (b"cprt", b"text" + bytes(4) + b"Ours\0"), (b"wtpt", xyz(0.9642, 1.0, 0.8249)),
            (b"rXYZ", xyz(*red)), (b"gXYZ", xyz(*green)), (b"bXYZ", xyz(*blue)),
            (b"rTRC", curve), (b"gTRC", curve), (b"bTRC", curve)]
    table, data = struct.pack(">I", len(tags)), b""
    start = 128 + 4 + 12 * len(tags)
    for signature, body in tags:
        table += signature + struct.pack(">II", start + len(data), len(body))
        data += body + bytes(-len(body) % 4)
    size = start + len(data)
    header = struct.pack(">I4sI4s4s4s", size, bytes(4), 0x02400000, b"mntr", b"RGB ", b"XYZ ") + bytes(12) + b"acsp"
    header += bytes(28) + struct.pack(">3i", 63190, 65536, 54061)
    return header + bytes(128 - len(header)) + table + data


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    heic("grid.heic", 480, 400, 256, 256)
    heic("single.heic", 320, 256, 320, 256)
    heic("turned.heic", 480, 400, 256, 256, rotate=1)          # a quarter turn anticlockwise
    heic("display-p3.heic", 480, 400, 256, 256, icc=profile("Display P3", False))
    heic("swapped-profile.heic", 480, 400, 256, 256, icc=profile("Red and green exchanged", True))
