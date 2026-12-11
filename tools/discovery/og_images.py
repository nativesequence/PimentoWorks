"""Render per-route 1200x630 social cards, apple-touch-icon.png and favicon.ico.

Run: npm run build:og   (needs: pip install pillow fonttools brotli)

Uses the self-hosted brand fonts in /fonts (woff2, converted in memory) and the
heart-pepper mark from brand/mark.svg, on the ADR-001 warm paper palette.
"""

import io
import os
import sys

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PAPER = (242, 232, 210)        # #f2e8d2
PAPER_SOFT = (250, 245, 232)   # #faf5e8
INK = (34, 31, 26)             # #221f1a
MUTED = (90, 83, 71)           # #5a5347
PIMENTO = (163, 50, 38)        # #a33226
PINE = (61, 86, 53)            # #3d5635
GOLD = (207, 161, 75)          # #cfa14b
HEART = (159, 58, 46)          # brand/mark.svg fill
STEM = (66, 85, 57)            # brand/mark.svg stroke

S = 2  # supersampling factor for smooth edges

CARDS = [
    ("quick-fix", "Pimento Quick Fix · $500 one-time", "One Google Profile tune-up.", "A clear finish line."),
    ("growth-desk", "Owner’s Growth Desk · $500 or $1,000/month", "You do the work.", "We help you do it well."),
    ("marketing-help", "Fieldnotes · Choosing your marketing help", "A fix, a coach, or a partner?", "Choose who does the work."),
    ("home", "Done-for-you local growth · Metro Atlanta",
     "More booked jobs from people", "already searching for you."),
    ("automations", "Safe client automations · Layer A + Layer B",
     "Operational workflows.", "Zero spam bots."),
    ("about", "About Pimento Works · Georgia & the Southeast",
     "A small team, close to home.", "Rooted in Metro Atlanta."),
    ("fieldnotes", "Fieldnotes · Local Growth Index",
     "Local market studies with", "every method shown."),
]


def font(name, size):
    tt = TTFont(os.path.join(ROOT, "fonts", name))
    tt.flavor = None
    buf = io.BytesIO()
    tt.save(buf)
    buf.seek(0)
    return ImageFont.truetype(buf, size)


def cubic(p0, p1, p2, p3, n=24):
    pts = []
    for i in range(1, n + 1):
        t = i / n
        mt = 1 - t
        x = mt**3 * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t**3 * p3[0]
        y = mt**3 * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


# brand/mark.svg heart path, expanded to absolute cubic segments (100x100 box).
HEART_SEGMENTS = [
    ((50, 94), (27, 77), (6, 62), (6, 39)),
    ((6, 39), (6, 23), (18, 13), (31, 13)),
    ((31, 13), (39, 13), (45, 16), (50, 22)),
    ((50, 22), (55, 16), (61, 12), (70, 12)),
    ((70, 12), (84, 12), (94, 23), (94, 38)),
    ((94, 38), (94, 61), (73, 77), (50, 94)),
]
STEM_SEGMENT = ((50, 27), (47, 13), (53, 6), (64, 3))


def draw_mark(draw, x, y, size):
    """Draw the heart pepper with its top-left at (x, y), `size` px wide (100-unit box, viewBox y from -4)."""
    k = size / 100.0
    pts = [(50, 94)]
    for seg in HEART_SEGMENTS:
        pts += cubic(*seg)
    draw.polygon([(x + px * k, y + (py + 4) * k) for px, py in pts], fill=HEART)
    stem = [STEM_SEGMENT[0]] + cubic(*STEM_SEGMENT)
    stem = [(x + px * k, y + (py + 4) * k) for px, py in stem]
    w = max(2, round(7 * k))
    draw.line(stem, fill=STEM, width=w, joint="curve")
    for cx, cy in (stem[0], stem[-1]):
        r = w / 2
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=STEM)


