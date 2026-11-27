"""Renders deck/render/banner/banner.pptx (made by build_banner.js) with PowerPoint and writes docs/banner.jpg, 2400 x 810.

PowerPoint draws the text so the banner uses the same fonts and kerning as the decks.
Usage: python export_banner.py
"""
import os

import win32com.client
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "render", "banner", "banner.pptx")
PNG = os.path.join(HERE, "render", "banner", "banner.png")
OUT = os.path.join(HERE, "..", "docs", "banner.jpg")


def main():
    app = win32com.client.gencache.EnsureDispatch("PowerPoint.Application")
    pres = app.Presentations.Open(SRC, True, False, False)
    try:
        pres.Slides(1).Export(PNG, "PNG", 2400, 810)
    finally:
        pres.Close()
    Image.open(PNG).convert("RGB").save(OUT, "JPEG", quality=90, subsampling=0, optimize=True, progressive=True)
    print("written:", os.path.normpath(OUT), f"{os.path.getsize(OUT) // 1024} KB")


if __name__ == "__main__":
    main()
