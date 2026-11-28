"""Layout QA for the demo deck.

Renders every slide with PowerPoint (render/slide-NN.png) and checks, with the real text bounds measured by PowerPoint:
text overflowing its box, text boxes overlapping each other or an icon, hand-drawn strokes crossing text,
text outside the safe margins and low contrast between each text run and the pixels behind it.
Usage: python qa_deck.py [deck.pptx] [--render DIR] [--arch]
  --render: folder with the builder's geometry.json, receives slide-NN.png (default deck/render/guide)
  --arch:   also exports slide 4 to docs/architecture.png (demo guide only)
"""
import json
import os
import sys

import win32com.client
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OPTS = sys.argv[1:]
RENDER = os.path.abspath(OPTS[OPTS.index("--render") + 1]) if "--render" in OPTS else os.path.join(HERE, "render", "guide")
ARGS = [a for i, a in enumerate(OPTS) if not a.startswith("--") and (i == 0 or OPTS[i - 1] != "--render")]
DECK = os.path.abspath(ARGS[0] if ARGS else os.path.join(HERE, "..", "pitch", "Operation-Powder-Day-guide.pptx"))
W, H, PX = 13.333, 7.5, 1600 / 13.333


def rel_lum(c):
    def ch(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2])


def contrast(a, b):
    la, lb = rel_lum(a), rel_lum(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


def seg_hits_rect(seg, r):
    x1, y1, x2, y2 = seg
    rx, ry, rw, rh = r
    if rw <= 0 or rh <= 0:
        return False
    dx, dy = x2 - x1, y2 - y1
    u1, u2 = 0.0, 1.0
    for p, q in ((-dx, x1 - rx), (dx, rx + rw - x1), (-dy, y1 - ry), (dy, ry + rh - y1)):
        if p == 0:
            if q < 0:
                return False
        else:
            t = q / p
            if p < 0:
                u1 = max(u1, t)
            else:
                u2 = min(u2, t)
    return u1 <= u2


def inter(a, b):
    w = min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0])
    h = min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1])
    return w > 0 and h > 0


def shrink(r, dx, top, bottom):
    return [r[0] + dx, r[1] + top, r[2] - 2 * dx, r[3] - top - bottom]


def background(img, r, font_rgb):
    box = (int(r[0] * PX), int(r[1] * PX), int((r[0] + r[2]) * PX), int((r[1] + r[3]) * PX))
    if box[2] - box[0] < 2 or box[3] - box[1] < 2:
        return []
    colors = img.crop(box).getcolors(maxcolors=1_000_000) or []
    total = sum(c for c, _ in colors)
    far = [(c, rgb) for c, rgb in colors if sum(abs(a - b) for a, b in zip(rgb, font_rgb)) > 90]
    return [rgb for c, rgb in sorted(far, reverse=True)[:3] if c >= 0.15 * total]


def main():
    geo = {g["slide"]: g for g in json.load(open(os.path.join(RENDER, "geometry.json"), encoding="utf-8"))}
    app = win32com.client.gencache.EnsureDispatch("PowerPoint.Application")
    pres = app.Presentations.Open(DECK, True, False, False)
    issues = []
    try:
        for idx in range(1, pres.Slides.Count + 1):
            slide = pres.Slides(idx)
            png = os.path.join(RENDER, f"slide-{idx:02d}.png")
            slide.Export(png, "PNG", 1600, 900)
            if idx == 4 and "--arch" in sys.argv:
                slide.Export(os.path.join(HERE, "..", "docs", "architecture.png"), "PNG", 2400, 1350)
            img = Image.open(png).convert("RGB")
            g = geo.get(idx, {"texts": [], "icons": [], "segs": []})
            texts = []
            for sh in slide.Shapes:
                if not sh.HasTextFrame or not sh.TextFrame.HasText:
                    continue
                tr = sh.TextFrame2.TextRange
                box = [sh.Left / 72, sh.Top / 72, sh.Width / 72, sh.Height / 72]
                b = [tr.BoundLeft / 72, tr.BoundTop / 72, tr.BoundWidth / 72, tr.BoundHeight / 72]
                label = tr.Text.replace("\r", " | ").replace("\v", " ")[:60]
                ov = any(abs(t["x"] - box[0]) < 0.01 and abs(t["y"] - box[1]) < 0.01 and t.get("ov") for t in g["texts"])
                texts.append({"label": label, "box": box, "b": b, "rot": abs(sh.Rotation) > 0.01, "ov": ov, "tr": tr})

            def add(kind, msg):
                issues.append({"slide": idx, "kind": kind, "msg": msg})

            for t in texts:
                if t["rot"]:
                    continue
                box, b = t["box"], t["b"]
                # horizontal tolerance covers the trailing space PowerPoint counts on wrapped lines
                if (b[1] + b[3] > box[1] + box[3] + 0.03 or b[1] < box[1] - 0.03
                        or b[0] < box[0] - 0.09 or b[0] + b[2] > box[0] + box[2] + 0.09):
                    add("overflow", f'"{t["label"]}" text {[round(v, 2) for v in b]} box {[round(v, 2) for v in box]}')
                if b[0] < 0.45 or b[0] + b[2] > W - 0.45 or b[1] < 0.3 or b[1] + b[3] > H - 0.18:
                    add("margin", f'"{t["label"]}" {[round(v, 2) for v in b]}')
                core = shrink(b, 0.03, 0.18 * b[3], 0.1 * b[3])
                for seg in g["segs"]:
                    if seg_hits_rect(seg, core):
                        add("stroke", f'"{t["label"]}" crossed by stroke {[round(v, 2) for v in seg]}')
                        break
                for ic in g["icons"]:
                    if inter(shrink(b, 0.03, 0.03, 0.03), ic):
                        add("icon", f'"{t["label"]}" overlaps icon at {[round(v, 2) for v in ic]}')
                # contrast of every run against the pixels behind it
                runs = t["tr"].Runs
                for i in range(1, runs.Count + 1):
                    run = runs.Item(i)
                    if not run.Text.strip():
                        continue
                    v = run.Font.Fill.ForeColor.RGB
                    rgb = (v & 0xFF, (v >> 8) & 0xFF, (v >> 16) & 0xFF)
                    rr = [run.BoundLeft / 72, run.BoundTop / 72, run.BoundWidth / 72, run.BoundHeight / 72]
                    size, bold = run.Font.Size, run.Font.Bold == -1
                    need = 3.0 if size >= 18 or (bold and size >= 14) else 4.5
                    for bg in background(img, shrink(rr, 0.0, 0.1 * rr[3], 0.1 * rr[3]), rgb):
                        cr = contrast(rgb, bg)
                        if cr < need:
                            add("contrast", f'"{run.Text.strip()[:40]}" {cr:.2f}:1 (needs {need}) text #{"%02X%02X%02X" % rgb} on #{"%02X%02X%02X" % bg}')
                            break
            for i, a in enumerate(texts):
                for c in texts[i + 1:]:
                    if a["rot"] or c["rot"] or (a["ov"] and c["ov"]):
                        continue
                    if inter(shrink(a["b"], 0.02, 0.02, 0.02), shrink(c["b"], 0.02, 0.02, 0.02)):
                        add("overlap", f'"{a["label"]}" overlaps "{c["label"]}"')
    finally:
        pres.Close()
        if app.Presentations.Count == 0:
            app.Quit()
    for it in issues:
        print(f'slide {it["slide"]:>2} {it["kind"]:<9} {it["msg"]}')
    print(f"{len(issues)} issue(s)")
    json.dump(issues, open(os.path.join(RENDER, "qa.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)


if __name__ == "__main__":
    main()
