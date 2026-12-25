"""Dark variants of DSM interface images (PNG and SVG), standard library only.

DSM draws many small interface glyphs (tool buttons, arrows, checkboxes) as
grey PNG or SVG sprites made for a white background. Colored application icons
look fine on dark backgrounds and are left alone. An image counts as a glyph
sprite when nearly all of its visible pixels are neutral grey tones; only then
its neutral pixels are recolored with the same palette as the stylesheet
(dark grey -> light text tone, white -> dark surface), colored pixels stay.
Sprites that show one icon in several states (grey at rest, blue under the
mouse) are recognized by their lines of a single color, see _is_state_sprite();
in sprites that mix the icons of an app, each icon is judged by itself, see
_recolor_sheet(). Free-standing light pictures get lighter greys than
backgrounds do, see _is_picture(); photos, screenshots and QR codes stay as they
are, see _is_artwork().

Runs on Python 3 and 2.7: byte data is indexed as bytearray (numbers on both).
"""

from __future__ import division

import re
import struct
import zlib

PNG_SIG = b"\x89PNG\r\n\x1a\n"
GLYPH_NEUTRAL_SHARE = 0.92  # share of visible pixels that must be grey
LIGHT_GLYPH_LUM = 0.85     # average grey lightness above this: light image
DARK_SURFACE_LUM = 0.5     # opaque images darker than this are dark already
BG_THRESHOLD = 0.96        # glyphs: only near-white pixels act as surface (fills)
SURFACE_THRESHOLD = 0.6    # opaque background images: light greys are surface
CONTROL_THRESHOLD = 0.9    # form control sprites: light fills are surface, borders text
SURFACE_COVERAGE = 0.6     # share of opaque pixels for a background image
STATE_TONE_LUM = 0.6       # state sprites: greys darker than this are recolored
STATE_MAX_PIXELS = 200 * 600  # state sprites are small
PICTURE_MIN_SIZE = 40      # free-standing pictures, see _is_picture()
PICTURE_COVERAGE = 0.9
PICTURE_WHITE = 0.985      # lightness (OKLCH) from which a tone is the surface
PICTURE_DARK = 0.55        # darker tones are lines and text
SHEET_MAX_PIXELS = 256 * 2048  # sprites of a whole app, see _recolor_sheet()
SHEET_COVERAGE = 0.5       # share of opaque pixels, at most
SHEET_MIN_ICONS = 6
SHEET_MAX_ICONS = 400
SHEET_ICON_SIZE = 64       # larger drawings are logos and pictures
MAX_PIXELS = 4096 * 4096   # larger images are left alone


class Unsupported(Exception):
    pass


# --------------------------------------------------------------------------
# PNG decoding / encoding (8 bit, non interlaced; palettes up to 8 bit)
# --------------------------------------------------------------------------


def _chunks(data):
    if not data.startswith(PNG_SIG):
        raise Unsupported("not a png")
    i = 8
    while i + 8 <= len(data):
        length, kind = struct.unpack(">I4s", data[i:i + 8])
        yield kind, data[i + 8:i + 8 + length]
        i += 12 + length


def _inflate(chunks, limit):
    """Decompress at most limit bytes: a small file can unpack to gigabytes."""
    d = zlib.decompressobj()
    raw = d.decompress(b"".join(chunks), limit)
    if d.unconsumed_tail:
        raise Unsupported("image data too large")
    return bytearray(raw)