def wrap(draw, text, fnt, max_w):
    words, lines, cur = text.split(), [], ""
    for w in words:
        trial = f"{cur} {w}".strip()
        if draw.textlength(trial, font=fnt) <= max_w:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def card(slug, eyebrow, line1, line2):
    W, H = 1200 * S, 630 * S
    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)

    # Soft inner panel and accent rule.
    pad = 44 * S
    d.rounded_rectangle((pad, pad, W - pad, H - pad), radius=28 * S, fill=PAPER_SOFT, outline=(222, 208, 180), width=2 * S)
    d.rectangle((pad + 64 * S, H - pad - 86 * S, pad + 64 * S + 120 * S, H - pad - 80 * S), fill=PIMENTO)
    d.rectangle((pad + 64 * S + 128 * S, H - pad - 86 * S, pad + 64 * S + 168 * S, H - pad - 80 * S), fill=GOLD)
    d.rectangle((pad + 64 * S + 176 * S, H - pad - 86 * S, pad + 64 * S + 196 * S, H - pad - 80 * S), fill=PINE)

    left = pad + 64 * S
    # Wordmark.
    draw_mark(d, left, pad + 52 * S, 54 * S)
    wm_b = font("cabinet-grotesk-800.woff2", 40 * S)
    wm_r = font("cabinet-grotesk-700.woff2", 40 * S)
    tx = left + 70 * S
    ty = pad + 60 * S
    d.text((tx, ty), "pimento", font=wm_b, fill=INK)
    tx += d.textlength("pimento ", font=wm_b)
    d.text((tx, ty), "works", font=wm_r, fill=PINE)
    tx += d.textlength("works", font=wm_r)
    d.text((tx, ty), ".", font=wm_b, fill=PIMENTO)

    # Eyebrow.
    eb = font("satoshi-700.woff2", 24 * S)
    d.text((left, pad + 160 * S), eyebrow.upper(), font=eb, fill=PIMENTO)

    # Headline: display line plus serif-italic accent line, like the site's <em>.
    max_w = W - 2 * left
    top = pad + 210 * S
    limit = H - pad - 120 * S  # keep clear of the footer rule
    size = 78
    while True:
        h1 = font("cabinet-grotesk-800.woff2", size * S)
        h2 = font("gambetta-400i.woff2", int(size * 1.02) * S)
        l1 = wrap(d, line1, h1, max_w)
        l2 = wrap(d, line2, h2, max_w)
        lh = int(size * 1.08) * S
        if top + lh * (len(l1) + len(l2)) <= limit or size <= 48:
            break
        size -= 2
    y = top
    for ln in l1:
        d.text((left, y), ln, font=h1, fill=INK)
        y += lh
    for ln in l2:
        d.text((left, y), ln, font=h2, fill=PIMENTO)
        y += lh

    # Footer.
    ft = font("satoshi-700.woff2", 24 * S)
    d.text((left + 216 * S, H - pad - 98 * S), "pimentoworks.com  ·  Metro Atlanta, Georgia", font=ft, fill=MUTED)

    out = img.resize((1200, 630), Image.LANCZOS)
    path = os.path.join(ROOT, "images", "og", f"{slug}.png")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    out.save(path, optimize=True)
    return path


def icon(size, bg):
    big = size * 4
    img = Image.new("RGBA", (big, big), bg)
    d = ImageDraw.Draw(img)
    inset = big * 0.14 if bg[3] else big * 0.04
    draw_mark(d, inset, inset - big * 0.03, big - 2 * inset)
    return img.resize((size, size), Image.LANCZOS)


def main():
    written = [card(*c) for c in CARDS]
    apple = icon(180, PAPER + (255,)).convert("RGB")
    apple.save(os.path.join(ROOT, "apple-touch-icon.png"), optimize=True)
    fav = icon(64, (0, 0, 0, 0))
    fav.save(os.path.join(ROOT, "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48)])
    written += ["apple-touch-icon.png", "favicon.ico"]
    print("Wrote:\n  " + "\n  ".join(os.path.relpath(p, ROOT) if os.path.isabs(p) else p for p in written))


if __name__ == "__main__":
    sys.exit(main())
