"""Builds the README pictures in docs/ from files the other scripts already render.

- docs/report-control-room.png and docs/report-what-skiers-say.png: the two report pages (scripts/export_report_preview.py)
- docs/guide-slides.jpg and docs/loop-slides.jpg: four slides of each deck on a 2 x 2 grid (qa_deck.py renders them)
Usage: python readme_images.py
"""
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.join(HERE, "..", "docs")
REPORT = os.path.join(HERE, "..", "report")
PAPER, EDGE = (244, 244, 241), (201, 206, 211)


def report_pages():
    for src, dst in (("preview.png", "report-control-room.png"), ("preview-p2.png", "report-what-skiers-say.png")):
        img = Image.open(os.path.join(REPORT, src)).convert("RGB")
        if img.width > 1920:
            img = img.resize((1920, round(img.height * 1920 / img.width)), Image.LANCZOS)
        img.save(os.path.join(DOCS, dst), optimize=True)
        print(dst, img.size, f"{os.path.getsize(os.path.join(DOCS, dst)) // 1024} KB")


def grid(folder, slides, dst, tile=(960, 540), gap=24):
    w, h = tile
    out = Image.new("RGB", (2 * w + 3 * gap, 2 * h + 3 * gap), PAPER)
    for i, n in enumerate(slides):
        img = Image.open(os.path.join(HERE, "render", folder, f"slide-{n:02d}.png")).convert("RGB").resize(tile, Image.LANCZOS)
        x, y = gap + (i % 2) * (w + gap), gap + (i // 2) * (h + gap)
        out.paste(EDGE, (x - 1, y - 1, x + w + 1, y + h + 1))
        out.paste(img, (x, y))
    out.save(os.path.join(DOCS, dst), "JPEG", quality=86, subsampling=0, optimize=True, progressive=True)
    print(dst, out.size, f"{os.path.getsize(os.path.join(DOCS, dst)) // 1024} KB")


if __name__ == "__main__":
    report_pages()
    grid("guide", [1, 5, 9, 11], "guide-slides.jpg")
    grid("loop", [1, 4, 5, 6], "loop-slides.jpg")
