"""Render the demo reel videos (one English MP4 per reel) from scripts.json.

The videos are slides drawn in the app's route-board look: board black, white Mukta Malar text,
Doto amber numerals and the track's ticket colour. They are silent, 720x1280, H.264.

Needs Pillow and imageio-ffmpeg:

    pip install pillow imageio-ffmpeg
    python seed/reels/make_reel_videos.py            # from backend/
    python seed/reels/make_reel_videos.py r1 r2      # only some reels

Content stays clear of where the app draws its own controls: the route plate at the top,
the title plate at the bottom and the action rail on the right.
"""

import json
import sys
from pathlib import Path

import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
SEED = HERE.parent
APP = SEED.parent.parent  # edutechapp/
FONTS = APP / "node_modules" / "@expo-google-fonts"

W, H, FPS = 720, 1280, 12
# Safe area for content (pixels). The phone crops the sides of a 9:16 frame and the app covers
# the top band, the bottom ~third and a right-hand rail.
X0, X1, Y0, Y1 = 84, 556, 236, 930

BOARD = (18, 20, 22)
LINE = (48, 53, 58)
PANEL = (27, 30, 33)
WHITE = (255, 255, 255)
SOFT = (217, 222, 226)
GREY = (168, 176, 183)
LED = (255, 176, 32)
ROUTE = (10, 107, 75)
TICKETS = {"cpp": (31, 95, 194), "ds": (184, 33, 90), "da": (242, 194, 48), "fs": (91, 60, 196), "ai": (168, 74, 6)}
TICKET_ON = {"da": (42, 32, 0)}
CODES = {"cpp": "C++", "ds": "DS", "da": "DA", "fs": "FS", "ai": "AE"}
ARRAY = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91]
QUIZ_HEAD = {"en": "Quick check"}
QUIZ_HINT = {"en": "Tap Quick check to answer"}


def font(family, weight, size):
    if family == "mono":
        return ImageFont.truetype("C:/Windows/Fonts/consola.ttf" if Path("C:/Windows").exists() else "DejaVuSansMono.ttf", size)
    folder = {"mukta": "mukta-malar", "doto": "doto"}[family]
    name = {"mukta": "MuktaMalar", "doto": "Doto"}[family]
    return ImageFont.truetype(str(FONTS / folder / weight / f"{name}_{weight}.ttf"), size, layout_engine=ImageFont.Layout.RAQM)


F = {
    "h": font("mukta", "700Bold", 48),
    "p": font("mukta", "500Medium", 32),
    "li": font("mukta", "700Bold", 36),
    "code": font("mono", "", 27),
    "led": font("doto", "700Bold", 34),
    "small": font("mukta", "500Medium", 26),
    "box": font("mukta", "700Bold", 26),
}


def wrap(draw, text, fnt, width):
    lines, line = [], ""
    for word in text.split():
        trial = f"{line} {word}".strip()
        if draw.textlength(trial, font=fnt) <= width or not line:
            line = trial
        else:
            lines.append(line)
            line = word
    if line:
        lines.append(line)
    return lines


def draw_text_block(draw, text, fnt, y, fill, width=X1 - X0, gap=1.45):
    size = fnt.size
    for line in wrap(draw, text, fnt, width):
        draw.text((X0, y), line, font=fnt, fill=fill)
        y += int(size * gap)
    return y


def draw_steps(draw, total, current):
    """The StepBar from the app: passed stops solid green, the current one a white ring."""
    seg, gap, y = 30, 8, Y0
    for i in range(total):
        x = X0 + i * (seg + gap)
        box = (x, y, x + seg, y + 10)
        if i < current:
            draw.rounded_rectangle(box, 5, fill=ROUTE)
        elif i == current:
            draw.rounded_rectangle(box, 5, outline=WHITE, width=2)
        else:
            draw.rounded_rectangle(box, 5, outline=(122, 140, 133), width=2)


def draw_code(draw, lines, y):
    pad, lh = 20, 42
    h = pad * 2 + lh * len(lines) - 8
    draw.rounded_rectangle((X0, y, X1, y + h), 14, fill=PANEL, outline=LINE, width=1)
    ty = y + pad
    for line in lines:
        draw.text((X0 + pad, ty), line, font=F["code"], fill=WHITE)
        ty += lh
    return y + h + 28


def draw_list(draw, items, y, ticket):
    for item in items:
        draw.rounded_rectangle((X0, y + 18, X0 + 14, y + 32), 7, fill=ticket)
        for line in wrap(draw, item, F["li"], X1 - X0 - 32):
            draw.text((X0 + 32, y), line, font=F["li"], fill=WHITE)
            y += 52
        y += 12
    return y + 6


