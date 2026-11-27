// Builds the README banner: the CC0 photo of Val Thorens under a dark gradient, with the decks' fonts, colors and act names.
// node build_banner.js writes deck/render/banner/banner.pptx; python export_banner.py renders it to docs/banner.jpg (2400 x 810).
// Usage: node build_banner.js   (NODE_PATH = global node_modules with pptxgenjs, sharp, react, react-dom, react-icons)
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const sharp = require("sharp");
const fa = require("react-icons/fa");
const si = require("react-icons/si");
const kit = require("./notes_kit");
const { C, NAMES, HAND, UI, UIS, textW, lineH, baseline, capH, iconData, Sketch } = kit;

const BW = 13.333, BH = 4.5, PX = 180;
const OUT = path.join(__dirname, "render", "banner");
const PHOTO = JSON.parse(fs.readFileSync(path.join(__dirname, "booth", "photos", "credits.json"), "utf8")).hero;
const NAVY = "0A1C2E", FAB_LIGHT = "5FD3B3";
const ACT_FILL = { 1: C.snow, 2: C.fab, 3: C.ai, 4: C.pbi };

// Photo, a left-to-right navy gradient for the text, a darker bottom band for the act chips, and the decks' dot grid.
async function background() {
  const w = Math.round(BW * PX), h = Math.round(BH * PX);
  const photo = await sharp(path.join(__dirname, "booth", "photos", PHOTO.file)).resize(w, h, { fit: "cover", position: "centre" }).toBuffer();
  let dots = "";
  for (let y = 18; y < h; y += 30) for (let x = 18; x < w * 0.55; x += 30) dots += `<circle cx="${x}" cy="${y}" r="1.5"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs>
      <linearGradient id="side" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#${NAVY}" stop-opacity="0.95"/><stop offset="0.4" stop-color="#${NAVY}" stop-opacity="0.88"/>
        <stop offset="0.58" stop-color="#${NAVY}" stop-opacity="0.45"/><stop offset="0.78" stop-color="#${NAVY}" stop-opacity="0.1"/>
        <stop offset="1" stop-color="#${NAVY}" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="foot" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0.7" stop-color="#${NAVY}" stop-opacity="0"/><stop offset="1" stop-color="#${NAVY}" stop-opacity="0.45"/>
      </linearGradient>
      <linearGradient id="fade" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.09"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#side)"/><rect width="100%" height="100%" fill="url(#foot)"/>
    <g fill="url(#fade)">${dots}</g></svg>`;
  const img = await sharp(photo).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 92 }).toBuffer();
  return "image/jpeg;base64," + img.toString("base64");
}

async function main() {
  const pres = new pptxgen();
  pres.defineLayout({ name: "BANNER", width: BW, height: BH });
  pres.layout = "BANNER";
  pres.author = NAMES.demo;
  pres.title = `${NAMES.demo} banner`;
  const s = pres.addSlide();
  s.background = { data: await background() };
  const text = (t, x, y, w, h, o) => s.addText(t, Object.assign({ x, y, w, h, margin: 0, fit: "none", valign: "top", color: "FFFFFF" }, o));
  const M = 0.6;

  let x = M; const ly = 0.45, logo = 0.34;
  s.addImage({ data: await iconData(si.SiSnowflake, C.snow), x, y: ly, w: logo, h: logo }); x += logo + 0.12;
  text("Snowflake", x, ly - 0.05, textW("Snowflake", UIS, 14) + 0.1, 0.44, { fontFace: UIS, fontSize: 14, valign: "middle" }); x += textW("Snowflake", UIS, 14) + 0.2;
  text("×", x, ly - 0.05, 0.3, 0.44, { fontFace: UI, fontSize: 15, color: "AFC0CD", align: "center", valign: "middle" }); x += 0.42;
  s.addImage({ data: await iconData(fa.FaLayerGroup, FAB_LIGHT), x, y: ly, w: logo, h: logo }); x += logo + 0.12;
  text("Microsoft Fabric", x, ly - 0.05, textW("Microsoft Fabric", UIS, 14) + 0.1, 0.44, { fontFace: UIS, fontSize: 14, valign: "middle" });

  // "Operation" above a large "Powder Day", underlined with the decks' yellow highlighter stroke.
  const opTop = 0.92, op = 32, pd = 58, cap = capH(HAND, pd, true);
  text("Operation", M, opTop, 6, lineH(HAND, op), { fontFace: HAND, bold: true, fontSize: op });
  const pdBase = opTop + baseline(op) + 0.22 + cap, pdTop = pdBase - baseline(pd), pdW = textW("Powder Day", HAND, pd, true);
  const marker = new Sketch(7);
  marker.line(M + 0.08, pdBase + 0.2, M + pdW - 0.1, pdBase + 0.15, { s: C.hi, sw: 7, rough: 1.1, bow: 1.5, qa: false });
  s.addImage({ data: await marker.png(), x: 0, y: 0, w: kit.W, h: kit.H });
  text("Powder Day", M, pdTop, pdW + 0.5, lineH(HAND, pd), { fontFace: HAND, bold: true, fontSize: pd });

  text("Snowflake and Microsoft Fabric share\none copy of the data in OneLake.", M, pdBase + 0.45, 6.2, 0.75, { fontFace: UI, fontSize: 17, color: "E3ECF2" });

  // The four acts as a 2 x 2 grid of equal pills, kept on the dark side of the gradient.
  const ch = 0.38, d = 0.28, w = 0.46 + Math.max(...[1, 2, 3, 4].map(n => textW(NAMES.acts[n], UIS, 11.5))) + 0.22;
  for (const n of [1, 2, 3, 4]) {
    const label = NAMES.acts[n], tw = textW(label, UIS, 11.5);
    const cx = M + ((n - 1) % 2) * (w + 0.12), cy = 3.36 + Math.floor((n - 1) / 2) * (ch + 0.08);
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: cx, y: cy, w, h: ch, rectRadius: ch / 2,
      fill: { color: "FFFFFF", transparency: 86 }, line: { color: "FFFFFF", transparency: 55, width: 0.75 } });
    s.addShape(pres.shapes.OVAL, { x: cx + 0.06, y: cy + (ch - d) / 2, w: d, h: d, fill: { color: ACT_FILL[n] }, line: { color: "FFFFFF", width: 0.75 } });
    text(String(n), cx + 0.06, cy + (ch - d) / 2, d, d, { fontFace: UIS, fontSize: 10.5, align: "center", valign: "middle" });
    text(label, cx + 0.44, cy, tw + 0.12, ch, { fontFace: UIS, fontSize: 11.5, valign: "middle" });
  }

  text(`Photo: Val Thorens, ${PHOTO.author}, ${PHOTO.license}, via Wikimedia Commons`, BW - 0.4 - 5.2, BH - 0.42, 5.2, 0.24,
    { fontFace: UI, fontSize: 9.5, color: "E3ECF2", align: "right" });

  fs.mkdirSync(OUT, { recursive: true });
  await pres.writeFile({ fileName: path.join(OUT, "banner.pptx") });
  console.log("written:", path.join(OUT, "banner.pptx"));
}

main().catch(e => { console.error(e); process.exit(1); });
