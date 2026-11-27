// "Fabric Notes" toolkit shared by the deck builders: palette, real font metrics, hand-drawn layers (rough.js),
// measured text boxes and slide furniture. Every text box is measured with the real Windows fonts so the
// builders can warn about overflow before PowerPoint renders anything (deck\qa_deck.py checks the result).
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const rough = require("roughjs/bundled/rough.cjs.js");
const opentype = require("opentype.js");

const W = 13.333, H = 7.5, M = 0.6, DPI = 200;

// Fabric Notes paper and ink + Snowflake blues, Fabric greens, Power BI gold, AI purple
const C = {
  paper: "F4F4F1", dot: "D8D8D2", ink: "1F2A33", soft: "5C6873", line: "C5CDD3",
  snow: "29B5E8", snowDark: "11567F", snowTint: "E4F5FC", snowShadow: "C4E8F7",
  fab: "117865", fabDark: "0B5A4B", fabTint: "E2F4EE", fabShadow: "BDE5D7", mint: "CFF1E5",
  lake: "1A7297", lakeTint: "E1F0F6", lakeShadow: "C2E0EC",
  pbi: "C99A00", pbiDark: "7A5600", pbiTint: "FFF3CC", pbiShadow: "F0DC9A",
  ai: "7254A3", aiDark: "553C80", aiTint: "EEE7F8", aiShadow: "D8CCEE",
  hi: "FFE27A", note: "FFF4C7", noteShadow: "EADFA8", white: "FFFFFF", neutralShadow: "DCDCD5", warn: "B03A2E",
};
const HAND = "Segoe Print", UI = "Segoe UI", UIS = "Segoe UI Semibold", MONO = "Consolas";
// One vocabulary for both decks (guide and loop): act titles, item names, footer.
const NAMES = {
  demo: "Operation Powder Day",
  resort: "Val Poudreuse",
  report: "Powder Day Control Room",
  acts: { 1: "Snowflake writes, Fabric reads", 2: "Fabric writes, Snowflake reads", 3: "AI on both sides", 4: "A promo goes live in Power BI" },
  footer: "Operation Powder Day  ·  Snowflake × Microsoft Fabric",
};
const ACT = {
  1: { c: C.snow, dark: C.snowDark, tint: C.snowTint, shadow: C.snowShadow },
  2: { c: C.fab, dark: C.fabDark, tint: C.fabTint, shadow: C.fabShadow },
  3: { c: C.ai, dark: C.aiDark, tint: C.aiTint, shadow: C.aiShadow },
  4: { c: C.pbi, dark: C.pbiDark, tint: C.pbiTint, shadow: C.pbiShadow },
};

// ---------- font metrics (real Windows fonts) ----------
const FONT_FILES = {
  "Segoe UI|0": "segoeui.ttf", "Segoe UI|1": "segoeuib.ttf", "Segoe UI Semibold|0": "seguisb.ttf", "Segoe UI Semibold|1": "seguisb.ttf",
  "Segoe Print|0": "segoepr.ttf", "Segoe Print|1": "segoeprb.ttf", "Consolas|0": "consola.ttf", "Consolas|1": "consolab.ttf",
};
const fonts = {};
const font = (face, bold) => {
  const k = `${face}|${bold ? 1 : 0}`;
  return fonts[k] || (fonts[k] = opentype.loadSync(path.join("C:/Windows/Fonts", FONT_FILES[k])));
};
const textW = (t, face, size, bold = false, cs = 0) => (font(face, bold).getAdvanceWidth(t, size) + cs * Math.max(0, [...t].length - 1)) / 72;
// PowerPoint lays out a "single" line as 1.2 x the font size, baseline about 0.875 em below the line top (measured on renders).
const lineH = (face, size) => 1.2 * size / 72;
const baseline = size => 0.875 * size / 72;
const capH = (face, size, bold = false) => { const f = font(face, bold); return (f.tables.os2.sCapHeight || 0.7 * f.unitsPerEm) / f.unitsPerEm * size / 72; };
function wrap(text, face, size, bold, width, cs = 0) {
  const lines = [];
  for (const para of String(text).split("\n")) {
    let cur = "";
    for (const word of para.split(" ")) {
      const t = cur ? `${cur} ${word}` : word;
      if (!cur || textW(t, face, size, bold, cs) <= width) cur = t;
      else { lines.push(cur); cur = word; }
    }
    lines.push(cur);
  }
  return lines;
}
const fitSize = (t, face, bold, width, max, min) => { let s = max; while (s > min && textW(t, face, s, bold) > width) s -= 0.5; return s; };

