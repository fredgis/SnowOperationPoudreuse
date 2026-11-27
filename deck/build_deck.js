// Builds the "Operation Powder Day" demo guide: Fabric Notes look (dotted paper, handwritten titles,
// hand-drawn strokes) on a strict, professional grid. Every text box is measured with the real font metrics.
// Usage: node build_deck.js   (NODE_PATH = global node_modules with pptxgenjs, sharp, react, react-dom, react-icons)
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const sharp = require("sharp");
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const rough = require("roughjs/bundled/rough.cjs.js");
const opentype = require("opentype.js");
const fa = require("react-icons/fa");
const si = require("react-icons/si");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "Operation-Powder-Day-demo-guide.pptx");
const GEO = path.join(__dirname, "render", "geometry.json");
const W = 13.333, H = 7.5, M = 0.6, DPI = 200, TOTAL = 13;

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

class Page {
  constructor(deck, n) {
    this.deck = deck; this.n = n; this.slide = deck.pres.addSlide(); this.slide.background = { data: deck.bg };
    this.sk = new Sketch(n); this.texts = []; this.imgs = []; this.geo = { slide: n, texts: [], icons: [] };
  }
  // paras: string or [{text, face, size, bold, color, italic, bullet, after}] ; base: defaults + box options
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
    this.texts.push({ runs, opts: { x, y, w, h, margin: 0, align: b.align, valign: b.valign, rotate: b.rotate || 0, fit: "none", wrap: true } });
    this.geo.texts.push({ x, y, w, h, est, ov: !!b.ov, text: list.map(p => p.text).join(" | ").slice(0, 70) });
    return est;
  }
  icon(Comp, color, x, y, s) { this.imgs.push({ p: iconData(Comp, color), x, y, w: s, h: s }); this.geo.icons.push([x, y, s, s]); }
  async finish(notes) {
    this.slide.addImage({ data: await this.sk.png(), x: 0, y: 0, w: W, h: H });
    for (const im of this.imgs) this.slide.addImage({ data: await im.p, x: im.x, y: im.y, w: im.w, h: im.h });
    for (const t of this.texts) this.slide.addText(t.runs, t.opts);
    if (notes) this.slide.addNotes(notes);
    this.geo.segs = this.sk.segs;
    this.deck.geo.push(this.geo);
  }
}

