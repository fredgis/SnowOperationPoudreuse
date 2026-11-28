// Builds the self-running booth loop, Operation-Powder-Day-loop.pptx (7 slides), in the same Fabric Notes style
// as the presenter guide. Shapes that animate get names (s<slide>-<group>...); render/loop/motion.json lists the
// groups and timings, and loop_kiosk.py turns them into PowerPoint animations, transitions and kiosk mode.
// Usage: node build_loop.js   (NODE_PATH = global node_modules with pptxgenjs, sharp, react, react-dom, react-icons)
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const sharp = require("sharp");
const fa = require("react-icons/fa");
const si = require("react-icons/si");
const kit = require("./notes_kit");
const { W, M, DPI, C, NAMES, HAND, UI, UIS, textW, lineH, baseline, capH, fitSize, Page } = kit;

const OUT = path.join(__dirname, "..", "pitch", "Operation-Powder-Day-loop.pptx");
const RENDER = path.join(__dirname, "render", "loop");
const ASSETS = path.join(__dirname, "booth");
const PHOTOS = JSON.parse(fs.readFileSync(path.join(ASSETS, "photos", "credits.json"), "utf8"));
const TOTAL = 7;
const motion = [];

// ---------- helpers ----------
const px = v => Math.round(v * DPI);
const rot = (x, y, deg) => { const a = (deg * Math.PI) / 180; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; };