// ---------- hand-drawn layer (rough.js -> SVG -> PNG), always placed BEHIND text and icons ----------
const gen = rough.generator();
class Sketch {
  constructor(n) { this.items = []; this.seed = n * 1000; this.segs = []; }
  px(v) { return v * DPI; }
  opts(o) {
    return {
      roughness: o.rough ?? 0.75, bowing: o.bow ?? 0.6, seed: ++this.seed, disableMultiStroke: true, disableMultiStrokeFill: true,
      stroke: o.s ? `#${o.s}` : "none", strokeWidth: (o.sw ?? 1.4) * DPI / 72,
      fill: o.f ? `#${o.f}` : undefined, fillStyle: "solid",
    };
  }
  add(drawable, o, segs) {
    this.items.push({ drawable, opacity: o.op, dash: o.dash });
    if (o.s && o.qa !== false) this.segs.push(...segs);
    return this;
  }
  rect(x, y, w, h, o = {}) {
    return this.add(gen.rectangle(this.px(x), this.px(y), this.px(w), this.px(h), this.opts(o)), o,
      [[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]]);
  }
  card(x, y, w, h, o = {}) {
    if (o.shadow) this.rect(x + 0.04, y + 0.05, w, h, { f: o.shadow, rough: 0.5, qa: false });
    return this.rect(x, y, w, h, o);
  }
  ellipse(cx, cy, w, h, o = {}) {
    const segs = [];
    for (let i = 0; i < 24; i++) {
      const a1 = (i / 24) * 2 * Math.PI, a2 = ((i + 1) / 24) * 2 * Math.PI;
      segs.push([cx + (w / 2) * Math.cos(a1), cy + (h / 2) * Math.sin(a1), cx + (w / 2) * Math.cos(a2), cy + (h / 2) * Math.sin(a2)]);
    }
    return this.add(gen.ellipse(this.px(cx), this.px(cy), this.px(w), this.px(h), this.opts(o)), o, segs);
  }
  circle(cx, cy, d, o = {}) { return this.ellipse(cx, cy, d, d, o); }
  poly(pts, o = {}) {
    const segs = pts.map((p, i) => [p[0], p[1], pts[(i + 1) % pts.length][0], pts[(i + 1) % pts.length][1]]);
    return this.add(gen.polygon(pts.map(([a, b]) => [this.px(a), this.px(b)]), this.opts(o)), o, segs);
  }
  line(x1, y1, x2, y2, o = {}) { return this.add(gen.line(this.px(x1), this.px(y1), this.px(x2), this.px(y2), this.opts(o)), o, [[x1, y1, x2, y2]]); }
  curve(pts, o = {}) {
    const segs = pts.slice(1).map((p, i) => [pts[i][0], pts[i][1], p[0], p[1]]);
    return this.add(gen.curve(pts.map(([a, b]) => [this.px(a), this.px(b)]), this.opts(o)), o, segs);
  }
  arrow(x1, y1, x2, y2, o = {}) {
    const a = Math.atan2(y2 - y1, x2 - x1), L = o.head ?? 0.17, sp = 0.42;
    this.line(x1, y1, x2 - L * 0.7 * Math.cos(a), y2 - L * 0.7 * Math.sin(a), o);
    const p1 = [x2 - L * Math.cos(a - sp), y2 - L * Math.sin(a - sp)], p2 = [x2 - L * Math.cos(a + sp), y2 - L * Math.sin(a + sp)];
    return this.poly([[x2, y2], p1, p2], { s: o.s, f: o.s, sw: 1, rough: 0.3, qa: o.qa });
  }
  highlight(x, y, w, h, color = C.hi) { return this.rect(x, y, w, h, { f: color, rough: 0.9, bow: 0.5, op: 0.9 }); }
  checkbox(x, y, s) { return this.rect(x, y, s, s, { s: C.ink, sw: 1.2, rough: 0.5 }); }
  snowflake(cx, cy, r, color) {
    for (const a of [0, 60, 120]) {
      const t = (a * Math.PI) / 180;
      this.line(cx - r * Math.cos(t), cy - r * Math.sin(t), cx + r * Math.cos(t), cy + r * Math.sin(t), { s: color, sw: 1.1, rough: 0.3, qa: false });
    }
    return this;
  }
  async png() {
    const parts = this.items.map(({ drawable, opacity, dash }) => {
      const g = gen.toPaths(drawable).map(p => {
        const da = dash && p.fill === undefined || (dash && p.fill === "none") ? ` stroke-dasharray="${dash.map(v => v * DPI / 72).join(" ")}"` : "";
        return `<path d="${p.d}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" fill="${p.fill || "none"}" stroke-linecap="round" stroke-linejoin="round"${da}/>`;
      }).join("");
      return opacity ? `<g opacity="${opacity}">${g}</g>` : g;
    });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${this.px(W)}" height="${this.px(H)}">${parts.join("")}</svg>`;
    return "image/png;base64," + (await sharp(Buffer.from(svg)).png().toBuffer()).toString("base64");
  }
}