def draw_array(draw, spec, y):
    lo, hi, mid = spec
    n = len(ARRAY)
    cell = (X1 - X0) // n
    for i, v in enumerate(ARRAY):
        x = X0 + i * cell
        live = lo <= i <= hi
        box = (x + 2, y, x + cell - 2, y + 64)
        if i == mid:
            draw.rounded_rectangle(box, 8, fill=ROUTE)
        else:
            draw.rounded_rectangle(box, 8, outline=WHITE if live else LINE, width=2)
        label = str(v)
        tw = draw.textlength(label, font=F["box"])
        draw.text((x + (cell - tw) / 2, y + 14), label, font=F["box"], fill=WHITE if (live or i == mid) else (90, 96, 102))
    if mid >= 0:
        mx = X0 + mid * cell + cell / 2
        draw.polygon([(mx - 10, y + 92), (mx + 10, y + 92), (mx, y + 76)], fill=WHITE)
    return y + 120


def draw_boxes(draw, spec, y, ticket, on):
    justify, align = spec
    bw, bh, box_h = X1 - X0, 54, 230
    draw.rounded_rectangle((X0, y, X1, y + box_h), 14, outline=LINE, width=2, fill=PANEL)
    size, gap = 58, 12
    row = 3 * size + 2 * gap
    left = {"start": X0 + 16, "center": X0 + (bw - row) / 2}[justify]
    top = {"start": y + 16, "center": y + (box_h - size) / 2}[align]
    for i in range(3):
        x = left + i * (size + gap)
        draw.rounded_rectangle((x, top, x + size, top + size), 10, fill=ticket)
        label = str(i + 1)
        tw = draw.textlength(label, font=F["box"])
        draw.text((x + (size - tw) / 2, top + 10), label, font=F["box"], fill=on)
    # Axis hints
    draw.line((X0 + 16, y + box_h + 18, X1 - 16, y + box_h + 18), fill=GREY, width=2)
    draw.polygon([(X1 - 16, y + box_h + 12), (X1 - 4, y + box_h + 18), (X1 - 16, y + box_h + 24)], fill=GREY)
    return y + box_h + 52


def render_slide(slide, index, total, course, number):
    img = Image.new("RGB", (W, H), BOARD)
    draw = ImageDraw.Draw(img)
    ticket = TICKETS[course]
    on = TICKET_ON.get(course, WHITE)
    draw_steps(draw, total, index)
    # Slide number in LED lettering, right of the steps.
    led = f"{index + 1:02d}/{total:02d}"
    draw.text((X1 - draw.textlength(led, font=F["led"]), Y0 - 16), led, font=F["led"], fill=LED)
    y = Y0 + 52
    y = draw_text_block(draw, slide["h"], F["h"], y, WHITE, gap=1.4) + 18
    if "array" in slide:
        y = draw_array(draw, slide["array"], y + 8)
    if "boxes" in slide:
        y = draw_boxes(draw, slide["boxes"], y, ticket, on)
    if "code" in slide:
        y = draw_code(draw, slide["code"], y)
    if "list" in slide:
        y = draw_list(draw, slide["list"], y, ticket)
    if "p" in slide:
        y = draw_text_block(draw, slide["p"], F["p"], y, SOFT)
    if slide.get("hint"):
        y += 16
        draw.rounded_rectangle((X0, y, X0 + 14, y + 14), 7, fill=ticket)
        draw.text((X0 + 28, y - 10), slide["hint"], font=F["small"], fill=GREY)
    if y > Y1:
        raise SystemExit(f"{course} reel {number}: slide '{slide['h']}' runs {y - Y1}px past the safe area")
    return img


def seconds(duration):
    m, s = duration.split(":")
    return int(m) * 60 + int(s)


def make(reel, lang, slides, quiz, out):
    slides = slides + [{"h": QUIZ_HEAD[lang], "p": quiz["q"], "hint": QUIZ_HINT[lang]}]
    total_s = seconds(reel["duration"])
    quiz_s = 6
    each = (total_s - quiz_s) / (len(slides) - 1)
    frames = [render_slide(s, i, len(slides), reel["course"], reel["id"]) for i, s in enumerate(slides)]
    plan = [(frames[i], round(each * FPS)) for i in range(len(slides) - 1)] + [(frames[-1], quiz_s * FPS)]
    writer = imageio_ffmpeg.write_frames(
        str(out), (W, H), fps=FPS, codec="libx264", pix_fmt_out="yuv420p", quality=None,
        output_params=["-crf", "30", "-preset", "slow", "-movflags", "+faststart", "-tune", "stillimage"],
        macro_block_size=16,
    )
    writer.send(None)
    fade = 5
    previous = None
    for img, count in plan:
        for f in range(count):
            frame = Image.blend(previous, img, (f + 1) / (fade + 1)) if previous is not None and f < fade else img
            writer.send(frame.tobytes())
        previous = img
    writer.close()


def main():
    content = json.loads((SEED / "content.json").read_text(encoding="utf8"))
    scripts = json.loads((HERE / "scripts.json").read_text(encoding="utf8"))
    only = set(sys.argv[1:])
    for reel in content["reels"]:
        if only and reel["id"] not in only:
            continue
        out = HERE / f"{reel['id']}-en.mp4"
        make(reel, "en", scripts[reel["id"]]["en"], reel["quiz"], out)
        print(f"{out.name}  {out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