// A taped print: white frame, photo, caption band, flat offset shadow (same motif as the cards), rotated as one PNG.
async function print(p, src, o) {
  const border = 0.17, band = o.band ?? 0.7, pad = 0.28;
  const pw = o.w - 2 * border, ph = pw / o.aspect, fw = o.w, fh = border + ph + band;
  const a = Math.abs((o.angle * Math.PI) / 180);
  const bw = fw * Math.cos(a) + fh * Math.sin(a) + 2 * pad, bh = fw * Math.sin(a) + fh * Math.cos(a) + 2 * pad;
  const photo = await sharp(src).resize(px(pw), px(ph), { fit: "cover", position: o.focus || "centre" }).jpeg({ quality: 90 }).toBuffer();
  const cx = px(bw / 2), cy = px(bh / 2), fx = px(bw / 2 - fw / 2), fy = px(bh / 2 - fh / 2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${px(bw)}" height="${px(bh)}">
    <g transform="rotate(${o.angle} ${cx} ${cy})">
      <rect x="${fx + px(0.05)}" y="${fy + px(0.07)}" width="${px(fw)}" height="${px(fh)}" fill="#1F2A33" fill-opacity="0.16"/>
      <rect x="${fx}" y="${fy}" width="${px(fw)}" height="${px(fh)}" fill="#FFFFFF" stroke="#D3D3CB" stroke-width="2"/>
      <image x="${fx + px(border)}" y="${fy + px(border)}" width="${px(pw)}" height="${px(ph)}" preserveAspectRatio="none" xlink:href="data:image/jpeg;base64,${photo.toString("base64")}"/>
      <rect x="${cx - px(0.5)}" y="${fy - px(0.13)}" width="${px(1.0)}" height="${px(0.3)}" fill="#E6DEC2" fill-opacity="0.9" transform="rotate(${o.angle > 0 ? -4 : 4} ${cx} ${fy})"/>
    </g></svg>`;
  const data = "image/png;base64," + (await sharp(Buffer.from(svg)).png().toBuffer()).toString("base64");
  const [pcx, pcy] = rot(0, border + ph / 2 - fh / 2, o.angle);
  const qa = [o.x + bw / 2 + pcx - pw / 2 + 0.15, o.y + bh / 2 + pcy - ph / 2 + 0.15, pw - 0.3, ph - 0.3];
  p.picture(data, o.x, o.y, bw, bh, { name: o.name, qa });
  if (o.caption) {
    // At most two centered lines, with clear margins on the white band (QA cannot measure rotated boxes).
    const [ccx, ccy] = rot(0, fh / 2 - band / 2, o.angle), cw = fw - 0.9, ch = band - 0.1;
    const lines = sz => kit.wrap(o.caption, HAND, sz, false, cw);
    let size = o.capSize || 15;
    while (size > 11 && (lines(size).length > 2 || lines(size).length * lineH(HAND, size) > ch)) size -= 0.5;
    p.text(o.x + bw / 2 + ccx - cw / 2, o.y + bh / 2 + ccy - ch / 2, cw, ch, o.caption,
      { face: HAND, size, align: "center", valign: "middle", rotate: o.angle, name: `${o.name}-caption` });
  }
  if (o.credit) {
    const c = PHOTOS[o.credit];
    p.text(o.x + pad, o.y + bh - pad + 0.06, bw - 2 * pad, 0.26, `Photo: ${c.author}, ${c.license}, via Wikimedia Commons`,
      { face: UI, size: 10.5, color: C.soft, align: o.angle < 0 ? "left" : "right", name: `${o.name}-credit` });
  }
  return { bw, bh };
}

// Header without kicker clutter: handwritten title, optional act label above it.
function title(p, text, o = {}) {
  if (o.kicker) p.text(M, 0.42, 6, 0.36, o.kicker, { face: UIS, size: 15, color: o.color || C.soft });
  const w = o.w || W - 2 * M - 0.6;
  p.text(M, 0.74, w, 0.9, text, { face: HAND, bold: true, size: fitSize(text, HAND, true, w - 0.3, o.size || 33, 24), valign: "middle" });
}

// Footer with loop progress dots instead of page numbers.
function footer(p) {
  kit.footer(p, NAMES.footer, null);
  for (let i = 0; i < TOTAL; i++) {
    const x = W - M - (TOTAL - 1 - i) * 0.26 - 0.06;
    p.sk.circle(x, 7.02, 0.13, i + 1 === p.n ? { f: C.ink, s: C.ink, sw: 1, qa: false } : { s: C.soft, sw: 1, qa: false });
  }
}

function badgeOn(p, sk, cx, cy, d, Comp, color, name) {
  sk.circle(cx, cy, d, { f: C.white, s: color, sw: 1.6 });
  p.icon(Comp, color, cx - d * 0.29, cy - d * 0.29, d * 0.58, name);
}

function chipsOn(p, sk, x, y, names, stroke, color, name) {
  let cx = x;
  for (const n of names) {
    const w = textW(n, "Consolas", 12) + 0.26;
    sk.rect(cx, y, w, 0.42, { s: stroke, f: C.white, sw: 1.1, rough: 0.5 });
    p.text(cx, y, w, 0.42, n, { face: "Consolas", size: 12, color, align: "center", valign: "middle", name: `${name}-chip-${n}` });
    cx += w + 0.1;
  }
}

function underline(sk, x, top, size, text, bold = true, face = HAND) {
  const cap = capH(face, size, bold), base = top + baseline(size), tw = textW(text, face, size, bold);
  sk.highlight(x - 0.06, base - cap * 0.45, tw + 0.12, cap * 0.45 + 0.08);
}

const plan = (seconds, groups) => motion.push({ seconds, groups });

// ---------- slides ----------
async function main() {
  const deck = await kit.newDeck(pptxgen, "Operation Powder Day loop");
  let n = 0;
  const page = () => new Page(deck, ++n);

  // 1 ---------- The hook
  {
    const p = page();
    let x = M; const by = 0.95;
    p.icon(si.SiSnowflake, C.snow, x, by, 0.46); x += 0.6;
    p.text(x, by - 0.04, textW("Snowflake", UIS, 17) + 0.1, 0.54, "Snowflake", { face: UIS, size: 17, color: C.snowDark, valign: "middle" }); x += textW("Snowflake", UIS, 17) + 0.22;
    p.text(x, by - 0.04, 0.3, 0.54, "×", { face: UI, size: 18, color: C.soft, valign: "middle", align: "center" }); x += 0.42;
    p.icon(fa.FaLayerGroup, C.fab, x, by, 0.46); x += 0.6;
    p.text(x, by - 0.04, textW("Microsoft Fabric", UIS, 17) + 0.1, 0.54, "Microsoft Fabric", { face: UIS, size: 17, color: C.fabDark, valign: "middle" });
    const opTop = 2.3, pd = 60, cap = capH(HAND, pd, true);
    p.text(M, opTop, 6.4, lineH(HAND, 44), "Operation", { face: HAND, bold: true, size: 44, ov: true });
    const pdBase = opTop + baseline(44) + 0.3 + cap, pdTop = pdBase - baseline(pd);
    underline(p.layer("s1-hl"), M, pdTop, pd, "Powder Day");
    p.text(M, pdTop, 6.6, lineH(HAND, pd), "Powder Day", { face: HAND, bold: true, size: pd, ov: true });
    const sub = "Snowflake and Microsoft Fabric share one copy of the data.";
    p.text(M, pdBase + 0.5, 6.3, 0.9, sub, { face: UI, size: 22, color: C.ink });
    p.text(M, pdBase + 1.5, 6.3, 0.5, "Live demo at this booth, about 10 minutes.", { face: HAND, size: 18, color: C.fabDark, name: "s1-cta" });
    await print(p, path.join(ASSETS, "photos", "hero.jpg"), { x: 7.05, y: 0.7, w: 5.1, aspect: 4 / 3, angle: 3, name: "s1-photo",
      caption: "Val Poudreuse is fictional.\nThis is Val Thorens.", credit: "hero" });
    footer(p);
    plan(7, [{ prefix: "s1-photo", effect: "fade", duration: 0.7 }, { prefix: "s1-hl", effect: "wipe", duration: 0.6, delay: 0.2 },
      { prefix: "s1-cta", effect: "fade", duration: 0.5, delay: 0.3 }]);
    await p.finish(`Photo: ${PHOTOS.hero.title}, ${PHOTOS.hero.author}, ${PHOTOS.hero.license}, ${PHOTOS.hero.source}`);
  }

  // 2 ---------- Two teams, one copy of the data
  {
    const p = page();
    title(p, "Val Poudreuse runs on two platforms");
    const cards = [
      { key: "snow", x: M, y: 1.95, color: C.snow, dark: C.snowDark, tint: C.snowTint, shadow: C.snowShadow, icon: si.SiSnowflake,
        head: "Snowflake runs the business", stats: [["157,291", "ski pass sales"], ["20,000", "customers"]],
        chips: ["SKI_PASSES", "PASS_SALES", "CUSTOMERS", "PROMOTIONS"] },
      { key: "fab", x: 6.93, y: 2.25, color: C.fab, dark: C.fabDark, tint: C.fabTint, shadow: C.fabShadow, icon: fa.FaLayerGroup,
        head: "Fabric runs the mountain", stats: [["722,885", "lift gate scans"], ["10", "lifts with wait times"]],
        chips: ["lifts", "lift_scans", "weather", "calendar"] },
    ];
    for (const c of cards) {
      const sk = p.layer(`s2-${c.key}`), w = 5.8, h = 3.3, name = `s2-${c.key}`;
      sk.card(c.x, c.y, w, h, { s: c.color, f: c.tint, shadow: c.shadow, sw: 1.6 });
      badgeOn(p, sk, c.x + 0.6, c.y + 0.6, 0.72, c.icon, c.color, `${name}-icon`);
      p.text(c.x + 1.15, c.y + 0.28, w - 1.35, 0.62, c.head, { face: HAND, bold: true, size: fitSize(c.head, HAND, true, w - 1.4, 21, 16), color: c.dark, valign: "middle", name: `${name}-head` });
      c.stats.forEach(([v, l], i) => {
        const sx = c.x + 0.35 + i * 2.75;
        p.text(sx, c.y + 1.2, 2.6, 0.72, v, { face: UI, bold: true, size: 34, color: c.dark, name: `${name}-v${i}` });
        p.text(sx, c.y + 1.92, 2.6, 0.36, l, { face: UI, size: 16, color: C.soft, name: `${name}-l${i}` });
      });
      chipsOn(p, sk, c.x + 0.35, c.y + 2.55, c.chips, c.color, c.dark, name);
    }
    const line = "Nobody copies data between them. Both read the same tables.";
    const hlSize = 20, tw = textW(line, HAND, hlSize, true), top = 5.78;
    p.layer("s2-hl").highlight(W / 2 - tw / 2 - 0.12, top + baseline(hlSize) - capH(HAND, hlSize, true) * 0.75, tw + 0.24, capH(HAND, hlSize, true) * 0.75 + 0.06);
    p.text(M, top, W - 2 * M, lineH(HAND, hlSize) + 0.05, line, { face: HAND, bold: true, size: hlSize, align: "center" });
    p.text(M, 6.42, 6, 0.3, "Generated demo data for a fictional resort.", { face: UI, size: 12.5, color: C.soft });
    footer(p);
    plan(9, [{ prefix: "s2-snow", effect: "fade", duration: 0.6 }, { prefix: "s2-fab", effect: "fade", duration: 0.6, delay: 0.3 },
      { prefix: "s2-hl", effect: "wipe", duration: 0.7, delay: 0.3 }]);
    await p.finish();
  }

  // 3 ---------- Act 1
  {
    const p = page();
    title(p, NAMES.acts[1], { kicker: "Act 1", color: C.snowDark });
    const y = 3.55;
    const left = p.layer("s3-left"), right = p.layer("s3-right");
    const L = 2.0, Rx = W - 2.0;
    badgeOn(p, left, L, y, 1.3, si.SiSnowflake, C.snow, "s3-left-icon");
    p.text(L - 1.4, y + 0.78, 2.8, 0.5, "Snowflake", { face: HAND, bold: true, size: 22, color: C.snowDark, align: "center", name: "s3-left-name" });
    p.text(L - 1.4, y + 1.26, 2.8, 0.66, "writes Iceberg tables", { face: UI, size: 17, color: C.ink, align: "center", name: "s3-left-sub" });
    const lake = p.layer("s3-lake");
    lake.ellipse(W / 2, y, 4.5, 2.1, { f: C.lakeTint, s: C.lake, sw: 1.8 });
    p.text(W / 2 - 2, y - 0.62, 4, 0.62, "OneLake", { face: HAND, bold: true, size: 28, color: C.lake, align: "center", valign: "middle", name: "s3-lake-name" });
    p.text(W / 2 - 1.85, y + 0.05, 3.7, 0.6, "one copy of the files", { face: UI, size: 18, color: C.ink, align: "center", name: "s3-lake-sub" });
    badgeOn(p, right, Rx, y, 1.3, fa.FaLayerGroup, C.fab, "s3-right-icon");
    p.text(Rx - 1.4, y + 0.78, 2.8, 0.5, "Microsoft Fabric", { face: HAND, bold: true, size: 20, color: C.fabDark, align: "center", name: "s3-right-name" });
    p.text(Rx - 1.4, y + 1.26, 2.8, 0.66, "reads them with SQL and Power BI", { face: UI, size: 17, color: C.ink, align: "center", name: "s3-right-sub" });
    const f1 = p.layer("s3-flow1"), f2 = p.layer("s3-flow2");
    f1.arrow(L + 0.8, y, W / 2 - 2.35, y, { s: C.snowDark, sw: 2.6, head: 0.24 });
    f2.arrow(W / 2 + 2.35, y, Rx - 0.8, y, { s: C.fabDark, sw: 2.6, head: 0.24 });
    p.text(L + 0.8, y - 0.62, W / 2 - 2.35 - L - 0.8, 0.5, "writes", { face: HAND, bold: true, size: 18, color: C.snowDark, align: "center", name: "s3-flow1-label" });
    p.text(W / 2 + 2.35, y - 0.62, Rx - 0.8 - W / 2 - 2.35, 0.5, "reads", { face: HAND, bold: true, size: 18, color: C.fabDark, align: "center", name: "s3-flow2-label" });
    p.text(1.9, 5.52, W - 3.8, 0.9, "Snowflake still manages these Iceberg tables. Their files live in OneLake, so Fabric queries them where they are.",
      { face: UI, size: 20, color: C.ink, align: "center", name: "s3-body" });
    footer(p);
    plan(8, [{ prefix: "s3-left", effect: "fade", duration: 0.5 }, { prefix: "s3-flow1", effect: "wipe", duration: 0.6 },
      { prefix: "s3-lake", effect: "fade", duration: 0.5 }, { prefix: "s3-flow2", effect: "wipe", duration: 0.6 },
      { prefix: "s3-right", effect: "fade", duration: 0.5 }, { prefix: "s3-body", effect: "fade", duration: 0.6, delay: 0.2 }]);
    await p.finish();
  }

  // 4 ---------- Act 2
  {
    const p = page();
    title(p, NAMES.acts[2], { kicker: "Act 2", color: C.fabDark, w: 6.4 });
    const big = "under 5 s", size = 66, top = 1.95;
    underline(p.layer("s4-hl"), M, top, size, big);
    p.text(M, top, 6.2, lineH(HAND, size), big, { face: HAND, bold: true, size, color: C.fabDark, ov: true });
    p.text(M, top + 1.2, 6.0, 0.9, "from a Spark write in Fabric to a query in Snowflake, measured on this demo.", { face: UI, size: 20, color: C.ink });
    p.text(M, top + 2.4, 6.0, 1.7, "Spark writes Delta tables in a lakehouse. Snowflake reads them through the OneLake Iceberg REST catalog and joins them with its own customer data.",
      { face: UI, size: 18, color: C.ink, name: "s4-body" });
    await print(p, path.join(ASSETS, "photos", "lifts.jpg"), { x: 7.0, y: 1.15, w: 5.15, aspect: 4 / 3, angle: -2.5, name: "s4-photo",
      caption: "Every lift gate scan lands\nin a Fabric table.", credit: "lifts" });
    footer(p);
    plan(8, [{ prefix: "s4-hl", effect: "wipe", duration: 0.7, delay: 0.2 }, { prefix: "s4-photo", effect: "fade", duration: 0.7 },
      { prefix: "s4-body", effect: "fade", duration: 0.5 }]);
    await p.finish(`Photo: ${PHOTOS.lifts.title}, ${PHOTOS.lifts.author}, ${PHOTOS.lifts.license}, ${PHOTOS.lifts.source}`);
  }

  // 5 ---------- Act 3: a real review as Cortex scored it, OneLake in between, the real answer of the Fabric data agent
  {
    const p = page();
    title(p, NAMES.acts[3], { kicker: "Act 3", color: C.aiDark });
    const y = 1.85, h = 2.9, w = 5.8, lx = M, rx = W - M - w;
    const sn = p.layer("s5-snow");
    sn.card(lx, y, w, h, { s: C.snow, f: C.snowTint, shadow: C.snowShadow, sw: 1.5 });
    badgeOn(p, sn, lx + 0.55, y + 0.55, 0.66, si.SiSnowflake, C.snow, "s5-snow-icon");
    p.text(lx + 1.05, y + 0.27, w - 1.3, 0.56, "Snowflake Cortex AI", { face: HAND, bold: true, size: 20, color: C.snowDark, valign: "middle", name: "s5-snow-head" });
    p.text(lx + 0.35, y + 1.05, w - 0.7, 0.3, "One of 400 skier reviews", { face: UIS, size: 13, color: C.soft, name: "s5-snow-label" });
    p.text(lx + 0.35, y + 1.36, w - 0.7, 0.62, "\"The Glacier Gondola broke down twice and we were stuck.\"", { face: HAND, size: 15, name: "s5-snow-quote" });
    let chx = lx + 0.35;
    [["sentiment: negative", C.warn], ["topic: breakdowns and closures", C.aiDark]].forEach(([label, col], i) => {
      const cw = textW(label, "Consolas", 11.5) + 0.26;
      sn.rect(chx, y + 2.18, cw, 0.42, { s: col, f: C.white, sw: 1.2, rough: 0.5 });
      p.text(chx, y + 2.18, cw, 0.42, label, { face: "Consolas", size: 11.5, color: col, align: "center", valign: "middle", name: `s5-snow-chip${i}` });
      chx += cw + 0.12;
    });
    const fb = p.layer("s5-fab");
    fb.card(rx, y, w, h, { s: C.fab, f: C.fabTint, shadow: C.fabShadow, sw: 1.5 });
    badgeOn(p, fb, rx + 0.55, y + 0.55, 0.66, fa.FaLayerGroup, C.fab, "s5-fab-icon");
    p.text(rx + 1.05, y + 0.27, w - 1.3, 0.56, "Fabric data agent", { face: HAND, bold: true, size: 20, color: C.fabDark, valign: "middle", name: "s5-fab-head" });
    const q = "Which lifts have long waits and bad reviews?", qw = textW(q, UI, 14) + 0.4;
    fb.rect(rx + w - 0.35 - qw, y + 1.05, qw, 0.46, { s: C.line, f: C.white, sw: 1.1, rough: 0.5 });
    p.text(rx + w - 0.35 - qw, y + 1.05, qw, 0.46, q, { face: UI, size: 14, align: "center", valign: "middle", name: "s5-fab-q" });
    const an = p.layer("s5-answer");
    an.rect(rx + 0.35, y + 1.7, w - 1.1, 0.95, { s: C.fab, f: C.white, sw: 1.2, rough: 0.5 });
    p.text(rx + 0.55, y + 1.7, w - 1.5, 0.95, ["Glacier Gondola: 14.3 min wait, 48% negative", "Panorama Gondola: 13.5 min wait, 49% negative",
      "Marmots Chairlift: 13.6 min wait, 27% negative"], { face: UI, size: 13.5, valign: "middle", name: "s5-answer-text" });
    const cy = 6.0, ew = 6.2, eh = 0.85;
    p.layer("s5-lake").ellipse(W / 2, cy, ew, eh, { f: C.lakeTint, s: C.lake, sw: 1.6 });
    p.text(W / 2 - ew / 2 + 0.5, cy - eh / 2, ew - 1.0, eh, [{ runs: [{ text: "OneLake   ", face: HAND, bold: true, size: 18, color: C.lake },
      { text: "REVIEW_INSIGHTS, one Iceberg table", face: UI, size: 14, color: C.ink }] }], { align: "center", valign: "middle", name: "s5-lake-text" });
    // Straight vertical arrows, card bottom to the ellipse edge (and back up), like the straight flows of act 1.
    const ax = 2.05, edge = cy - (eh / 2) * Math.sqrt(1 - (ax / (ew / 2)) ** 2);
    p.layer("s5-write").arrow(W / 2 - ax, y + h + 0.1, W / 2 - ax, edge - 0.06, { s: C.snowDark, sw: 2.4, head: 0.2 });
    p.text(W / 2 - ax - 1.6, y + h + 0.12, 1.42, 0.45, "writes", { face: HAND, bold: true, size: 16, color: C.snowDark, align: "right", name: "s5-write-label" });
    p.layer("s5-read").arrow(W / 2 + ax, edge - 0.06, W / 2 + ax, y + h + 0.1, { s: C.fabDark, sw: 2.4, head: 0.2 });
    p.text(W / 2 + ax + 0.18, y + h + 0.12, 1.42, 0.45, "reads", { face: HAND, bold: true, size: 16, color: C.fabDark, name: "s5-read-label" });
    footer(p);
    plan(11, [{ prefix: "s5-snow", effect: "fade", duration: 0.5 }, { prefix: "s5-write", effect: "wipe", duration: 0.5 },
      { prefix: "s5-lake", effect: "fade", duration: 0.5 }, { prefix: "s5-read", effect: "wipe", duration: 0.5 },
      { prefix: "s5-fab", effect: "fade", duration: 0.5 }, { prefix: "s5-answer", effect: "fade", duration: 0.6, delay: 0.5 }]);
    await p.finish("The review and the answer are real outputs: AI_SENTIMENT and AI_CLASSIFY in sql/30_demo_act3.sql, " +
      "and the Fabric data agent asked through its MCP endpoint (scripts/test_data_agent.py).");
  }
  // 6 ---------- Act 4
  {
    const p = page();
    title(p, NAMES.acts[4], { kicker: "Act 4", color: C.pbiDark });
    const after = path.join(ASSETS, "act4-after.png"), before = path.join(ASSETS, "act4-before.png");
    await print(p, after, { x: 0.3, y: 1.55, w: 6.9, aspect: 16 / 9, angle: -1.5, name: "s6-print", focus: "north",
      caption: `The ${NAMES.report} report, in Direct Lake` });
    const meta = await sharp(after).metadata(), k = meta.width / 1280;
    const cardRect = { left: Math.round(980 * k), top: Math.round(100 * k), width: Math.round(286 * k), height: Math.round(92 * k) };
    const crop = async f => "image/png;base64," + (await sharp(f).extract(cardRect).png().toBuffer()).toString("base64");
    const cx = 8.45, cw = 4.1, ch = cw * 92 / 286, by = 2.1, ay = by + ch + 1.52;
    p.text(cx, by - 0.44, cw, 0.4, "Before", { face: HAND, bold: true, size: 17, color: C.soft });
    const fb = p.layer("s6-before");
    fb.rect(cx - 0.05, by - 0.05, cw + 0.1, ch + 0.1, { s: C.line, f: C.white, sw: 1.2, rough: 0.4 });
    p.picture(await crop(before), cx, by, cw, ch, { name: "s6-before-crop" });
    const ar = p.layer("s6-arrow");
    ar.arrow(cx + 0.45, by + ch + 0.17, cx + 0.45, ay - 0.62, { s: C.pbiDark, sw: 2.4, head: 0.22 });
    p.text(cx + 0.85, by + ch + 0.1, cw - 0.85, ay - by - ch - 0.66, [{ text: "1 row inserted in Snowflake", face: UIS, size: 15.5, color: C.ink, after: 2 },
      { text: "15 to 70 s later, nobody pressed refresh", size: 14, color: C.soft }], { valign: "middle", name: "s6-arrow-text" });
    const fa2 = p.layer("s6-after");
    fa2.rect(cx - 0.07, ay - 0.07, cw + 0.14, ch + 0.14, { s: C.pbi, f: C.pbiTint, sw: 2.2, rough: 0.5 });
    p.picture(await crop(after), cx, ay, cw, ch, { name: "s6-after-crop" });
    p.text(cx, ay - 0.5, cw, 0.42, "After", { face: HAND, bold: true, size: 17, color: C.pbiDark, name: "s6-after-label" });
    footer(p);
    plan(10, [{ prefix: "s6-print", effect: "fade", duration: 0.6 }, { prefix: "s6-before", effect: "fade", duration: 0.5 },
      { prefix: "s6-arrow", effect: "wipe", duration: 0.6, delay: 0.4 }, { prefix: "s6-after", effect: "fade", duration: 0.6, delay: 0.2 }]);
    await p.finish("Screenshots of the real report, exported before and after sql/40_demo_act4.sql.");
  }

  // 7 ---------- Come see it live
  {
    const p = page();
    await print(p, path.join(ASSETS, "photos", "closer.jpg"), { x: 0.3, y: 0.55, w: 5.3, aspect: 4 / 3, angle: -2, name: "s7-photo",
      caption: "Les Arcs.\nVal Poudreuse still does not exist.", credit: "closer" });
    const x = 6.75, cw = W - M - x;
    p.text(x, 0.9, cw, 0.9, "Want to see it live?", { face: HAND, bold: true, size: fitSize("Want to see it live?", HAND, true, cw, 40, 30), valign: "middle", name: "s7-cta-title" });
    p.text(x, 1.95, cw, 1.4, "Ask anyone at the booth. The demo takes about 10 minutes and runs on real Snowflake and Fabric accounts.",
      { face: UI, size: 20, color: C.ink, name: "s7-cta-body" });
    const qr = "image/png;base64," + fs.readFileSync(path.join(ASSETS, "qr-learn.png")).toString("base64");
    const qy = 3.65, qs = 1.95;
    p.layer("s7-qr-frame").rect(x - 0.08, qy - 0.08, qs + 0.16, qs + 0.16, { s: C.ink, f: C.white, sw: 1.3, rough: 0.5 });
    p.picture(qr, x, qy, qs, qs, { name: "s7-qr-code" });
    p.text(x + qs + 0.45, qy + 0.05, cw - qs - 0.45, 1.2, [{ text: "How it works, on Microsoft Learn", face: UIS, size: 17, color: C.ink, after: 4 },
      { text: "learn.microsoft.com/fabric/onelake/", face: UI, size: 13, color: C.soft },
      { text: "onelake-iceberg-snowflake", face: UI, size: 13, color: C.soft }], { name: "s7-qr-text" });
    p.text(x + qs + 0.45, qy + 1.35, cw - qs - 0.45, 0.6, "Point your phone camera at the code.", { face: HAND, size: 16, color: C.fabDark, name: "s7-qr-hint" });
    let lx = x; const ly = 5.85;
    p.icon(si.SiSnowflake, C.snow, lx, ly, 0.42); lx += 0.55;
    p.text(lx, ly - 0.05, textW("Snowflake", UIS, 16) + 0.1, 0.52, "Snowflake", { face: UIS, size: 16, color: C.snowDark, valign: "middle" }); lx += textW("Snowflake", UIS, 16) + 0.2;
    p.text(lx, ly - 0.05, 0.3, 0.52, "×", { face: UI, size: 17, color: C.soft, valign: "middle", align: "center" }); lx += 0.4;
    p.icon(fa.FaLayerGroup, C.fab, lx, ly, 0.42); lx += 0.55;
    p.text(lx, ly - 0.05, textW("Microsoft Fabric", UIS, 16) + 0.1, 0.52, "Microsoft Fabric", { face: UIS, size: 16, color: C.fabDark, valign: "middle" });
    footer(p);
    plan(10, [{ prefix: "s7-photo", effect: "fade", duration: 0.6 }, { prefix: "s7-cta", effect: "fade", duration: 0.5 },
      { prefix: "s7-qr", effect: "fade", duration: 0.5, delay: 0.3 }]);
    await p.finish(`Photo: ${PHOTOS.closer.title}, ${PHOTOS.closer.author}, ${PHOTOS.closer.license}, ${PHOTOS.closer.source}. QR code: https://learn.microsoft.com/fabric/onelake/onelake-iceberg-snowflake`);
  }

  fs.mkdirSync(RENDER, { recursive: true });
  fs.writeFileSync(path.join(RENDER, "motion.json"), JSON.stringify({ slides: motion }, null, 1));
  await kit.writeDeck(deck, OUT, path.join(RENDER, "geometry.json"));
}

main().catch(e => { console.error(e); process.exit(1); });