// ---------- deck / page plumbing ----------
const iconCache = {};
async function iconData(Comp, color) {
  const k = `${Comp.name}|${color}`;
  if (!iconCache[k]) {
    const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(Comp, { color: `#${color}`, size: "256" }));
    iconCache[k] = "image/png;base64," + (await sharp(Buffer.from(svg)).png().toBuffer()).toString("base64");
  }
  return iconCache[k];
}

async function paperBackground() {
  const w = 1600, h = 900, step = 24;
  let dots = "";
  for (let y = step; y < h; y += step) for (let x = step; x < w; x += step) dots += `<circle cx="${x}" cy="${y}" r="1.1" fill="#${C.dot}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#${C.paper}"/>${dots}</svg>`;
  return "image/png;base64," + (await sharp(Buffer.from(svg)).png().toBuffer()).toString("base64");
}

async function newDeck(pptxgen, title) {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_WIDE";
  pres.author = "Operation Powder Day";
  pres.title = title;
  return { pres, geo: [], bg: await paperBackground() };
}

// Writes the pptx (or "<name>-new.pptx" when PowerPoint holds a lock) and the geometry used by qa_deck.py.
async function writeDeck(deck, out, geoFile) {
  fs.mkdirSync(path.dirname(geoFile), { recursive: true });
  fs.writeFileSync(geoFile, JSON.stringify(deck.geo));
  let target = out;
  try { fs.closeSync(fs.openSync(out, "a")); } catch { target = out.replace(".pptx", "-new.pptx"); console.warn("  deck is open in PowerPoint, writing", target); }
  await deck.pres.writeFile({ fileName: target });
  console.log("written:", target);
  return target;
}

