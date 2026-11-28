"""Builds the shareable PDF versions of the mini pitch: pitch/Operation-Powder-Day-pitch-en.pdf and -fr.pdf.

The words come from the two Markdown pitches in pitch/, so the PDFs never drift from them. The look follows the decks:
Fabric Notes paper with its dot grid, Segoe Print titles, one color per act, and the images as taped prints like the
photos of the booth loop. Four A4 pages: the story, acts 1 and 2, acts 3 and 4, then the architecture and the links.
Usage: python build_pitch_pdf.py   (needs markdown, playwright and segno, and Microsoft Edge)
"""
import base64
import os
import re
import sys

import markdown
import segno
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
REPO = "https://github.com/fredgis/SnowOperationPoudreuse"
FILE = REPO + "/blob/main/"
VIDEO = "https://github.com/user-attachments/assets/e70a79cc-189e-4c96-a83b-7be21f08f97f"
FOOTER = "Operation Powder Day  ·  Snowflake × Microsoft Fabric"
# act color, dark variant for text, tint for chips: the act colors of deck/notes_kit.js
ACTS = {1: ("29B5E8", "11567F", "E4F5FC"), 2: ("117865", "0B5A4B", "E2F4EE"),
        3: ("7254A3", "553C80", "EEE7F8"), 4: ("C99A00", "7A5600", "FFF3CC")}
WORDS = {
    "en": {
        "acts": "In four acts",
        "arch": "The architecture of the demo, from the presenter guide.",
        "more": "To see more",
        "links": [("The full demo on video, 5 minutes", VIDEO),
                  ("The GitHub repo, with the SQL, the scripts and the setup guide", REPO),
                  ("The presenter guide, PowerPoint", FILE + "pitch/Operation-Powder-Day-guide.pptx"),
                  ("The booth loop, PowerPoint show", FILE + "pitch/Operation-Powder-Day-loop.ppsx"),
                  ("Version française, PDF", FILE + "pitch/Operation-Powder-Day-pitch-fr.pdf")],
        "scan": "The video, the decks and the setup guide are all in the repo.",
    },
    "fr": {
        "acts": "En quatre actes",
        "arch": "L'architecture de la démo, tirée du guide présentateur.",
        "more": "Pour aller plus loin",
        "links": [("La démo complète en vidéo, 5 minutes", VIDEO),
                  ("Le repo GitHub, avec le SQL, les scripts et le guide d'installation", REPO),
                  ("Le guide présentateur, PowerPoint", FILE + "pitch/Operation-Powder-Day-guide.pptx"),
                  ("La boucle du stand, diaporama PowerPoint", FILE + "pitch/Operation-Powder-Day-loop.ppsx"),
                  ("English version, PDF", FILE + "pitch/Operation-Powder-Day-pitch-en.pdf")],
        "scan": "La vidéo, les decks et le guide d'installation sont tous dans le repo.",
    },
}

