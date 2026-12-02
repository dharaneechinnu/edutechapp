"""A ready-made certificate background, so the team can start before uploading its own design."""

import io

from PIL import Image, ImageDraw

from .render import font

W, H = 3508, 2480  # A4 landscape at 300 dpi
INK, BLUE, ORANGE, MUTED, LINE = "#101828", "#2F5BEA", "#F79009", "#667085", "#D0D5DD"


def centred(draw, y, text, f, fill):
    draw.text((W / 2, y), text, font=f, fill=fill, anchor="mm")


def background() -> bytes:
    img = Image.new("RGB", (W, H), "#FFFFFF")
    d = ImageDraw.Draw(img)
    # Frame: a thin outer rule, a bold inner rule, and code brackets in two corners.
    d.rectangle([70, 70, W - 70, H - 70], outline=LINE, width=6)
    d.rectangle([120, 120, W - 120, H - 120], outline=BLUE, width=14)
    br = font("sans", True, 230)
    d.text((230, 230), "{", font=br, fill="#E4EAFD", anchor="lt")
    d.text((W - 230, H - 230), "}", font=br, fill="#E4EAFD", anchor="rb")
    # Logo mark: rounded square with a "C" and an orange dot, like the app icon.
    x0, y0, s = W / 2 - 110, 270, 220
    d.rounded_rectangle([x0, y0, x0 + s, y0 + s], radius=60, fill=BLUE)
    d.arc([x0 + 50, y0 + 50, x0 + s - 50, y0 + s - 50], start=40, end=320, fill="#FFFFFF", width=30)
    d.ellipse([x0 + s - 78, y0 + s / 2 - 16, x0 + s - 46, y0 + s / 2 + 16], fill=ORANGE)
    centred(d, 600, "CURIOMATE", font("sans", True, 70), BLUE)
    centred(d, 760, "Certificate of Completion", font("serif", True, 150), INK)
    centred(d, 960, "This is to certify that", font("sans", False, 64), MUTED)
    d.line([W / 2 - 900, 1290, W / 2 + 900, 1290], fill=LINE, width=5)  # under the name
    centred(d, 1385, "has completed the course", font("sans", False, 64), MUTED)
    # Footer labels; the date and ID go above them.
    for x, label in ((W * 0.22, "Date"), (W * 0.78, "Certificate ID")):
        d.line([x - 380, 2130, x + 380, 2130], fill=LINE, width=4)
        d.text((x, 2190), label, font=font("sans", False, 52), fill=MUTED, anchor="mm")
    centred(d, 2190, "Verify at curiomate.app", font("sans", False, 44), MUTED)
    buf = io.BytesIO()
    img.save(buf, "PNG", optimize=True)
    return buf.getvalue()


LAYOUT = [
    {"key": "name", "x": 50, "y": 46.5, "size": 4.6, "color": "#101828", "align": "center", "font": "serif", "bold": True},
    {"key": "course", "x": 50, "y": 64, "size": 2.6, "color": "#2F5BEA", "align": "center", "font": "sans", "bold": True},
    {"key": "date", "x": 22, "y": 82.5, "size": 1.7, "color": "#344054", "align": "center", "font": "sans", "bold": True},
    {"key": "code", "x": 78, "y": 82.5, "size": 1.7, "color": "#344054", "align": "center", "font": "sans", "bold": True},
]