class Page {
  constructor(deck, n) {
    this.deck = deck; this.n = n; this.slide = deck.pres.addSlide(); this.slide.background = { data: deck.bg };
    this.sk = new Sketch(n); this.layers = []; this.texts = []; this.imgs = []; this.geo = { slide: n, texts: [], icons: [] };
  }
  // paras: string or [{text, face, size, bold, color, italic, bullet, after}] ; base: defaults + box options (name = shape name)
  text(x, y, w, h, paras, base = {}) {
    const b = Object.assign({ face: UI, size: 14, color: C.ink, bold: false, align: "left", valign: "top", ls: 1 }, base);
    const list = (Array.isArray(paras) ? paras : [paras]).map(p => (typeof p === "string" ? { text: p } : p));
    let est = 0;
    const runs = [];
    list.forEach((p, i) => {
      const s = Object.assign({}, b, p);
      const parts = p.runs ? p.runs.map(r => Object.assign({}, s, r)) : [s];
      s.text = parts.map(r => r.text).join("");
      const avail = w - (s.bullet ? 0.24 : 0);
      const lines = wrap(s.text, s.face, s.size, s.bold, avail, s.cs || 0);
      est += lines.length * lineH(s.face, s.size, s.bold) * s.ls + (i < list.length - 1 ? (s.after || 0) / 72 : 0);
      if (lines.some(l => textW(l, s.face, s.size, s.bold, s.cs || 0) > avail + 0.01)) console.warn(`  [slide ${this.n}] word wider than box: "${s.text.slice(0, 40)}"`);
      parts.forEach((r, j) => {
        const o = { fontFace: r.face, fontSize: r.size, bold: r.bold, italic: !!r.italic, color: r.color };
        if (j === parts.length - 1 && i < list.length - 1) o.breakLine = true;
        if (j === 0) {
          if (s.bullet) o.bullet = { indent: 17 };
          if (s.after) o.paraSpaceAfter = s.after;
          if (s.ls !== 1) o.lineSpacingMultiple = s.ls;
          if (p.align) o.align = p.align;
        }
        if (r.cs) o.charSpacing = r.cs;
        runs.push({ text: r.text, options: o });
      });
      p.text = s.text;
    });
    if (est > h + 0.02) console.warn(`  [slide ${this.n}] may overflow (${est.toFixed(2)} in > ${h.toFixed(2)} in): "${list[0].text.slice(0, 50)}"`);
    const opts = { x, y, w, h, margin: 0, align: b.align, valign: b.valign, rotate: b.rotate || 0, fit: "none", wrap: true };
    if (b.name) opts.objectName = b.name;
    this.texts.push({ runs, opts });
    this.geo.texts.push({ x, y, w, h, est, ov: !!b.ov, text: list.map(p => p.text).join(" | ").slice(0, 70) });
    return est;
  }
  icon(Comp, color, x, y, s, name) {
    this.imgs.push({ p: iconData(Comp, color), x, y, w: s, h: s, name });
    this.geo.icons.push([x, y, s, s]);
  }
  // Any picture (photo, screenshot, QR code). qa: the rectangle that text must not cover, or false.
  picture(data, x, y, w, h, o = {}) {
    this.imgs.push({ p: Promise.resolve(data), x, y, w, h, name: o.name, rotate: o.rotate });
    if (o.qa !== false) this.geo.icons.push(o.qa || [x, y, w, h]);
  }
  // A separate full-slide hand-drawn layer, so that PowerPoint can animate it on its own (shape name = name).
  layer(name) {
    const sk = new Sketch(this.n * 10 + this.layers.length + 1);
    this.layers.push({ name, sk });
    return sk;
  }
  async finish(notes) {
    this.slide.addImage({ data: await this.sk.png(), x: 0, y: 0, w: W, h: H });
    for (const { name, sk } of this.layers) this.slide.addImage({ data: await sk.png(), x: 0, y: 0, w: W, h: H, objectName: name });
    for (const im of this.imgs) {
      const o = { data: await im.p, x: im.x, y: im.y, w: im.w, h: im.h };
      if (im.name) o.objectName = im.name;
      if (im.rotate) o.rotate = im.rotate;
      this.slide.addImage(o);
    }
    for (const t of this.texts) this.slide.addText(t.runs, t.opts);
    if (notes) this.slide.addNotes(notes);
    this.geo.segs = [...this.sk.segs, ...this.layers.flatMap(l => l.sk.segs)];
    this.deck.geo.push(this.geo);
  }
}