CSS = """
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: "Segoe UI", sans-serif; color: #1F2A33; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { width: 210mm; height: 297mm; padding: 13mm 16mm 0; display: flex; flex-direction: column; overflow: hidden;
  break-after: page; background-color: #F4F4F1;
  background-image: radial-gradient(circle, #D8D8D2 0.3mm, transparent 0.36mm); background-size: 5mm 5mm; }
.page:last-child { break-after: auto; }
.content { flex: 1; overflow: hidden; padding: 2mm 1mm 0; }
.content.back { display: flex; flex-direction: column; }
.content.back > section.arch-block { margin: auto 0; }
.content.back > section:last-child { padding-bottom: 7mm; }
.foot { height: 13mm; display: flex; align-items: center; gap: 2mm; font-size: 8pt; color: #5C6873; }
.foot i { display: inline-block; width: 2.4mm; height: 2.4mm; border-radius: 50%; }
.foot .num { margin-left: auto; font-family: "Segoe UI Semibold"; }
h1 { font-family: "Segoe Print"; font-weight: 700; font-size: 24pt; line-height: 1.2; margin: 6mm 0 3mm; }
h2 { font-family: "Segoe Print"; font-weight: 700; font-size: 15pt; line-height: 1.25; margin: 0 0 1.6mm; }
p { font-size: 10.2pt; line-height: 1.5; margin: 0 0 2.4mm; }
p.lead { font-size: 11.5pt; }
a { color: #11567F; }
.content section + section { margin-top: 5mm; }
.print { background: #FFFFFF; padding: 2.2mm; border: 0.25mm solid #D3D3CB; box-shadow: 0.8mm 1.1mm 0 rgba(31, 42, 51, 0.16);
  position: relative; margin: 0; }
.print img { display: block; width: 100%; }
.print::before { content: ""; position: absolute; top: -2.4mm; left: 50%; width: 22mm; height: 5mm; margin-left: -11mm;
  background: rgba(230, 222, 194, 0.92); transform: rotate(-3deg); }
.mast { transform: rotate(-0.6deg); margin-top: 3mm; }
.acts { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm 4mm; margin-top: 2mm; }
.acts a { display: block; text-decoration: none; background: var(--t); border-radius: 2.5mm; padding: 3mm 4mm; color: #1F2A33;
  font-size: 10.2pt; line-height: 1.35; }
.acts b { display: block; font-family: "Segoe UI Semibold"; font-weight: 600; color: var(--d); font-size: 9pt; }
.act { display: flow-root; }
.act + .act { margin-top: 9mm; }
.act-head { display: flex; align-items: center; gap: 3.5mm; margin-bottom: 4mm; }
.act-head h2 { margin: 0; font-size: 17pt; }
.chip { background: var(--t); color: var(--d); font-family: "Segoe UI Semibold"; font-weight: 600; font-size: 9.5pt;
  border-radius: 2.5mm; padding: 1.2mm 3mm; white-space: nowrap; }
.act-row { display: flex; align-items: center; gap: 9mm; margin: 0 1mm 6mm; }
.act.right .act-row { flex-direction: row-reverse; }
.act .print { width: 110mm; flex: none; }
.act.left .print { transform: rotate(-1deg); }
.act.right .print { transform: rotate(1deg); }
.quote { font-family: "Segoe Print"; font-size: 12.5pt; line-height: 1.45; color: var(--d); margin: 0; }
.act p:not(.quote) { font-size: 10.5pt; }
.arch { width: 168mm; margin: 5mm 0 2mm 3mm; transform: rotate(-0.6deg); }
.caption { font-size: 8.5pt; color: #5C6873; margin: 3mm 0 0 2mm; }
.more { display: flex; gap: 12mm; align-items: flex-start; }
.more ul { list-style: none; margin: 0; padding: 0; flex: 1; }
.more li { font-size: 10.2pt; line-height: 1.4; margin-bottom: 2.6mm; }
.qr { width: 38mm; text-align: center; }
.qr .print { padding: 2.6mm; }
.qr .print::before { width: 16mm; margin-left: -8mm; }
.qr p { font-size: 8.5pt; color: #5C6873; margin-top: 3mm; line-height: 1.35; }
"""


def data_uri(path):
    mime = "image/png" if path.lower().endswith(".png") else "image/jpeg"
    with open(path, "rb") as f:
        return f"data:{mime};base64," + base64.b64encode(f.read()).decode()


def typo(text, lang):
    """Non-breaking spaces where a line break would look wrong (French punctuation, big numbers, units)."""
    if lang == "fr":
        text = text.replace("« ", "«\u00a0").replace(" »", "\u00a0»")
        text = re.sub(r" ([:;?!%])", "\u00a0\\1", text)
    text = re.sub(r"(\d) (\d{3})", "\\1\u00a0\\2", text)
    return text.replace(" M€", "\u00a0M€")


def inline(text, lang):
    out = markdown.markdown(typo(text, lang))
    out = out.replace('href="../README.md"', f'href="{REPO}#readme"')
    return re.sub(r"^<p>|</p>$", "", out)


def parse(md):
    title = re.search(r"^# (.+)$", md, re.M).group(1)
    sections = []
    for part in re.split(r"^## ", md, flags=re.M)[1:]:
        head, _, body = part.partition("\n")
        img = re.search(r'<img src="([^"]+)" alt="([^"]+)"', body)
        quote = re.search(r"^> (.+)$", body, re.M)
        body = re.sub(r"<img[^>]*>", "", re.sub(r"^> .+$", "", body, flags=re.M))
        paras = [p.strip() for p in re.split(r"\n\s*\n", body) if p.strip()]
        sections.append({"head": head.strip(), "img": img.groups() if img else None,
                         "quote": quote.group(1) if quote else None, "paras": paras})
    return title, sections


def act_html(s, n, lang):
    label, title = s["head"].split(" · ", 1)
    c, d, t = ACTS[n]
    src, alt = s["img"]
    img = data_uri(os.path.normpath(os.path.join(ROOT, "pitch", src)))
    paras = "".join(f"<p>{inline(p, lang)}</p>" for p in s["paras"])
    side = "left" if n % 2 else "right"
    return (f'<article class="act {side}" id="act-{n}" style="--d:#{d};--t:#{t}">'
            f'<div class="act-head"><span class="chip">{label}</span><h2>{inline(title, lang)}</h2></div>'
            f'<div class="act-row"><figure class="print"><img src="{img}" alt="{alt}"></figure>'
            f'<p class="quote">{inline(s["quote"], lang)}</p></div>{paras}</article>')