// ---------- shared slide furniture ----------
function header(p, kicker, title, color, titleW = W - 2 * M) {
  p.text(M, 0.42, 9, 0.3, kicker.toUpperCase(), { face: UIS, size: 11, color, cs: 2 });
  p.text(M, 0.7, titleW, 0.75, title, { face: HAND, bold: true, size: fitSize(title, HAND, true, titleW, 28, 22) });
}
function footer(p) {
  p.sk.circle(M + 0.07, 7.02, 0.13, { f: C.snow, qa: false }).circle(M + 0.27, 7.02, 0.13, { f: C.fab, qa: false });
  p.text(M + 0.45, 6.88, 7, 0.28, "Operation Powder Day  ·  Snowflake × Microsoft Fabric", { face: UI, size: 9.5, color: C.soft, valign: "middle" });
  p.text(W - M - 1.2, 6.88, 1.2, 0.28, `${String(p.n).padStart(2, "0")} / ${TOTAL}`, { face: UIS, size: 9.5, color: C.soft, align: "right", valign: "middle" });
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
function highlightLine(p, y, text, size = 17, face = HAND) {
  const tw = Math.min(textW(text, face, size, true), W - 2 * M - 0.3), h = lineH(face, size) + 0.1;
  const base = y + 0.05 + baseline(size), cap = capH(face, size, true);
  p.sk.highlight(W / 2 - tw / 2 - 0.15, base - cap * 0.75, tw + 0.3, cap * 0.75 + 0.06);
  p.text(M, y, W - 2 * M, h, text, { face, bold: true, size, align: "center", valign: "middle" });
}

// ---------- slides ----------
async function main() {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_WIDE";
  pres.author = "Operation Powder Day";
  pres.title = "Operation Powder Day - Snowflake x Microsoft Fabric demo guide";
  const deck = { pres, geo: [], bg: await paperBackground() };
  let n = 0;
  const page = () => new Page(deck, ++n);

  // 1 ---------- Title
  {
    const p = page(), sk = p.sk;
    let x = M;
    const by = 1.4, t1 = "Snowflake", t2 = "Microsoft Fabric";
    p.icon(si.SiSnowflake, C.snow, x, by, 0.42); x += 0.56;
    p.text(x, by - 0.04, textW(t1, UIS, 15) + 0.1, 0.5, t1, { face: UIS, size: 15, color: C.snowDark, valign: "middle" }); x += textW(t1, UIS, 15) + 0.22;
    p.text(x, by - 0.04, 0.3, 0.5, "×", { face: UI, size: 16, color: C.soft, valign: "middle", align: "center" }); x += 0.42;
    p.icon(fa.FaLayerGroup, C.fab, x, by, 0.42); x += 0.56;
    p.text(x, by - 0.04, textW(t2, UIS, 15) + 0.1, 0.5, t2, { face: UIS, size: 15, color: C.fabDark, valign: "middle" });
    p.text(M, 2.17, 6.6, 0.32, "LIVE DEMO GUIDE", { face: UIS, size: 12, color: C.soft, cs: 3 });
    const opTop = 2.43, opBase = opTop + baseline(40);
    p.text(M, opTop, 6.6, lineH(HAND, 40), "Operation", { face: HAND, bold: true, size: 40, ov: true });
    const pd = 54, pdW = textW("Powder Day", HAND, pd, true), cap = capH(HAND, pd, true);
    const pdBase = opBase + 0.26 + cap, pdTop = pdBase - baseline(pd);
    sk.highlight(M + 0.1, pdBase - cap * 0.42, pdW - 0.32, cap * 0.42 + 0.06);
    p.text(M, pdTop, 6.8, lineH(HAND, pd), "Powder Day", { face: HAND, bold: true, size: pd, ov: true });
    const subY = pdBase + 0.45, sub = "One copy of data. Two engines. Zero pipelines.";
    p.text(M, subY, 6.7, 0.45, sub, { face: UI, size: fitSize(sub, UI, false, 6.6, 21, 16), color: C.ink });
    let cx = M;
    for (const label of ["4 acts", "about 9 minutes", "100% live"]) cx += pill(p, cx, subY + 0.75, label, { s: C.soft, f: C.white, dark: C.ink, size: 13 }) + 0.16;
    p.text(M, 6.3, 6.6, 0.42, "Val Poudreuse is a fictional ski resort. The platforms are real.", { face: HAND, size: 13, color: C.soft });
    // illustration: two peaks with ski tracks, OneLake at their feet holding both engines
    sk.poly([[9.95, 4.95], [11.35, 2.25], [12.7, 4.95]], { f: "E6EEF3", s: "6F8899", sw: 1.4, qa: false });
    sk.poly([[11.35, 2.25], [11.0, 2.92], [11.16, 2.8], [11.3, 3.0], [11.48, 2.82], [11.68, 2.92]], { f: C.white, s: "6F8899", sw: 1.2, qa: false });
    sk.poly([[7.85, 4.95], [9.8, 1.6], [11.75, 4.95]], { f: "D5E4EE", s: "4F6B7D", sw: 1.5, qa: false });
    sk.poly([[9.8, 1.6], [9.27, 2.51], [9.48, 2.37], [9.66, 2.62], [9.86, 2.4], [10.08, 2.61], [10.33, 2.51]], { f: C.white, s: "4F6B7D", sw: 1.2, qa: false });
    sk.curve([[9.95, 2.8], [9.7, 3.3], [10.2, 3.8], [9.95, 4.3], [10.35, 4.8]], { s: "7F9AAB", sw: 1.3, dash: [4, 4], qa: false });
    sk.curve([[10.05, 2.8], [9.82, 3.3], [10.32, 3.8], [10.07, 4.3], [10.47, 4.8]], { s: "7F9AAB", sw: 1.3, dash: [4, 4], qa: false });
    sk.ellipse(10.28, 5.32, 4.3, 0.95, { f: C.mint, s: C.fab, sw: 1.6, qa: false });
    p.text(9.18, 5.04, 2.2, 0.56, "OneLake", { face: HAND, bold: true, size: 19, color: C.fabDark, align: "center", valign: "middle" });
    iconBadge(p, 8.78, 5.32, 0.56, si.SiSnowflake, C.snow);
    iconBadge(p, 11.78, 5.32, 0.56, fa.FaLayerGroup, C.fab);
    await p.finish("Opening line: \"Today, a ski resort. Snowflake runs the business side, Fabric runs the mountain. And they share ONE copy of the data.\"\n" +
      "Promise the audience: no slides during the demo itself, only live product. This deck is your crib sheet.");
  }

  // 2 ---------- The story
  {
    const p = page(), sk = p.sk;
    header(p, "The story", "Val Poudreuse: two teams, one mountain of data", C.soft);
    const cols = [
      { x: M, a: ACT[1], icon: si.SiSnowflake, title: "Snowflake team", sub: "Runs the business side",
        stats: [["157K", "pass sales"], ["€33M", "revenue"], ["20K", "customers"]], label: "ICEBERG TABLES · WRITTEN BY SNOWFLAKE",
        tables: ["SKI_PASSES", "PASS_SALES", "CUSTOMERS", "PROMOTIONS", "REVIEWS"] },
      { x: W - M - 5.3, a: ACT[2], icon: fa.FaLayerGroup, title: "Fabric team", sub: "Runs the mountain and the BI",
        stats: [["723K", "lift scans"], ["10.2 min", "avg wait"], ["Live", "Power BI report"]], label: "DELTA TABLES · WRITTEN BY SPARK",
        tables: ["lifts", "lift_scans", "weather", "calendar"] },
    ];
    const y = 1.8, w = 5.3, h = 4.0, sw = (w - 0.6) / 3;
    const statSize = Math.min(...cols.flatMap(c => c.stats.map(([v]) => fitSize(v, UI, true, sw - 0.15, 28, 18))));
    for (const c of cols) {
      sk.card(c.x, y, w, h, { s: c.a.c, f: c.a.tint, shadow: c.a.shadow, sw: 1.5 });
      cardHeader(p, c.x, y, w, c.icon, c.a.c, c.title, c.a.dark, c.sub);
      c.stats.forEach(([v, l], i) => {
        p.text(c.x + 0.3 + i * sw, y + 1.3, sw - 0.1, 0.55, v, { face: UI, bold: true, size: statSize, color: c.a.dark });
        p.text(c.x + 0.3 + i * sw, y + 1.86, sw - 0.1, 0.3, l, { face: UI, size: 12, color: C.soft });
      });
      p.text(c.x + 0.3, y + 2.5, w - 0.6, 0.3, c.label, { face: UIS, size: 10, color: C.soft, cs: 1.5 });
      chips(p, c.x + 0.3, y + 2.88, w - 0.6, c.tables, c.a.c, c.a.dark);
    }
    const gl = M + w, gr = W - M - w;
    sk.arrow(gl + 0.2, 3.5, gr - 0.2, 3.5, { s: C.ai, sw: 1.8 });
    sk.arrow(gr - 0.2, 4.1, gl + 0.2, 4.1, { s: C.ai, sw: 1.8 });
    p.text(gl, 2.98, gr - gl, 0.4, "share", { face: HAND, bold: true, size: 13, color: C.aiDark, align: "center", valign: "bottom" });
    p.text(gl, 4.22, gr - gl, 0.4, "no copy", { face: HAND, bold: true, size: 13, color: C.aiDark, align: "center" });
    highlightLine(p, 6.08, "Each team keeps its engine. Nobody copies anything.");
    footer(p);
    await p.finish("Set the scene. The resort is fictional but the setup is real: two teams, two platforms, one lake.\n" +
      "Snowflake: commercial data (passes, sales, customers, promotions, reviews). Fabric: operations (lift scans, wait times, weather) and BI.\n" +
      "Key line: \"In most companies this is where you build pipelines. Here, nobody copies anything.\"");
  }

  // 3 ---------- How it works
  {
    const p = page(), sk = p.sk;
    header(p, "How it works", "One lake, two open table formats", C.soft);
    const y = 1.8, h = 3.9, w = 3.0;
    const cols = [
      { x: M, s: C.snow, dark: C.snowDark, tint: C.snowTint, shadow: C.snowShadow, icon: si.SiSnowflake, title: "Snowflake",
        a: ["STATION", "Iceberg tables written by Snowflake"], b: ["FABRIC_OPS", "Catalog-linked database: Fabric tables seen as Iceberg"] },
      { x: (W - w) / 2, s: C.lake, dark: C.lake, tint: C.lakeTint, shadow: C.lakeShadow, icon: fa.FaWater, title: "OneLake",
        a: ["Item STATION", "Iceberg files + a virtual Delta log"], b: ["Lakehouse LH_STATION", "Delta tables + virtual Iceberg metadata"] },
      { x: W - M - w, s: C.fab, dark: C.fabDark, tint: C.fabTint, shadow: C.fabShadow, icon: fa.FaLayerGroup, title: "Microsoft Fabric",
        a: ["SQL endpoint · Power BI", "Query the Snowflake tables in place"], b: ["Spark notebook", "Writes Delta tables: lifts, scans, weather"] },
    ];
    const rowA = { y: y + 1.12, h: 1.12 }, rowB = { y: y + 2.5, h: 1.18 };
    for (const c of cols) {
      sk.card(c.x, y, w, h, { s: c.s, f: c.tint, shadow: c.shadow, sw: 1.5 });
      iconBadge(p, c.x + 0.52, y + 0.52, 0.6, c.icon, c.s);
      p.text(c.x + 0.95, y + 0.24, w - 1.1, 0.5, c.title, { face: HAND, bold: true, size: fitSize(c.title, HAND, true, w - 1.1, 18, 14), color: c.dark, valign: "middle" });
      for (const [r, [t, d]] of [[rowA, c.a], [rowB, c.b]]) {
        sk.rect(c.x + 0.2, r.y, w - 0.4, r.h, { s: c.s, f: C.white, sw: 1.1, rough: 0.5 });
        p.text(c.x + 0.36, r.y + 0.12, w - 0.72, r.h - 0.2, [{ text: t, face: UIS, size: 13.5, color: c.dark, after: 2 }, { text: d, size: 12 }]);
      }
    }
    const gaps = [[M + w, (W - w) / 2], [(W + w) / 2, W - M - w]];
    const flow = (gap, yy, dir, act, label) => {
      const [l, r] = gap, a = ACT[act], x1 = dir > 0 ? l - 0.12 : r + 0.12, x2 = dir > 0 ? r + 0.12 : l - 0.12;
      sk.arrow(x1, yy, x2, yy, { s: a.dark, sw: 1.8 });
      p.text(l + 0.05, yy - 0.66, r - l - 0.1, 0.52, [{ text: `ACT ${act}`, face: UIS, size: 9.5, color: a.dark, cs: 1.5 }, { text: label, face: UIS, size: 12, color: C.ink }],
        { align: "center", valign: "bottom" });
    };
    flow(gaps[0], rowA.y + rowA.h / 2, 1, 1, "writes");
    flow(gaps[1], rowA.y + rowA.h / 2, 1, 1, "reads");
    flow(gaps[1], rowB.y + rowB.h / 2, -1, 2, "writes");
    flow(gaps[0], rowB.y + rowB.h / 2, -1, 2, "reads");
    highlightLine(p, 5.92, "Same Parquet files, both formats: OneLake virtualizes the metadata. No conversion job.", 15);
    footer(p);
    await p.finish("Explain the picture once, then never show a slide again.\n" +
      "Act 1: Snowflake writes Iceberg tables whose files live in OneLake (external volume on the Fabric item STATION). Fabric reads them through a virtual Delta log.\n" +
      "Act 2: Fabric writes Delta tables in the lakehouse. OneLake publishes virtual Iceberg metadata, and Snowflake reads them through the OneLake Iceberg REST catalog (catalog-linked database FABRIC_OPS).\n" +
      "Act 4: Power BI Direct Lake reads both directly from OneLake.");
  }

  // 4 ---------- Architecture (also exported to docs/architecture.png for the README)
  {
    const p = page(), sk = p.sk;
    header(p, "Architecture", "Who writes, who reads", C.soft);
    const top = 1.7, laneH = 4.25, gap = 1.52;
    const lw = (W - 2 * M - 2 * gap) / 3;
    const lanes = [
      { x: M, s: C.snow, dark: C.snowDark, tint: C.snowTint, icon: si.SiSnowflake, title: "Snowflake", sub: "Azure Sweden Central" },
      { x: M + lw + gap, s: C.lake, dark: C.lake, tint: C.lakeTint, icon: fa.FaWater, title: "OneLake", sub: "one Fabric workspace" },
      { x: M + 2 * (lw + gap), s: C.fab, dark: C.fabDark, tint: C.fabTint, icon: fa.FaLayerGroup, title: "Microsoft Fabric", sub: "F4 · Sweden Central" },
    ];
    const rows = [{ y: 2.62, h: 0.98 }, { y: 3.8, h: 0.98 }, { y: 4.98, h: 0.88 }];
    const boxes = [
      [["STATION database", "5 Iceberg tables, Snowflake-managed", "external volume STATION_VOL"],
        ["FABRIC_OPS", "catalog-linked database", "lifts · lift_scans · weather · calendar"],
        ["Catalog integration", "OneLake Iceberg REST catalog", "Entra app · vended credentials"]],
      [["Item STATION", "Snowflake database item", "Iceberg files + virtual Delta log"],
        ["Lakehouse LH_STATION", "Delta tables written by Spark", "+ virtual Iceberg metadata"],
        ["Schema shortcut snowflake", "LH_STATION → item STATION tables"]],
      [["SQL analytics endpoint", "T-SQL on the Snowflake tables"],
        ["Notebook NB_Resort_Operations", "Spark writes Delta"],
        ["Semantic model + report", "Direct Lake · Powder Day Control Room"]],
    ];
    lanes.forEach((ln, li) => {
      sk.card(ln.x, top, lw, laneH, { s: ln.s, f: ln.tint, sw: 1.5 });
      iconBadge(p, ln.x + 0.42, top + 0.43, 0.52, ln.icon, ln.s);
      p.text(ln.x + 0.8, top + 0.12, lw - 0.95, 0.42, ln.title, { face: HAND, bold: true, size: 15, color: ln.dark, valign: "middle" });
      p.text(ln.x + 0.8, top + 0.53, lw - 0.95, 0.26, ln.sub, { face: UI, size: 10.5, color: C.soft });
      rows.forEach((r, ri) => {
        const [t, ...lines] = boxes[li][ri];
        sk.rect(ln.x + 0.15, r.y, lw - 0.3, r.h, { s: ln.s, f: C.white, sw: 1.1, rough: 0.5 });
        p.text(ln.x + 0.28, r.y + 0.1, lw - 0.56, r.h - 0.16,
          [{ text: t, face: UIS, size: 12, color: ln.dark, after: 1 }, ...lines.map(l => ({ text: l, size: 10.5 }))]);
      });
    });
    const gapX = [[M + lw - 0.15, M + lw + gap + 0.15], [M + 2 * lw + gap - 0.15, M + 2 * (lw + gap) + 0.15]];
    const flow = (g, ri, dir, act, label) => {
      const [l, r] = gapX[g], yy = rows[ri].y + rows[ri].h / 2, a = ACT[act];
      sk.arrow(dir > 0 ? l + 0.06 : r - 0.06, yy, dir > 0 ? r - 0.06 : l + 0.06, yy, { s: a.dark, sw: 1.8 });
      p.text(l + 0.15, yy - 0.64, r - l - 0.3, 0.52, [{ text: `ACT ${act}`, face: UIS, size: 9, color: a.dark, cs: 1.5 }, { text: label, face: UIS, size: 10.5, color: C.ink }],
        { align: "center", valign: "bottom" });
    };
    flow(0, 0, 1, 1, "writes Iceberg");
    flow(1, 0, 1, 1, "reads as Delta");
    flow(1, 1, -1, 2, "writes Delta");
    flow(0, 1, -1, 2, "reads as Iceberg");
    flow(1, 2, 1, 4, "Direct Lake");
    sk.card(M, 6.06, W - 2 * M, 0.58, { s: C.ai, f: C.aiTint, sw: 1.3 });
    p.text(M + 0.25, 6.06, W - 2 * M - 0.5, 0.58, [{ runs: [
      { text: "Entra ID   ", face: UIS, color: C.aiDark },
      { text: "Snowflake multitenant app writes to OneLake  ·  app Poudreuse-Snowflake-OneLake-IRC reads the catalog  ·  connection Snowflake-Poudreuse (service user)" }] }],
      { size: 10.5, valign: "middle" });
    footer(p);
    await p.finish("Use this slide only if someone asks how it is wired.\n" +
      "Act 1: Snowflake writes Iceberg through the external volume STATION_VOL into the Fabric item STATION; Fabric reads the Iceberg metadata through the connection and serves a virtual Delta log.\n" +
      "Act 2: the Spark notebook writes Delta tables in LH_STATION; Snowflake reads them through the OneLake Iceberg REST catalog (catalog-linked database FABRIC_OPS, credentials vended by OneLake).\n" +
      "Act 4: the semantic model reads LH_STATION in Direct Lake, including the schema shortcut to the Snowflake tables.");
  }

  // 5 ---------- Run of show
  {
    const p = page(), sk = p.sk;
    header(p, "Run of show", "Four acts, about nine minutes", C.soft);
    const acts = [
      { n: 1, t: "Snowflake writes, Fabric reads", d: "Iceberg tables in OneLake, queried from Fabric with T-SQL.", f: "sql\\10_demo_act1.sql", time: "2 min" },
      { n: 2, t: "Fabric writes, Snowflake reads", d: "Live Spark data joined with Snowflake customers in one query.", f: "sql\\20_demo_act2.sql", time: "3 min" },
      { n: 3, t: "AI on both sides", d: "Cortex AI scores the reviews, a Fabric data agent answers questions.", f: "needs Cortex AI", time: "bonus" },
      { n: 4, t: "A promo goes live in Power BI", d: "Insert a row in Snowflake, watch the Direct Lake report move.", f: "sql\\40_demo_act4.sql", time: "2 min" },
    ];
    const w = 2.83, g = (W - 2 * M - 4 * w) / 3, y = 1.85, h = 3.7;
    acts.forEach((a, i) => {
      const x = M + i * (w + g), c = ACT[a.n];
      sk.card(x, y, w, h, { s: c.c, f: c.tint, shadow: c.shadow, sw: 1.5 });
      badge(p, x + 0.58, y + 0.58, 0.66, a.n, c.dark);
      pill(p, x + w - 0.24 - (0.48 + textW(a.time, UIS, 12)), y + 0.36, a.time, { s: c.c, f: C.white, dark: c.dark, size: 12, h: 0.42 });
      p.text(x + 0.26, y + 1.18, w - 0.52, 0.8, a.t, { face: UIS, size: 16, color: C.ink });
      p.text(x + 0.26, y + 2.0, w - 0.52, 0.95, a.d, { face: UI, size: 12.5, color: C.soft });
      p.text(x + 0.26, y + h - 0.5, w - 0.52, 0.3, a.f, { face: MONO, size: 11, color: c.dark });
    });
    p.icon(fa.FaClipboardCheck, C.soft, M, 5.86, 0.32);
    p.text(M + 0.46, 5.8, 5.6, 0.44, "Before: the pre-flight checklist (next slide)", { face: HAND, size: 13, color: C.soft, valign: "middle" });
    const rx = M + 2 * (w + g);
    p.icon(fa.FaUndoAlt, C.soft, rx, 5.87, 0.3);
    p.text(rx + 0.46, 5.8, W - M - rx - 0.46, 0.44, "After every run: sql\\99_reset_demo.sql", { face: HAND, size: 13, color: C.soft, valign: "middle" });
    footer(p);
    await p.finish("The whole demo is four acts. Act 3 is a bonus that needs Cortex AI enabled on the Snowflake account.\n" +
      "Keep an eye on time: acts 1 and 4 are short and visual; act 2 is where the cross-platform SQL lands.");
  }

  // 6 ---------- Pre-flight
  {
    const p = page(), sk = p.sk;
    header(p, "Pre-flight · T-15 min", "Before you go on stage", C.soft);
    const items = [
      ["The Fabric capacity is running", "Azure portal » your Fabric capacity » Resume (if paused)"],
      ["Snowsight is open", "ACCOUNTADMIN · COMPUTE_WH · one tab per demo SQL file"],
      ["The Fabric workspace is open", "Tabs: item STATION · LH_STATION · Powder Day Control Room"],
      ["The Spark session is warm", "Notebook NB_Resort_Operations » run the first three cells"],
      ["The demo is reset", "sql\\99_reset_demo.sql » the report shows latest = Spring skiing"],
      ["You have a plan B", "Phone hotspot ready · backup video on the desktop"],
    ];
    const w = (W - 2 * M - 0.25) / 2, h = 1.1;
    items.forEach(([t, d], i) => {
      const x = M + (i % 2) * (w + 0.25), y = 1.85 + Math.floor(i / 2) * (h + 0.25);
      sk.card(x, y, w, h, { s: "9AA5AE", f: C.white, shadow: C.neutralShadow, sw: 1.2 });
      sk.checkbox(x + 0.32, y + (h - 0.27) / 2, 0.27);
      p.text(x + 0.82, y + 0.2, w - 1.05, 0.34, t, { face: UIS, size: 15, color: C.ink });
      if (wrap(d, UI, 12, false, w - 1.05).length > 1) console.warn(`  [slide ${p.n}] checklist detail wraps: ${d}`);
      p.text(x + 0.82, y + 0.6, w - 1.05, 0.3, d, { face: UI, size: 12, color: C.soft });
    });
    p.text(M, 6.0, W - 2 * M, 0.4, "Do it every time, even ten minutes after a rehearsal.", { face: HAND, size: 13, color: C.soft });
    footer(p);
    await p.finish("Do this checklist every time, even after a rehearsal 10 minutes earlier.\n" +
      "Biggest risks: a paused capacity, a cold Spark session (first cell can take 30-60 s), a leftover promotion from the previous run.");
  }

  // 7, 8, 10 ---------- Acts (shared layout); 9 ---------- Act 3 bonus
  const actSlide = async (act, title, time, steps, say, expect, notes) => {
    const p = page(), sk = p.sk, a = ACT[act];
    const pw = 0.24 + 0.34 + textW(time, UIS, 13) + 0.24;
    header(p, `Act ${act}`, title, a.dark, W - 2 * M - pw - 0.3);
    pill(p, null, 0.62, time, { s: a.c, f: a.tint, dark: a.dark, icon: fa.FaRegClock });
    const rowH = 1.1, y0 = 1.85;
    sk.line(M + 0.26, y0 + 0.26, M + 0.26, y0 + 3 * rowH + 0.26, { s: C.line, sw: 1.4, rough: 0.4, qa: false });
    steps.forEach(([where, what], i) => {
      const y = y0 + i * rowH;
      badge(p, M + 0.26, y + 0.26, 0.5, i + 1, a.dark);
      // "where" may mix UI text and file names set in a code font: [["Snowsight » run "], ["sql\\10_demo_act1.sql", true]]
      const parts = (Array.isArray(where) ? where : [[where]]).map(([t, mono]) => ({ text: t, face: mono ? MONO : UIS }));
      let size = 14.5;
      while (size > 12 && parts.reduce((s, r) => s + textW(r.text, r.face, size), 0) > 6.1) size -= 0.5;
      p.text(M + 0.72, y, 6.15, 0.36, [{ runs: parts }], { face: UIS, size, color: a.dark });
      p.text(M + 0.72, y + 0.4, 6.15, 0.6, what, { face: UI, size: 13.5, color: C.ink });
    });
    const rx = 7.95, rw = W - M - rx, sayH = 2.05, ey = 1.85 + sayH + 0.25, eh = 1.75;
    sk.card(rx, 1.85, rw, sayH, { s: "C9B458", f: C.note, shadow: C.noteShadow, sw: 1.2 });
    p.icon(fa.FaCommentDots, C.pbiDark, rx + 0.3, 2.08, 0.26);
    p.text(rx + 0.66, 2.06, 2, 0.3, "SAY IT", { face: UIS, size: 10.5, color: C.pbiDark, cs: 2, valign: "middle" });
    p.text(rx + 0.3, 2.42, rw - 0.6, sayH - 0.72, say, { face: HAND, size: 14, color: C.ink, valign: "middle" });
    sk.card(rx, ey, rw, eh, { s: a.c, f: C.white, shadow: a.shadow, sw: 1.4 });
    p.icon(fa.FaEye, a.dark, rx + 0.3, ey + 0.23, 0.26);
    p.text(rx + 0.66, ey + 0.21, 2, 0.3, "EXPECT", { face: UIS, size: 10.5, color: a.dark, cs: 2, valign: "middle" });
    p.text(rx + 0.3, ey + 0.57, rw - 0.6, eh - 0.75, expect.map(e => ({ text: e, bullet: true, after: 3 })), { face: UI, size: 13.5, valign: "middle" });
    footer(p);
    await p.finish(notes);
  };

  await actSlide(1, "Snowflake writes, Fabric reads", "2 min", [
    ["Snowsight » Catalog » Database Explorer", "STATION » PUBLIC » Iceberg Tables » PASS_SALES"],
    [[["Snowsight » run "], ["sql\\10_demo_act1.sql", true]], "DESC EXTERNAL VOLUME shows the storage: onelake.dfs.fabric.microsoft.com"],
    ["Fabric » demo workspace » item STATION", "Open schema PUBLIC, click PASS_SALES for a data preview"],
    ["Item STATION » SQL analytics endpoint", "New SQL query » SELECT TOP 10 * FROM [PUBLIC].[PASS_SALES]"],
  ], "Snowflake just wrote these tables, but the files live in OneLake. Fabric reads the very same copy: no export, no pipeline, no sync job.",
  ["5 Iceberg tables in STATION", "157K sales · €33M revenue", "Same rows in Snowsight and in Fabric"],
  "Show that the tables are Snowflake-managed Iceberg tables (SHOW ICEBERG TABLES) and that the external volume points to OneLake.\n" +
  "Then switch to Fabric: the item STATION is a Snowflake database item. Preview PASS_SALES, then run T-SQL on the SQL analytics endpoint.\n" +
  "If someone asks: Fabric reads through a virtual Delta log generated by OneLake from the Iceberg metadata.");

  await actSlide(2, "Fabric writes, Snowflake reads", "3 min", [
    ["Notebook NB_Resort_Operations", "Run the cell \"Live lift scans\": 500 scans stamped now"],
    [[["Snowsight » "], ["sql\\20_demo_act2.sql", true], [" » query 5"]], "lift_scans_today = 500, seconds after the cell ends"],
    ["Query 3: Fabric scans × Snowflake customers", "Families wait 14 min at the Glacier Gondola"],
    ["Query 4: Fabric weather × Snowflake sales", "Powder days sell the most, storms halve revenue"],
  ], "Fabric wrote Delta tables. OneLake exposes them as Iceberg, and Snowflake queries them like its own tables, joined with its own customers.",
  ["Fabric to Snowflake in under 5 s", "Snow ≈ €299K per day, storm ≈ €142K", "One SQL statement, two platforms"],
  "Run the notebook cell first (session already warm), then switch to Snowsight and run query 5: the 500 new scans are already there.\n" +
  "Query 3 joins FABRIC_OPS.\"dbo\".lift_scans (Fabric) with STATION.PUBLIC.CUSTOMERS (Snowflake).\n" +
  "Query 4 is the business punchline: powder days sell more passes. Weather comes from Fabric, sales from Snowflake.\n" +
  "Technical detail if asked: catalog-linked database over the OneLake Iceberg REST catalog, with credentials vended by OneLake.");

  {
    const p = page(), sk = p.sk, a = ACT[3];
    const pw = 0.24 + 0.34 + textW("bonus", UIS, 13) + 0.24;
    header(p, "Act 3 · Bonus", "AI on both sides", a.dark, W - 2 * M - pw - 0.3);
    pill(p, null, 0.62, "bonus", { s: a.c, f: a.tint, dark: a.dark, icon: fa.FaRegClock });
    const w = (W - 2 * M - 0.25) / 2, y = 1.85, h = 3.0;
    const cards = [
      { x: M, a: ACT[1], icon: fa.FaBrain, title: "Snowflake Cortex AI", items: [
        { text: "AI_SENTIMENT scores the 400 lift reviews" }, { text: "Scores land in a new Iceberg table in OneLake" }, { text: "Power BI picks them up, no copy" }] },
      { x: M + w + 0.25, a: ACT[2], icon: fa.FaComments, title: "Fabric data agent", items: [
        { text: "Ask in plain English over the Val Poudreuse model" }, { text: "\"Which lifts have long waits and bad reviews?\"", italic: true },
        { text: "Answer: Glacier, Marmots, Panorama (≈ 2.8 / 5)" }] },
    ];
    for (const c of cards) {
      sk.card(c.x, y, w, h, { s: c.a.c, f: c.a.tint, shadow: c.a.shadow, sw: 1.5 });
      cardHeader(p, c.x, y, w, c.icon, c.a.c, c.title, c.a.dark);
      p.text(c.x + 0.35, y + 1.3, w - 0.7, 1.5, c.items.map(it => Object.assign({ bullet: true, after: 10 }, it)), { face: UI, size: 16 });
    }
    sk.card(M, 5.15, W - 2 * M, 1.0, { s: a.c, f: a.tint, shadow: a.shadow, sw: 1.3 });
    p.icon(fa.FaLock, a.dark, M + 0.38, 5.15 + 0.32, 0.36);
    p.text(M + 1.05, 5.15, 9.6, 1.0, [{ runs: [{ text: "To unlock: ", face: UIS, color: a.dark },
      { text: "add a credit card on the Snowflake trial (Admin » Billing) to enable Cortex AI. The REVIEWS table is ready." }] }],
      { size: 14.5, valign: "middle" });
    footer(p);
    await p.finish("Only if Cortex AI is enabled on the account. Otherwise, mention it as the next step and move on to act 4.\n" +
      "Story: the busiest lifts (Glacier Gondola, Marmots Chairlift, Panorama Gondola) also get the worst ratings.");
  }

  await actSlide(4, "A promo goes live in Power BI", "2 min", [
    ["Report \"Val Poudreuse - Powder Day Control Room\"", "Latest promotion = Spring skiing · Active promotions = 0"],
    [[["Snowsight » run "], ["sql\\40_demo_act4.sql", true]], "Inserts \"Powder happy hour -20%\" + 300 sales"],
    ["Back to the report, wait 15 to 45 s", "Click Refresh in the report bar if the page has not moved"],
    ["Point at the cards", "Latest promotion · Promotions table · Active promotions = 1"],
  ], "No pipeline, no dataset refresh, no copy. Power BI reads the Snowflake Iceberg table straight from OneLake, in Direct Lake.",
  ["Latest promotion: Powder happy hour · -20%", "Active promotions: 0 → 1", "Reset: sql\\99_reset_demo.sql"],
  "Have the report on screen BEFORE running the SQL so the audience sees the change.\n" +
  "Measured latency: 15 to 45 seconds with automatic Direct Lake updates. Fill the gap: explain that Snowflake committed a new Iceberg snapshot in OneLake and Power BI reframes on the new version.\n" +
  "Reset after the demo with 99_reset_demo.sql.");

  // 11 ---------- Cheat sheet
  {
    const p = page(), sk = p.sk;
    header(p, "Cheat sheet", "Where to click", C.soft);
    const w = (W - 2 * M - 0.25) / 2, y = 1.8, h = 4.78;
    const cols = [
      { x: M, a: ACT[1], icon: si.SiSnowflake, title: "Snowsight", sub: "app.snowflake.com · role ACCOUNTADMIN", rows: [
        ["Snowflake tables in OneLake", "Catalog » Database Explorer » STATION » PUBLIC"],
        ["OneLake storage location", "Catalog » External data » External volumes » STATION_VOL"],
        ["Fabric tables seen by Snowflake", "Catalog » Database Explorer » FABRIC_OPS » dbo"],
        ["Link to the OneLake catalog", "Catalog » External data » Catalog integrations"],
        ["Run the demo SQL", "Projects » Workspaces » + Add new » SQL File"]] },
      { x: M + w + 0.25, a: ACT[2], icon: fa.FaLayerGroup, title: "Fabric", sub: "app.fabric.microsoft.com · demo workspace", rows: [
        ["Snowflake tables in Fabric", "Item STATION » PUBLIC » table preview"],
        ["T-SQL on Snowflake tables", "Item STATION » SQL analytics endpoint"],
        ["Fabric tables + shortcut", "Lakehouse LH_STATION » Tables » dbo / snowflake"],
        ["Delta + Iceberg metadata", "lift_scans » … » View files » _delta_log, metadata"],
        ["Live cell / report", "NB_Resort_Operations / Powder Day Control Room"]] },
    ];
    for (const c of cols) {
      sk.card(c.x, y, w, h, { s: c.a.c, f: c.a.tint, shadow: c.a.shadow, sw: 1.5 });
      cardHeader(p, c.x, y, w, c.icon, c.a.c, c.title, c.a.dark, c.sub);
      c.rows.forEach(([what, where], i) => {
        const ry = y + 1.15 + i * 0.68;
        if (i > 0) sk.line(c.x + 0.3, ry - 0.08, c.x + w - 0.3, ry - 0.08, { s: C.line, sw: 0.9, rough: 0.4 });
        p.text(c.x + 0.3, ry, w - 0.6, 0.3, what, { face: UIS, size: 13, color: C.ink });
        p.text(c.x + 0.3, ry + 0.3, w - 0.6, 0.28, where, { face: UI, size: fitSize(where, UI, false, w - 0.62, 12, 10.5), color: c.a.dark });
      });
    }
    footer(p);
    await p.finish("Keep this slide open on your laptop (presenter view) during the demo.\n" +
      "Snowsight: role ACCOUNTADMIN. Fabric: an account with the Admin role on the workspace.");
  }

  // 12 ---------- Plan B
  {
    const p = page(), sk = p.sk;
    header(p, "Plan B", "If something goes sideways", C.soft);
    const rows = [
      ["The report does not move after 1 min", "Click Refresh in the report; else semantic model » Refresh now"],
      ["The notebook cell is slow (cold Spark)", "Warm it up before; fallback: show query 3 on existing data"],
      ["A Snowflake query hangs a few seconds", "COMPUTE_WH is auto-resuming, keep talking"],
      ["Wi-Fi is down", "Phone hotspot, then the backup video"],
      ["Leftovers from a rehearsal", "sql\\99_reset_demo.sql; full rebuild: README » Rebuild the data"],
    ];
    const h = 0.72;
    rows.forEach(([pb, fix], i) => {
      const y = 1.8 + i * (h + 0.13);
      sk.card(M, y, W - 2 * M, h, { s: "AEB7BE", f: C.white, sw: 1.1 });
      p.icon(fa.FaExclamationTriangle, C.warn, M + 0.28, y + (h - 0.3) / 2, 0.3);
      p.text(M + 0.78, y, 4.75, h, pb, { face: UIS, size: 14.5, color: C.ink, valign: "middle" });
      sk.arrow(6.25, y + h / 2, 6.95, y + h / 2, { s: C.fab, sw: 1.6 });
      p.text(7.15, y, W - M - 7.15 - 0.25, h, fix, { face: UI, size: 13.5, color: C.ink, valign: "middle" });
    });
    highlightLine(p, 6.12, "Measured: Fabric to Snowflake in under 5 s  ·  Snowflake to Power BI in 15 to 45 s", 14.5);
    footer(p);
    await p.finish("Latencies were measured on the real environment (scripts test_live_act2.py and test_live_act4.py).\n" +
      "Re-run both scripts after any change: they also reset the demo.");
  }

  // 13 ---------- Wrap-up
  {
    const p = page(), sk = p.sk;
    header(p, "Wrap-up", "What to remember", C.soft);
    const notes = [
      { t: "One copy of data", f: "FFF1B8", sh: C.noteShadow, r: -2 },
      { t: "Open formats: Iceberg and Delta", f: C.snowTint, sh: C.snowShadow, r: 1.5 },
      { t: "Each engine does what it does best", f: C.fabTint, sh: C.fabShadow, r: -1.5 },
      { t: "No pipelines, no exports", f: C.aiTint, sh: C.aiShadow, r: 2 },
    ];
    const w = 2.75, g = (W - 2 * M - 4 * w) / 3, y = 1.95, h = 2.15;
    const rot = (cx, cy, x, yy, deg) => { const t = (deg * Math.PI) / 180; return [cx + (x - cx) * Math.cos(t) - (yy - cy) * Math.sin(t), cy + (x - cx) * Math.sin(t) + (yy - cy) * Math.cos(t)]; };
    notes.forEach((nt, i) => {
      const x = M + i * (w + g), cx = x + w / 2, cy = y + h / 2;
      const corners = (dx, dy) => [[x + dx, y + dy], [x + w + dx, y + dy], [x + w + dx, y + h + dy], [x + dx, y + h + dy]].map(([a, b]) => rot(cx, cy, a, b, nt.r));
      sk.poly(corners(0.07, 0.09), { f: nt.sh, rough: 0.4, qa: false });
      sk.poly(corners(0, 0), { f: nt.f, s: "8C969E", sw: 1, rough: 0.5, qa: false });
      const tape = [[cx - 0.34, y - 0.09], [cx + 0.34, y - 0.09], [cx + 0.34, y + 0.13], [cx - 0.34, y + 0.13]].map(([a, b]) => rot(cx, cy, a, b, nt.r + 3));
      sk.poly(tape, { f: "E8E1C8", op: 0.85, rough: 0.4, qa: false });
      p.text(x + 0.25, y + 0.3, w - 0.5, h - 0.5, nt.t, { face: HAND, bold: true, size: 18, align: "center", valign: "middle", rotate: nt.r });
    });
    const qw = textW("Questions?", HAND, 40, true), qTop = 4.65, qMid = qTop + baseline(40) - capH(HAND, 40, true) / 2;
    p.text(M, qTop, qw + 0.2, lineH(HAND, 40), "Questions?", { face: HAND, bold: true, size: 40 });
    const ix = M + qw + 0.6;
    p.icon(si.SiSnowflake, C.snow, ix, qMid - 0.24, 0.48);
    p.text(ix + 0.56, qMid - 0.27, 0.4, 0.54, "×", { face: UI, size: 20, color: C.soft, align: "center", valign: "middle" });
    p.icon(fa.FaLayerGroup, C.fab, ix + 1.04, qMid - 0.24, 0.48);
    p.text(M, 5.9, W - 2 * M, 0.35, "In the repo: README.md · sql · notebooks · semantic-model · report · deck", { face: UI, size: 12.5, color: "52616D" });
    footer(p);
    await p.finish("Close on the four sticky notes. One copy of the data, open formats, each engine for its strengths, no pipelines.\n" +
      "Invite questions; the cheat sheet (slide 11) helps if someone asks to see a specific screen again.");
  }

  fs.mkdirSync(path.dirname(GEO), { recursive: true });
  fs.writeFileSync(GEO, JSON.stringify(deck.geo));
  let out = OUT;
  try { fs.closeSync(fs.openSync(OUT, "a")); } catch { out = OUT.replace(".pptx", "-new.pptx"); console.warn("  deck is open in PowerPoint, writing", out); }
  await pres.writeFile({ fileName: out });
  console.log("written:", out);
}

async function paperBackground() {
  const w = 1600, h = 900, step = 24;
  let dots = "";
  for (let y = step; y < h; y += step) for (let x = step; x < w; x += step) dots += `<circle cx="${x}" cy="${y}" r="1.1" fill="#${C.dot}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#${C.paper}"/>${dots}</svg>`;
  return "image/png;base64," + (await sharp(Buffer.from(svg)).png().toBuffer()).toString("base64");
}

main().catch(e => { console.error(e); process.exit(1); });
