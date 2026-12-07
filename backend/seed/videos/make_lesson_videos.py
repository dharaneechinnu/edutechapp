"""Render the demo lesson videos (16:9, one MP4 per video in content.json) from scripts.json.

Slides in the app's route-board look: board black, white Mukta Malar, Doto amber slide counter,
the track's ticket colour for bullets. Silent, 1280x720, H.264, faststart for streaming.

    pip install pillow imageio-ffmpeg
    python seed/videos/make_lesson_videos.py          # from backend/
    python seed/videos/make_lesson_videos.py v1 v3    # only some videos
"""

import json
import sys
from pathlib import Path

import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
SEED = HERE.parent
FONTS = SEED.parent.parent / "node_modules" / "@expo-google-fonts"

W, H, FPS = 1280, 720, 12
X0, X1, Y0, Y1 = 96, 1184, 72, 660

BOARD = (18, 20, 22)
LINE = (48, 53, 58)
PANEL = (27, 30, 33)
WHITE = (255, 255, 255)
SOFT = (217, 222, 226)
GREY = (168, 176, 183)
LED = (255, 176, 32)
ROUTE = (10, 107, 75)
TICKETS = {"cpp": (31, 95, 194), "ds": (184, 33, 90), "da": (242, 194, 48), "fs": (91, 60, 196), "ai": (168, 74, 6)}
CODES = {"cpp": "C++", "ds": "DS", "da": "DA", "fs": "FS", "ai": "AE"}


def mukta(weight, size):
    return ImageFont.truetype(str(FONTS / "mukta-malar" / weight / f"MuktaMalar_{weight}.ttf"), size)


MONO = "C:/Windows/Fonts/consola.ttf" if Path("C:/Windows/Fonts/consola.ttf").exists() else "DejaVuSansMono.ttf"
F = {
    "h": mukta("700Bold", 54),
    "p": mukta("500Medium", 34),
    "li": mukta("700Bold", 38),
    "code": ImageFont.truetype(MONO, 30),
    "led": ImageFont.truetype(str(FONTS / "doto" / "700Bold" / "Doto_700Bold.ttf"), 34),
    "tag": mukta("700Bold", 24),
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
    return lines + ([line] if line else [])


def text_block(draw, text, fnt, y, fill, width=X1 - X0, gap=1.45):
    for line in wrap(draw, text, fnt, width):
        draw.text((X0, y), line, font=fnt, fill=fill)
        y += int(fnt.size * gap)
    return y


def render(slide, index, total, course):
    img = Image.new("RGB", (W, H), BOARD)
    d = ImageDraw.Draw(img)
    ticket = TICKETS[course]
    # Top row: track code chip, step bar, LED counter.
    code = CODES[course]
    cw = d.textlength(code, font=F["tag"]) + 24
    d.rounded_rectangle((X0, Y0, X0 + cw, Y0 + 36), 6, fill=ticket)
    d.text((X0 + 12, Y0 + 2), code, font=F["tag"], fill=(42, 32, 0) if course == "da" else WHITE)
    sx = X0 + cw + 20
    for i in range(total):
        box = (sx + i * 42, Y0 + 13, sx + i * 42 + 34, Y0 + 23)
        if i < index:
            d.rounded_rectangle(box, 5, fill=ROUTE)
        elif i == index:
            d.rounded_rectangle(box, 5, outline=WHITE, width=2)
        else:
            d.rounded_rectangle(box, 5, outline=(122, 140, 133), width=2)
    led = f"{index + 1:02d}/{total:02d}"
    d.text((X1 - d.textlength(led, font=F["led"]), Y0 - 6), led, font=F["led"], fill=LED)

    y = Y0 + 84
    y = text_block(d, slide["h"], F["h"], y, WHITE, gap=1.35) + 20
    if "code" in slide:
        lh, pad = 46, 24
        h = pad * 2 + lh * len(slide["code"]) - 10
        d.rounded_rectangle((X0, y, X1, y + h), 16, fill=PANEL, outline=LINE, width=1)
        for i, line in enumerate(slide["code"]):
            d.text((X0 + pad, y + pad + i * lh), line, font=F["code"], fill=WHITE)
        y += h + 28
    if "list" in slide:
        for item in slide["list"]:
            d.rounded_rectangle((X0, y + 20, X0 + 16, y + 36), 8, fill=ticket)
            d.text((X0 + 36, y), item, font=F["li"], fill=WHITE)
            y += 64
    if "p" in slide:
        y = text_block(d, slide["p"], F["p"], y, SOFT)
    if y > Y1:
        raise SystemExit(f"slide '{slide['h']}' runs {y - Y1}px past the frame")
    return img


def seconds(duration):
    m, s = duration.split(":")
    return int(m) * 60 + int(s)


def make(video, script, out):
    slides = script["slides"]
    frames = [render(s, i, len(slides), video["course"]) for i, s in enumerate(slides)]
    total = seconds(script["duration"]) * FPS
    per = total // len(frames)
    counts = [per] * len(frames)
    counts[-1] += total - per * len(frames)
    writer = imageio_ffmpeg.write_frames(
        str(out), (W, H), fps=FPS, codec="libx264", pix_fmt_out="yuv420p", quality=None,
        output_params=["-crf", "30", "-preset", "slow", "-movflags", "+faststart", "-tune", "stillimage"],
        macro_block_size=16,
    )
    writer.send(None)
    previous, fade = None, 5
    for img, count in zip(frames, counts):
        for f in range(count):
            frame = Image.blend(previous, img, (f + 1) / (fade + 1)) if previous is not None and f < fade else img
            writer.send(frame.tobytes())
        previous = img
    writer.close()


def main():
    content = json.loads((SEED / "content.json").read_text(encoding="utf8"))
    scripts = json.loads((HERE / "scripts.json").read_text(encoding="utf8"))
    only = set(sys.argv[1:])
    for video in content["videos"]:
        if (only and video["id"] not in only) or video["id"] not in scripts:
            continue
        out = HERE / f"{video['id']}.mp4"
        make(video, scripts[video["id"]], out)
        print(f"{out.name}  {scripts[video['id']]['duration']}  {out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