def page(n, total, inner, cls=""):
    return (f'<section class="page"><div class="content {cls}">{inner}</div>'
            f'<footer class="foot"><i style="background:#29B5E8"></i><i style="background:#117865"></i>'
            f'<span>{FOOTER}</span><span class="num">{n} / {total}</span></footer></section>')


def build(lang):
    with open(os.path.join(ROOT, "pitch", f"Operation-Powder-Day-pitch-{lang}.md"), encoding="utf-8") as f:
        title, sections = parse(f.read())
    w = WORDS[lang]
    intro, story, acts, wrap = sections[0], sections[1], sections[2:6], sections[6]
    short = title.split(", ", 1)[1]
    chips = "".join(
        f'<a href="#act-{n}" style="--d:#{ACTS[n][1]};--t:#{ACTS[n][2]}"><b>{s["head"].split(" · ")[0]}</b>'
        f'{inline(s["head"].split(" · ", 1)[1], lang)}</a>' for n, s in enumerate(acts, 1))
    p1 = (f'<figure class="print mast"><img src="{data_uri(os.path.join(ROOT, "docs", "banner.jpg"))}" '
          f'alt="Operation Powder Day: Snowflake and Microsoft Fabric share one copy of the data in OneLake"></figure>'
          f'<h1>{short[0].upper() + short[1:]}</h1>'
          f'<section><h2>{intro["head"]}</h2>' + "".join(f'<p class="lead">{inline(p, lang)}</p>' for p in intro["paras"]) +
          f'</section><section><h2>{story["head"]}</h2>' + "".join(f"<p>{inline(p, lang)}</p>" for p in story["paras"]) +
          f'</section><section><h2>{w["acts"]}</h2><div class="acts">{chips}</div></section>')
    p2 = act_html(acts[0], 1, lang) + act_html(acts[1], 2, lang)
    p3 = act_html(acts[2], 3, lang) + act_html(acts[3], 4, lang)
    # the resources block below replaces the Markdown's last line, which points to the video in the README
    wrap_paras = [p for p in wrap["paras"] if "README" not in p]
    qr = segno.make(REPO, error="m").svg_data_uri(scale=6, border=0, dark="#1F2A33")
    links = "".join(f'<li><a href="{u}">{typo(label, lang)}</a></li>' for label, u in w["links"])
    p4 = (f'<section><h2>{wrap["head"]}</h2>' + "".join(f"<p>{inline(p, lang)}</p>" for p in wrap_paras) +
          f'</section><section class="arch-block"><figure class="print arch">'
          f'<img src="{data_uri(os.path.join(ROOT, "docs", "architecture.png"))}" alt="{w["arch"]}"></figure>'
          f'<p class="caption">{typo(w["arch"], lang)}</p></section>'
          f'<section><h2>{w["more"]}</h2><div class="more"><ul>{links}</ul>'
          f'<div class="qr"><figure class="print"><img src="{qr}" alt="QR code: {REPO}"></figure>'
          f'<p>github.com/fredgis/<br>SnowOperationPoudreuse</p></div></div>'
          f'<p class="caption">{typo(w["scan"], lang)}</p></section>')
    pages = [(p1, ""), (p2, ""), (p3, ""), (p4, "back")]
    body = "".join(page(i, len(pages), inner, cls) for i, (inner, cls) in enumerate(pages, 1))
    return (f'<!doctype html><html lang="{lang}"><head><meta charset="utf-8"><title>{title}</title>'
            f'<style>{CSS}</style></head><body>{body}</body></html>')


def main():
    failed = False
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="msedge")
        page = browser.new_page()
        for lang in ("en", "fr"):
            page.set_content(build(lang), wait_until="load")
            page.evaluate("document.fonts.ready")
            fonts = page.evaluate("['Segoe UI', 'Segoe Print'].map(f => document.fonts.check(`12px \"${f}\"`))")
            # a page that overflows, or that does not start exactly one page height after the previous one, prints
            # an extra blank sheet
            over = page.evaluate("""[...document.querySelectorAll('.page')].map((p, i) =>
                [i + 1, Math.max(p.querySelector('.content').scrollHeight - p.querySelector('.content').clientHeight,
                                 Math.abs(p.offsetTop - i * p.offsetHeight))]).filter(([, d]) => d > 1)""")
            if over or not all(fonts):
                print(f"{lang}: content overflows its page {over}" if over else f"{lang}: fonts missing {fonts}")
                failed = True
                continue
            out = os.path.join(ROOT, "pitch", f"Operation-Powder-Day-pitch-{lang}.pdf")
            page.pdf(path=out, prefer_css_page_size=True, print_background=True)
            print("written:", os.path.normpath(out))
        browser.close()
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
