"""Draw a certificate: the team's design with the learner's name, course, date and ID on it. PNG and PDF."""

import io
import re
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, features

FONTS = Path(__file__).parent / "fonts"
FILES = {
    ("sans", False): "Inter-Regular.otf",
    ("sans", True): "Inter-Bold.otf",
    ("serif", False): "DejaVuSerif.ttf",
    ("serif", True): "DejaVuSerif-Bold.ttf",
    ("tamil", False): "NotoSansTamil_400Regular.ttf",
    ("tamil", True): "NotoSansTamil_700Bold.ttf",
}
TAMIL = re.compile(r"[஀-௿]")
# Proper shaping for Tamil (vowel signs, conjuncts) when libraqm is available.
ENGINE = ImageFont.Layout.RAQM if features.check("raqm") else ImageFont.Layout.BASIC
MAX_SIDE = 4000  # big designs are scaled down to keep files light


@lru_cache(maxsize=64)
def font(family: str, bold: bool, px: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONTS / FILES[(family, bold)]), max(6, px), layout_engine=ENGINE)


def runs(text: str, family: str):
    """Split text so Tamil uses the Tamil font and everything else the chosen one (spaces stay with their run)."""
    out: list[tuple[str, str]] = []
    for ch in text:
        fam = "tamil" if TAMIL.match(ch) else (out[-1][1] if out and ch == " " else family)
        if out and out[-1][1] == fam:
            out[-1] = (out[-1][0] + ch, fam)
        else:
            out.append((ch, fam))
    return out


def measure(text: str, family: str, bold: bool, px: int) -> float:
    return sum(font(f, bold, px).getlength(t) for t, f in runs(text, family))


def draw_field(draw: ImageDraw.ImageDraw, W: int, H: int, field: dict, text: str):
    if not text:
        return
    x, y = field["x"] / 100 * W, field["y"] / 100 * H
    align = field.get("align", "center")
    family, bold = field.get("font", "sans"), bool(field.get("bold"))
    px = int(field.get("size", 3) / 100 * W)
    # Room to the nearer edge (centre) or to the far edge (left/right), with a small margin.
    room = (2 * min(x, W - x) if align == "center" else (W - x if align == "left" else x)) * 0.84
    while px > 8 and measure(text, family, bold, px) > room:
        px = int(px * 0.94)  # long names shrink to fit instead of running off the design
    width = measure(text, family, bold, px)
    left = x - width / 2 if align == "center" else (x if align == "left" else x - width)
    for part, fam in runs(text, family):
        f = font(fam, bold, px)
        draw.text((left, y), part, font=f, fill=field.get("color", "#101828"), anchor="lm")
        left += f.getlength(part)


def render(background, layout: list[dict], values: dict[str, str]) -> Image.Image:
    img = Image.open(background)
    img.load()
    img = img.convert("RGB")
    if max(img.size) > MAX_SIDE:
        img.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
    draw = ImageDraw.Draw(img)
    for field in layout:
        draw_field(draw, img.width, img.height, field, values.get(field["key"], ""))
    return img


def to_png(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    img.save(buf, "PNG", optimize=True)
    return buf.getvalue()


def to_pdf(img: Image.Image) -> bytes:
    """One page the size of the design (A4 landscape for a 297 mm wide design at its resolution)."""
    buf = io.BytesIO()
    dpi = max(72, round(img.width / (297 / 25.4)))
    img.save(buf, "PDF", resolution=dpi)
    return buf.getvalue()