def _unfilter(raw, width, height, bpp):
    stride = width * bpp
    out = bytearray(height * stride)
    prev = bytearray(stride)
    pos = 0
    for y in range(height):
        ftype = raw[pos]
        row = bytearray(raw[pos + 1:pos + 1 + stride])
        pos += 1 + stride
        if ftype == 1:
            for i in range(bpp, stride):
                row[i] = (row[i] + row[i - bpp]) & 255
        elif ftype == 2:
            row = bytearray((a + b) & 255 for a, b in zip(row, prev))
        elif ftype == 3:
            for i in range(stride):
                left = row[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + ((left + prev[i]) >> 1)) & 255
        elif ftype == 4:
            for i in range(stride):
                a = row[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                row[i] = (row[i] + (a if pa <= pb and pa <= pc else (b if pb <= pc else c))) & 255
        elif ftype != 0:
            raise Unsupported("bad filter")
        out[y * stride:(y + 1) * stride] = row
        prev = row
    return out


ADAM7 = ((0, 0, 8, 8), (4, 0, 8, 8), (0, 4, 4, 8), (2, 0, 4, 4), (0, 2, 2, 4), (1, 0, 2, 2), (0, 1, 1, 2))


def _deinterlace(raw, width, height, bpp):
    out = bytearray(width * height * bpp)
    pos = 0
    for x0, y0, dx, dy in ADAM7:
        pw = (width - x0 + dx - 1) // dx
        ph = (height - y0 + dy - 1) // dy
        if pw <= 0 or ph <= 0:
            continue
        size = ph * (1 + pw * bpp)
        sub = _unfilter(raw[pos:pos + size], pw, ph, bpp)
        pos += size
        for j in range(ph):
            y = y0 + j * dy
            for i in range(pw):
                d = (y * width + x0 + i * dx) * bpp
                s = (j * pw + i) * bpp
                out[d:d + bpp] = sub[s:s + bpp]
    return out


def decode_png(data):
    """Return (width, height, kind, payload).

    kind "palette": payload = (palette rgba list, raw chunks for re-encoding)
    kind "rgba": payload = bytearray of RGBA pixels
    """
    ihdr = None
    idat = []
    plte = trns = None
    chunks = []
    for kind, body in _chunks(data):
        chunks.append((kind, body))
        if kind == b"IHDR":
            ihdr = struct.unpack(">IIBBBBB", body)
        elif kind == b"PLTE":
            plte = bytearray(body)
        elif kind == b"tRNS":
            trns = bytearray(body)
        elif kind == b"IDAT":
            idat.append(body)
    if not ihdr:
        raise Unsupported("no header")
    width, height, depth, ctype, _comp, _filt, interlace = ihdr
    if width * height > MAX_PIXELS:
        raise Unsupported("image too large")
    if ctype == 3:
        if not plte:
            raise Unsupported("no palette")
        pal = []
        for i in range(len(plte) // 3):
            a = trns[i] if trns and i < len(trns) else 255
            pal.append((plte[3 * i], plte[3 * i + 1], plte[3 * i + 2], a))
        return width, height, "palette", (pal, chunks, depth)
    if depth != 8:
        raise Unsupported("bit depth")
    bpp = {0: 1, 2: 3, 4: 2, 6: 4}.get(ctype)
    if not bpp:
        raise Unsupported("color type")
    # Each row has a filter byte; interlaced images have up to 7 passes.
    raw = _inflate(idat, width * height * bpp + 2 * height + 64)
    px = _deinterlace(raw, width, height, bpp) if interlace else _unfilter(raw, width, height, bpp)
    if ctype == 6:
        return width, height, "rgba", px
    rgba = bytearray(width * height * 4)
    if ctype == 2:
        tr = struct.unpack(">HHH", bytes(trns)) if trns and len(trns) == 6 else None
        rgba[0::4], rgba[1::4], rgba[2::4] = px[0::3], px[1::3], px[2::3]
        rgba[3::4] = b"\xff" * (width * height)
        if tr:
            for i in range(width * height):
                if (px[3 * i], px[3 * i + 1], px[3 * i + 2]) == tr:
                    rgba[4 * i + 3] = 0
    elif ctype == 0:
        rgba[0::4] = rgba[1::4] = rgba[2::4] = px
        rgba[3::4] = b"\xff" * (width * height)
    else:  # gray + alpha
        rgba[0::4] = rgba[1::4] = rgba[2::4] = px[0::2]
        rgba[3::4] = px[1::2]
    return width, height, "rgba", rgba


def _chunk(kind, body):
    return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body) & 0xFFFFFFFF)