// ---------- shared slide furniture ----------
function header(p, kicker, title, color, titleW = W - 2 * M) {
  p.text(M, 0.4, 9, 0.32, kicker, { face: UIS, size: 13, color });
  p.text(M, 0.7, titleW, 0.75, title, { face: HAND, bold: true, size: fitSize(title, HAND, true, titleW, 28, 22) });
}
function footer(p, text, total) {
  p.sk.circle(M + 0.07, 7.02, 0.13, { f: C.snow, qa: false }).circle(M + 0.27, 7.02, 0.13, { f: C.fab, qa: false });
  p.text(M + 0.45, 6.88, 8, 0.28, text, { face: UI, size: 9.5, color: C.soft, valign: "middle" });
  if (total) p.text(W - M - 1.2, 6.88, 1.2, 0.28, `${String(p.n).padStart(2, "0")} / ${total}`, { face: UIS, size: 9.5, color: C.soft, align: "right", valign: "middle" });
}
// Rounded "pill" with an optional icon; returns its width. Right-aligned when x is null.
function pill(p, x, y, label, o) {
  const size = o.size || 13, tw = textW(label, UIS, size), iw = o.icon ? 0.24 + 0.1 : 0, h = o.h || 0.46;
  const w = 0.24 + iw + tw + 0.24;
  if (x === null) x = W - M - w;
  p.sk.rect(x, y, w, h, { s: o.s, f: o.f, sw: 1.2, rough: 0.6 });
  if (o.icon) p.icon(o.icon, o.dark, x + 0.24, y + (h - 0.24) / 2, 0.24);
  p.text(x + 0.24 + iw, y, tw + 0.08, h, label, { face: UIS, size, color: o.dark, valign: "middle" });
  return w;
}
function badge(p, cx, cy, d, n, fill) {
  p.sk.circle(cx, cy, d, { f: fill, s: fill, sw: 1, rough: 0.5 });
  p.text(cx - d / 2, cy - d / 2, d, d, String(n), { face: UI, bold: true, size: d > 0.55 ? 20 : 14, color: C.white, align: "center", valign: "middle" });
}
function iconBadge(p, cx, cy, d, Comp, color, stroke = color) {
  p.sk.circle(cx, cy, d, { f: C.white, s: stroke, sw: 1.3 });
  p.icon(Comp, color, cx - d * 0.29, cy - d * 0.29, d * 0.58);
}
function cardHeader(p, x, y, w, Comp, iconColor, title, titleColor, sub) {
  iconBadge(p, x + 0.58, y + 0.58, 0.68, Comp, iconColor);
  p.text(x + 1.07, y + 0.2, w - 1.3, 0.5, title, { face: HAND, bold: true, size: fitSize(title, HAND, true, w - 1.3, 18, 14), color: titleColor, valign: "middle" });
  if (sub) p.text(x + 1.07, y + 0.7, w - 1.3, 0.3, sub, { face: UI, size: 12, color: C.soft });
}
function chips(p, x, y, maxW, names, stroke, color) {
  let cx = x, cy = y;
  for (const n of names) {
    const w = textW(n, MONO, 11.5) + 0.3;
    if (cx + w > x + maxW) { cx = x; cy += 0.46; }
    p.sk.rect(cx, cy, w, 0.36, { s: stroke, f: C.white, sw: 1.1, rough: 0.5 });
    p.text(cx, cy, w, 0.36, n, { face: MONO, size: 11.5, color, align: "center", valign: "middle" });
    cx += w + 0.12;
  }
  return cy + 0.36;
}
// Centered sentence with a highlighter stroke behind its lower part (sk: the layer to draw on).
function highlightLine(p, y, text, size = 17, face = HAND, sk = p.sk) {
  const tw = Math.min(textW(text, face, size, true), W - 2 * M - 0.3), h = lineH(face, size) + 0.1;
  const base = y + 0.05 + baseline(size), cap = capH(face, size, true);
  sk.highlight(W / 2 - tw / 2 - 0.15, base - cap * 0.75, tw + 0.3, cap * 0.75 + 0.06);
  p.text(M, y, W - 2 * M, h, text, { face, bold: true, size, align: "center", valign: "middle" });
}

module.exports = {
  W, H, M, DPI, C, HAND, UI, UIS, MONO, ACT, NAMES,
  textW, lineH, baseline, capH, wrap, fitSize,
  Sketch, Page, iconData, paperBackground, newDeck, writeDeck,
  header, footer, pill, badge, iconBadge, cardHeader, chips, highlightLine,
};