def encode_rgba(width, height, rgba):
    stride = width * 4
    raw = bytearray()
    for y in range(height):
        raw.append(0)
        raw += rgba[y * stride:(y + 1) * stride]
    return (PNG_SIG + _chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
            + _chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + _chunk(b"IEND", b""))


def encode_palette(chunks, pal):
    out = bytearray(PNG_SIG)
    plte = bytes(bytearray(c for p in pal for c in p[:3]))
    trns = bytes(bytearray(p[3] for p in pal))
    has_trns = any(p[3] != 255 for p in pal)
    for kind, body in chunks:
        if kind == b"PLTE":
            out += _chunk(b"PLTE", plte)
            if has_trns:
                out += _chunk(b"tRNS", trns.rstrip(b"\xff") or b"\xff")
        elif kind == b"tRNS":
            continue
        elif kind in (b"IHDR", b"IDAT", b"IEND"):
            out += _chunk(kind, body)
    return bytes(out)


# --------------------------------------------------------------------------
# Classification and recoloring
# --------------------------------------------------------------------------


_NEUTRAL = {}


def _is_neutral(r, g, b):
    """Grey tones, including the slightly blue greys of DSM (OKLCH chroma)."""
    key = (r, g, b)
    if key not in _NEUTRAL:
        from darkgen import rgb_to_oklch, NEUTRAL_CHROMA
        _NEUTRAL[key] = rgb_to_oklch(r, g, b)[1] < NEUTRAL_CHROMA
    return _NEUTRAL[key]


def _classify(colors, total=None):
    """Decide how to treat an image.

    colors: iterable of (r, g, b, a, weight); total: pixel count (None if
    unknown). Returns None (leave alone), "glyph" (grey icons for white
    backgrounds) or "surface" (opaque light background images).
    """
    visible = neutral = 0
    lum_sum = 0.0
    for r, g, b, a, w in colors:
        if a < 40:
            continue
        visible += w
        if _is_neutral(r, g, b):
            neutral += w
            lum_sum += w * (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    if not visible or neutral / visible < GLYPH_NEUTRAL_SHARE:
        return None
    coverage = visible / total if total else 0.0
    mean = lum_sum / neutral
    if coverage >= SURFACE_COVERAGE and mean < DARK_SURFACE_LUM:
        return None
    if mean < LIGHT_GLYPH_LUM:
        return "surface" if coverage >= SURFACE_COVERAGE else "glyph"
    # Light images: opaque ones are backgrounds, transparent ones are white
    # glyphs made for dark or colored backgrounds and stay as they are.
    return "surface" if coverage >= SURFACE_COVERAGE else None


def _luminance(r, g, b):
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255


def _is_state_sprite(colors, rows, width, height):
    """True for one icon drawn in several states, each in a single color.

    DSM stacks the states: dark grey at rest, blue or white when hovered or
    selected. Colored artwork mixes its colors within a line of pixels; here
    every line (rows for stacked states, columns for states side by side) has
    just one. colors: (r, g, b, a, weight); rows: function that returns the
    pixels line by line as (r, g, b, a).
    """
    if width * height > STATE_MAX_PIXELS:
        return False
    visible = dark = 0
    for r, g, b, a, w in colors:
        if a >= 40:
            visible += w
            if _luminance(r, g, b) < STATE_TONE_LUM and _is_neutral(r, g, b):
                dark += w
    if not dark or visible >= SURFACE_COVERAGE * width * height or dark < 0.15 * visible:
        return False

    def single_tone(lines):
        used = mixed = 0
        for line in lines:
            solid = [p for p in line if p[3] >= 128]
            if not solid:
                continue
            used += 1
            for i in range(3):
                values = [p[i] for p in solid]
                if max(values) - min(values) > 40:
                    mixed += 1
                    break
        return used and mixed <= 0.03 * used

    lines = rows()
    return bool(single_tone(lines) or single_tone(zip(*lines)))


def _icon_boxes(alpha, width, height):
    """Bounding boxes (x0, y0, x1, y1) of the separate drawings of a sprite.

    Pixels belong together when they touch or are one pixel apart (the bars of
    a list icon). alpha: opacity of every pixel, line by line.
    """
    parent = []

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    runs = []      # (y, x0, x1), its set in parent has the same index
    previous = []  # runs of the last two lines
    for y in range(height):
        line = alpha[y * width:(y + 1) * width]
        current = []
        x = 0
        if any(line):
            while x < width:
                if line[x] < 40:
                    x += 1
                    continue
                x0 = x
                while x < width and line[x] >= 40:
                    x += 1
                n = len(parent)
                parent.append(n)
                runs.append((y, x0, x))
                if current and x0 - current[-1][1] <= 1:
                    parent[n] = find(current[-1][2])
                for a, b, m in previous:
                    if a <= x + 1 and b >= x0 - 1:
                        parent[find(m)] = find(n)
                current.append((x0, x, n))
        last = [r for r in previous if runs[r[2]][0] == y - 1]
        previous = last + current
    boxes = {}
    for n, (y, x0, x1) in enumerate(runs):
        k = find(n)
        b = boxes.get(k)
        boxes[k] = (min(b[0], x0), min(b[1], y), max(b[2], x1), max(b[3], y + 1)) if b else (x0, y, x1, y + 1)
    return list(boxes.values())


def _recolor_sheet(px, width, height, transform, least=SHEET_MIN_ICONS):
    """Recolor the dark grey icons of a sprite that mixes them with others.

    DSM packs the icons of an app into one image: grey, blue and white states,
    colored icons, logos. Each drawing is judged by itself; only small ones
    entirely in grey tones, dark at rest, change. Returns True if any did.
    """
    if width * height > SHEET_MAX_PIXELS:
        return False
    alpha = px[3::4]
    visible = sum(1 for a in alpha if a >= 40)
    if not visible or visible > SHEET_COVERAGE * width * height:
        return False
    boxes = _icon_boxes(alpha, width, height)
    if not least <= len(boxes) <= SHEET_MAX_ICONS:
        return False
    recolor = _recolor_fn(transform, "glyph")
    changed = False
    for x0, y0, x1, y1 in boxes:
        if y1 - y0 > SHEET_ICON_SIZE:
            continue
        spots = [i for y in range(y0, y1) for i in range((y * width + x0) * 4, (y * width + x1) * 4, 4) if px[i + 3]]
        solid = [i for i in spots if px[i + 3] >= 128]
        # Wide drawings are joined letters, unless they are solid boxes.
        if x1 - x0 > SHEET_ICON_SIZE and len(spots) > 0.6 * (x1 - x0) * (y1 - y0):
            continue
        if not solid or not all(_is_neutral(px[i], px[i + 1], px[i + 2]) for i in solid):
            continue
        dark = sum(1 for i in solid if _luminance(px[i], px[i + 1], px[i + 2]) < STATE_TONE_LUM)
        if dark < 0.5 * len(solid):
            continue
        for i in spots:
            px[i], px[i + 1], px[i + 2] = recolor(px[i], px[i + 1], px[i + 2], px[i + 3])
        changed = True
    return changed


def _recolor_fn(transform, mode):
    cache = {}
    if mode == "states":
        # Only the resting tone: white is for the blue background of a
        # selected item, light greys are readable already.
        def recolor_states(r, g, b, a):
            key = (r, g, b)
            if key not in cache:
                dark = _luminance(r, g, b) < STATE_TONE_LUM and _is_neutral(r, g, b)
                cache[key] = transform((r, g, b, 1.0), "text")[:3] if dark else key
            return cache[key]
        return recolor_states
    if mode == "picture":
        from darkgen import rgb_to_oklch, oklch_to_rgb

        def recolor_picture(r, g, b, a):
            key = (r, g, b)
            if key not in cache:
                L, C, h = rgb_to_oklch(r, g, b)
                if not _is_neutral(r, g, b):
                    cache[key] = key
                elif L >= PICTURE_WHITE:
                    cache[key] = transform((r, g, b, 1.0), "bg")[:3]
                elif L >= PICTURE_DARK:
                    # Light greys keep their steps, but start well above the
                    # dark surface: a pale plate on white would vanish on it.
                    cache[key] = oklch_to_rgb(0.33 + max(0.0, 0.95 - L), C, h)
                else:
                    cache[key] = transform((r, g, b, 1.0), "text")[:3]
            return cache[key]
        return recolor_picture
    threshold = {"glyph": BG_THRESHOLD, "control": CONTROL_THRESHOLD}.get(mode, SURFACE_THRESHOLD)

    def recolor(r, g, b, a):
        key = (r, g, b)
        if key not in cache:
            if not _is_neutral(r, g, b):
                cache[key] = key
            else:
                lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
                role = "bg" if lum >= threshold else "text"
                cache[key] = transform((r, g, b, 1.0), role)[:3]
        return cache[key]
    return recolor


def _is_picture(corners, colors, width, height):
    """True for a free-standing picture, such as the large icon on empty pages:
    clear corners, unlike a background image. corners: their opacity."""
    if min(width, height) < PICTURE_MIN_SIZE or any(a >= 40 for a in corners):
        return False
    return sum(w for _r, _g, _b, a, w in colors if a >= 40) <= PICTURE_COVERAGE * width * height


def _is_artwork(colors, width, height):
    """True for pictures that need their own colors: photos, screenshots,
    drawings with dark and light parts, and QR codes, which many scanners
    cannot read when they are inverted."""
    if min(width, height) < PICTURE_MIN_SIZE:
        return False
    visible = colored = dark = light = 0
    for r, g, b, a, w in colors:
        if a < 40:
            continue
        visible += w
        if not _is_neutral(r, g, b):
            colored += w
        elif _luminance(r, g, b) < 0.35:
            dark += w
        elif _luminance(r, g, b) > 0.8:
            light += w
    if dark < 0.08 * visible or light < 0.2 * visible:
        return False
    return colored >= 0.02 * visible or (min(dark, light) >= 0.3 * visible and visible >= 0.9 * width * height)


def _palette_rows(payload, width, height):
    """Palette indices, one list per row."""
    pal, chunks, depth = payload
    row_bytes = (width * depth + 7) // 8
    raw = _inflate([b for k, b in chunks if k == b"IDAT"], (row_bytes + 1) * height)
    data = _unfilter(raw, row_bytes, height, 1)
    shifts = range(8 - depth, -1, -depth)
    mask = (1 << depth) - 1
    rows = []
    for y in range(height):
        row = data[y * row_bytes:(y + 1) * row_bytes]
        rows.append(row if depth == 8 else [(v >> s) & mask for v in row for s in shifts][:width])
    return rows


def _palette_counts(payload, width, height):
    counts = [0] * len(payload[0])
    for row in _palette_rows(payload, width, height):
        for v in row:
            if v < len(counts):
                counts[v] += 1
    return counts


def dark_png(data, transform, mode=None):
    """Return the dark PNG bytes, or None if the image should stay as is.

    mode: None (classify the image), or "control" for widget images such as
    checkbox and radio sprites: light plates with grey borders (and a colored
    mark), which the classification cannot tell from white glyphs made for
    dark backgrounds. "title" for the logo and name of an app: like a sprite
    of many icons, but in small sizes the letters join into two or three.
    """
    width, height, kind, payload = decode_png(data)
    if mode == "title":
        if kind == "palette":
            pal = payload[0]
            payload = bytearray(v for row in _palette_rows(payload, width, height)
                                for i in row for v in (pal[i] if i < len(pal) else (0, 0, 0, 0)))
        return encode_rgba(width, height, payload) if _recolor_sheet(payload, width, height, transform, 2) else None
    if kind == "palette":
        pal, chunks, _depth = payload
        if not any(k == b"IHDR" for k, _ in chunks) or _interlaced(chunks):
            counts = [1] * len(pal)
            total = None
        else:
            counts = _palette_counts(payload, width, height)
            total = width * height
        weighted = [p + (c,) for p, c in zip(pal, counts)]
        if not mode:
            mode = _classify(weighted, total)
            if mode and total and _is_artwork(weighted, width, height):
                return None
        if total:
            def rows():
                clear = (0, 0, 0, 0)
                return [[pal[v] if v < len(pal) else clear for v in row] for row in _palette_rows(payload, width, height)]
        if mode == "surface" and total and min(width, height) >= PICTURE_MIN_SIZE:
            lines = rows()
            corners = [p[3] for p in (lines[0][0], lines[0][-1], lines[-1][0], lines[-1][-1])]
            if _is_picture(corners, weighted, width, height):
                mode = "picture"
        if not mode and total:
            if _is_state_sprite(weighted, rows, width, height):
                mode = "states"
            if not mode and total <= SHEET_MAX_PIXELS:
                px = bytearray(v for row in rows() for p in row for v in p)
                return encode_rgba(width, height, px) if _recolor_sheet(px, width, height, transform) else None
        if not mode:
            return None
        recolor = _recolor_fn(transform, mode)
        return encode_palette(chunks, [recolor(r, g, b, a) + (a,) for r, g, b, a in pal])
    px = payload
    if not mode:
        counts = {}
        for i in range(0, len(px), 4):
            if px[i + 3] >= 40:
                k = (px[i], px[i + 1], px[i + 2])
                counts[k] = counts.get(k, 0) + 1
        weighted = [k + (255, w) for k, w in counts.items()]
        mode = _classify(weighted, width * height)
        if mode and _is_artwork(weighted, width, height):
            return None
        if mode == "surface":
            corners = [px[(y * width + x) * 4 + 3] for x in (0, width - 1) for y in (0, height - 1)]
            if _is_picture(corners, weighted, width, height):
                mode = "picture"
        if not mode:
            def pixel_rows():
                pixels = list(zip(px[0::4], px[1::4], px[2::4], px[3::4]))
                return [pixels[y * width:(y + 1) * width] for y in range(height)]
            if _is_state_sprite(weighted, pixel_rows, width, height):
                mode = "states"
    if not mode:
        return encode_rgba(width, height, px) if _recolor_sheet(px, width, height, transform) else None
    recolor = _recolor_fn(transform, mode)
    for i in range(0, len(px), 4):
        if px[i + 3]:
            px[i], px[i + 1], px[i + 2] = recolor(px[i], px[i + 1], px[i + 2], px[i + 3])
    return encode_rgba(width, height, px)


def _interlaced(chunks):
    for kind, body in chunks:
        if kind == b"IHDR":
            return bytearray(body)[12] == 1
    return False


SVG_PAINT_RE = re.compile(r"""((?:fill|stroke|stop-color|flood-color)\s*[=:]\s*["']?)(#[0-9a-fA-F]{3,8}\b|rgba?\([^()]*\))""")


def dark_svg(text, parse_color, transform):
    """Recolor a grey glyph SVG; returns None for colorful or white SVGs.

    Paint is recolored by attribute: neutral strokes become borders, white
    fills become surfaces and other grey fills become text tones.
    """
    paints = [(m.group(1), parse_color(m.group(2))) for m in SVG_PAINT_RE.finditer(text)]
    paints = [(k, c) for k, c in paints if c]
    if not paints:
        return None
    grey = [c for _k, c in paints if _is_neutral(*c[:3])]
    if len(grey) / len(paints) < 0.5:
        return None
    if all((0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255 >= LIGHT_GLYPH_LUM for c in grey):
        return None

    def sub(m):
        c = parse_color(m.group(2))
        if not c or not _is_neutral(*c[:3]):
            return m.group(0)
        lum = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255
        if m.group(1).lstrip().startswith("stroke"):
            role = "border"
        else:
            role = "bg" if lum >= BG_THRESHOLD else "text"
        r, g, b, _a = transform((c[0], c[1], c[2], 1.0), role)
        return m.group(1) + "#%02x%02x%02x" % (r, g, b)
    return SVG_PAINT_RE.sub(sub, text)
