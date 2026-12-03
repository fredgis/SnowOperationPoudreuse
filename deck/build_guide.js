// Builds the presenter guide, Operation-Powder-Day-guide.pptx: Fabric Notes look (dotted paper, handwritten titles,
// hand-drawn strokes) on a strict, professional grid. Shared style and measured text boxes: notes_kit.js.
// Usage: node build_guide.js   (NODE_PATH = global node_modules with pptxgenjs, sharp, react, react-dom, react-icons)
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const fa = require("react-icons/fa");
const si = require("react-icons/si");
const kit = require("./notes_kit");
const { W, H, M, C, NAMES, HAND, UI, UIS, MONO, ACT, textW, lineH, baseline, capH, wrap, fitSize, Page,
  header, pill, badge, iconBadge, cardHeader, chips, highlightLine } = kit;

const OUT = path.join(__dirname, "..", "pitch", "Operation-Powder-Day-guide.pptx");
const GEO = path.join(__dirname, "render", "guide", "geometry.json");
const TOTAL = 14;
const COVER = "image/jpeg;base64," + fs.readFileSync(path.join(__dirname, "booth", "cover.jpg")).toString("base64");
const footer = p => kit.footer(p, NAMES.footer, TOTAL);

// ---------- slides ----------
async function main() {
  const deck = await kit.newDeck(pptxgen, "Operation Powder Day guide");
  let n = 0;
  const page = () => new Page(deck, ++n);

  // 1 ---------- Cover: the demo artwork, full bleed (deck/booth/cover.jpg)
  {
    const p = page();
    p.picture(COVER, 0, 0, W, H, { name: "cover", qa: false });
    await p.finish("Opening line: \"Today, a ski resort. Snowflake runs the business side, Fabric runs the mountain. And they share ONE copy of the data.\"\n" +
      "Promise the audience: no slides during the demo itself, only live product. This deck is your crib sheet.");
  }

  // 2 ---------- The story
  {
    const p = page(), sk = p.sk;
    header(p, "The story", "Val Poudreuse: two teams, one mountain of data", C.soft);
    const cols = [
      { x: M, a: ACT[1], icon: si.SiSnowflake, title: "Snowflake team", sub: "Runs the business side",
        stats: [["157K", "pass sales"], ["€33M", "revenue"], ["20K", "customers"]], label: "Iceberg tables written by Snowflake",
        tables: ["SKI_PASSES", "PASS_SALES", "CUSTOMERS", "PROMOTIONS", "REVIEWS"] },
      { x: W - M - 5.3, a: ACT[2], icon: fa.FaLayerGroup, title: "Fabric team", sub: "Runs the mountain and the BI",
        stats: [["723K", "lift scans"], ["10.2 min", "avg wait"], ["Live", "Power BI report"]], label: "Delta tables written by Spark",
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
      p.text(c.x + 0.3, y + 2.5, w - 0.6, 0.3, c.label, { face: UIS, size: 12, color: C.soft });
      chips(p, c.x + 0.3, y + 2.88, w - 0.6, c.tables, c.a.c, c.a.dark);
    }
    const gl = M + w, gr = W - M - w;
    sk.arrow(gl + 0.2, 3.5, gr - 0.2, 3.5, { s: C.ai, sw: 1.8 });
    sk.arrow(gr - 0.2, 4.1, gl + 0.2, 4.1, { s: C.ai, sw: 1.8 });
    p.text(gl, 2.98, gr - gl, 0.4, "share", { face: HAND, bold: true, size: 13, color: C.aiDark, align: "center", valign: "bottom" });
    p.text(gl, 4.22, gr - gl, 0.4, "no copy", { face: HAND, bold: true, size: 13, color: C.aiDark, align: "center" });
    highlightLine(p, 6.08, "Each team keeps its own engine, and nobody copies data to the other side.");
    footer(p);
    await p.finish("Set the scene. The resort is fictional but the setup is real: two teams on two platforms, sharing one lake.\n" +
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
      p.text(l + 0.05, yy - 0.66, r - l - 0.1, 0.52, [{ text: `Act ${act}`, face: UIS, size: 11, color: a.dark }, { text: label, face: UIS, size: 12, color: C.ink }],
        { align: "center", valign: "bottom" });
    };
    flow(gaps[0], rowA.y + rowA.h / 2, 1, 1, "writes");
    flow(gaps[1], rowA.y + rowA.h / 2, 1, 1, "reads");
    flow(gaps[1], rowB.y + rowB.h / 2, -1, 2, "writes");
    flow(gaps[0], rowB.y + rowB.h / 2, -1, 2, "reads");
    highlightLine(p, 5.92, "OneLake keeps one set of Parquet files and serves them in both formats.", 15);
    footer(p);
    await p.finish("Explain the picture once, then never show a slide again.\n" +
      "Act 1: Snowflake writes Iceberg tables whose files live in OneLake (external volume on the Fabric item STATION). Fabric reads them through a virtual Delta log.\n" +
      "Act 2: Fabric writes Delta tables in the lakehouse. OneLake publishes virtual Iceberg metadata, and Snowflake reads them through the OneLake Iceberg REST catalog (catalog-linked database FABRIC_OPS).\n" +
      "Act 3: Cortex AI writes its scores as one more Iceberg table, so Fabric reads them the same way as in act 1.\n" +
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
      [["STATION database", "6 Iceberg tables, Snowflake-managed", "external volume STATION_VOL", "Cortex AI writes REVIEW_INSIGHTS"],
        ["FABRIC_OPS", "catalog-linked database", "lifts · lift_scans · weather · calendar"],
        ["Catalog integration", "OneLake Iceberg REST catalog", "Entra app · vended credentials"]],
      [["Item STATION", "Snowflake database item", "Iceberg files + virtual Delta log"],
        ["Lakehouse LH_STATION", "Delta tables written by Spark", "+ virtual Iceberg metadata"],
        ["Schema shortcut snowflake", "LH_STATION → item STATION tables"]],
      [["SQL analytics endpoint", "T-SQL on the Snowflake tables"],
        ["Notebook NB_Resort_Operations", "Spark writes Delta"],
        ["Model, report, data agent", "Direct Lake model Val Poudreuse", "Control Room report · data agent"]],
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
      p.text(l + 0.15, yy - 0.7, r - l - 0.3, 0.52, [{ text: `Act ${act}`, face: UIS, size: 10.5, color: a.dark }, { text: label, face: UIS, size: 10.5, color: C.ink }],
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
      "Act 3: Cortex AI writes REVIEW_INSIGHTS, a sixth Iceberg table in STATION. The model reads it through the shortcut, and the data agent answers from the model.\n" +
      "Act 4: the semantic model reads LH_STATION in Direct Lake, including the schema shortcut to the Snowflake tables.");
  }

  // 5 ---------- Run of show
  {
    const p = page(), sk = p.sk;
    header(p, "Run of show", "Four acts, about ten minutes", C.soft);
    const acts = [
      { n: 1, t: NAMES.acts[1], d: "Iceberg tables in OneLake, queried from Fabric with T-SQL.", f: "sql\\10_demo_act1.sql", time: "2 min" },
      { n: 2, t: NAMES.acts[2], d: "Live Spark data joined with Snowflake customers in one query.", f: "sql\\20_demo_act2.sql", time: "3 min" },
      { n: 3, t: NAMES.acts[3], d: "Cortex AI scores 400 reviews, then a Fabric data agent answers questions.", f: "sql\\30_demo_act3.sql", time: "3 min" },
      { n: 4, t: NAMES.acts[4], d: "Insert a row in Snowflake, watch the Direct Lake report move.", f: "sql\\40_demo_act4.sql", time: "2 min" },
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
    await p.finish("The whole demo is four acts, about ten minutes.\n" +
      "Keep an eye on time: acts 1 and 4 are short and visual, act 2 is where the cross-platform SQL lands, act 3 is the one people remember.");
  }

  // 6 ---------- Pre-flight
  {
    const p = page(), sk = p.sk;
    header(p, "Pre-flight · T-15 min", "Before you go on stage", C.soft);
    const items = [
      ["The Fabric capacity is running", "Azure portal » your Fabric capacity » Resume (if paused)"],
      ["Snowsight is open", "ACCOUNTADMIN · COMPUTE_WH · one tab per demo SQL file"],
      ["The Fabric workspace is open", "Tabs: STATION · LH_STATION · report · data agent"],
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

  // 7 to 10 ---------- Acts (shared layout)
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
    p.text(rx + 0.66, 2.06, 2, 0.3, "Say it", { face: UIS, size: 12.5, color: C.pbiDark, valign: "middle" });
    p.text(rx + 0.3, 2.42, rw - 0.6, sayH - 0.72, say, { face: HAND, size: 14, color: C.ink, valign: "middle" });
    sk.card(rx, ey, rw, eh, { s: a.c, f: C.white, shadow: a.shadow, sw: 1.4 });
    p.icon(fa.FaEye, a.dark, rx + 0.3, ey + 0.23, 0.26);
    p.text(rx + 0.66, ey + 0.21, 2, 0.3, "Expect", { face: UIS, size: 12.5, color: a.dark, valign: "middle" });
    p.text(rx + 0.3, ey + 0.57, rw - 0.6, eh - 0.75, expect.map(e => ({ text: e, bullet: true, after: 3 })), { face: UI, size: 13.5, valign: "middle" });
    footer(p);
    await p.finish(notes);
  };

  await actSlide(1, NAMES.acts[1], "2 min", [
    ["Snowsight » Catalog » Database Explorer", "STATION » PUBLIC » Iceberg Tables » PASS_SALES"],
    [[["Snowsight » run "], ["sql\\10_demo_act1.sql", true]], "DESC EXTERNAL VOLUME shows the storage: onelake.dfs.fabric.microsoft.com"],
    ["Fabric » demo workspace » item STATION", "Open schema PUBLIC, click PASS_SALES for a data preview"],
    ["Item STATION » SQL analytics endpoint", "New SQL query » SELECT TOP 10 * FROM [PUBLIC].[PASS_SALES]"],
  ], "Snowflake just wrote these tables, but the files live in OneLake. Fabric reads that same copy, and nobody had to export anything.",
  ["6 Iceberg tables in STATION", "157K sales · €33M revenue", "Same rows in Snowsight and in Fabric"],
  "Show that the tables are Snowflake-managed Iceberg tables (SHOW ICEBERG TABLES) and that the external volume points to OneLake.\n" +
  "Then switch to Fabric: the item STATION is a Snowflake database item. Preview PASS_SALES, then run T-SQL on the SQL analytics endpoint.\n" +
  "If someone asks: Fabric reads through a virtual Delta log generated by OneLake from the Iceberg metadata.");

  await actSlide(2, NAMES.acts[2], "3 min", [
    ["Notebook NB_Resort_Operations", "Run the cell \"Live lift scans\": 500 scans stamped now"],
    [[["Snowsight » "], ["sql\\20_demo_act2.sql", true], [" » query 5"]], "lift_scans_today = 500, seconds after the cell ends"],
    ["Query 3: Fabric scans × Snowflake customers", "Families wait 14 min at the Glacier Gondola"],
    ["Query 4: Fabric weather × Snowflake sales", "Powder days sell the most, storms halve revenue"],
  ], "Fabric wrote these Delta tables. OneLake also exposes them as Iceberg, so Snowflake queries them like its own tables and joins them with its customers.",
  ["Fabric to Snowflake in under 5 s", "Snow ≈ €299K per day, storm ≈ €142K", "One SQL query reads both platforms"],
  "Run the notebook cell first (session already warm), then switch to Snowsight and run query 5: the 500 new scans are already there.\n" +
  "Query 3 joins FABRIC_OPS.\"dbo\".lift_scans (Fabric) with STATION.PUBLIC.CUSTOMERS (Snowflake).\n" +
  "Query 4 is the business punchline: powder days sell more passes. Weather comes from Fabric, sales from Snowflake.\n" +
  "Technical detail if asked: catalog-linked database over the OneLake Iceberg REST catalog, with credentials vended by OneLake.");

  await actSlide(3, NAMES.acts[3], "3 min", [
    [[["Snowsight » run "], ["sql\\30_demo_act3.sql", true], [" » query 1"]], "Cortex reads one review and returns its sentiment and its topic"],
    ["Query 2, then query 4", "Scores the 400 reviews (about 20 s), then joins them with Fabric wait times"],
    ["Report » page \"What skiers say\"", "The Cortex scores next to the waits, read in Direct Lake"],
    ["Fabric » Val Poudreuse data agent", "Ask: \"Which lifts have long waits and bad reviews?\""],
  ], "Cortex scored every review inside Snowflake and saved the scores as an Iceberg table in OneLake. The report and the Fabric agent read that same table.",
  ["Breakdowns: every review negative", "Two gondolas: about half negative", "Agent: Glacier, Panorama, Marmots"],
  "Query 1 is the hook: a plain SELECT, and Cortex returns a sentiment and a topic for a review written by a skier.\n" +
  "Query 2 rewrites REVIEW_INSIGHTS with INSERT OVERWRITE, so Fabric keeps the same table and simply sees a new snapshot. It takes 15 to 30 s, so talk over it.\n" +
  "Query 4 is the cross-platform moment: Cortex scores from Snowflake joined with wait times computed from the Fabric lift scans. Panorama and Glacier gondolas: about 14 min of wait, about half of the reviews negative.\n" +
  "The report page reads REVIEW_INSIGHTS through the snowflake shortcut. The data agent answers in about 25 s from the same model and names Glacier Gondola, Panorama Gondola and Marmots Chairlift.\n" +
  "Cost: Cortex draws on the Snowflake trial credits first, and the resource monitor POWDER_DAY_CAP stops everything at 185 credits (sql\\00_cost_cap.sql).");

  await actSlide(4, NAMES.acts[4], "2 min", [
    ["Report \"Val Poudreuse - Powder Day Control Room\"", "Latest promotion = Spring skiing · Active promotions = 0"],
    [[["Snowsight » run "], ["sql\\40_demo_act4.sql", true]], "Inserts \"Powder happy hour -20%\" + 300 sales"],
    ["Back to the report, wait 15 to 70 s", "Click Refresh in the report bar if the page has not moved"],
    ["Point at the cards", "Latest promotion · Promotions table · Active promotions = 1"],
  ], "Nobody pressed refresh. Power BI reads the Snowflake Iceberg table straight from OneLake, in Direct Lake mode.",
  ["Latest promotion: Powder happy hour · -20%", "Active promotions: 0 → 1", "Reset: sql\\99_reset_demo.sql"],
  "Have the report on screen BEFORE running the SQL so the audience sees the change.\n" +
  "Measured latency: 15 to 70 seconds with automatic Direct Lake updates. Fill the gap: explain that Snowflake committed a new Iceberg snapshot in OneLake and Power BI reframes on the new version.\n" +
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
        ["Live cell, report, agent", "NB_Resort_Operations · Control Room · data agent"]] },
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
      ["The report has not moved after 90 s", "Click Refresh in the report; else semantic model » Refresh now"],
      ["The notebook cell is slow (cold Spark)", "Warm it up before; fallback: show query 3 on existing data"],
      ["A Snowflake query hangs a few seconds", "COMPUTE_WH is auto-resuming, keep talking"],
      ["The data agent is slow or vague", "Ask the exact question again; fallback: query 4 of act 3"],
      ["Wi-Fi is down", "Phone hotspot, then the backup video"],
      ["Leftovers from a rehearsal", "sql\\99_reset_demo.sql; full rebuild: README » Rebuild the data"],
    ];
    const h = 0.62;
    rows.forEach(([pb, fix], i) => {
      const y = 1.8 + i * (h + 0.1);
      sk.card(M, y, W - 2 * M, h, { s: "AEB7BE", f: C.white, sw: 1.1 });
      p.icon(fa.FaExclamationTriangle, C.warn, M + 0.28, y + (h - 0.3) / 2, 0.3);
      p.text(M + 0.78, y, 4.75, h, pb, { face: UIS, size: 14.5, color: C.ink, valign: "middle" });
      sk.arrow(6.25, y + h / 2, 6.95, y + h / 2, { s: C.fab, sw: 1.6 });
      p.text(7.15, y, W - M - 7.15 - 0.25, h, fix, { face: UI, size: 13.5, color: C.ink, valign: "middle" });
    });
    highlightLine(p, 6.2, "Measured: Fabric to Snowflake in under 5 s  ·  Snowflake to Power BI in 15 to 70 s", 14.5);
    footer(p);
    await p.finish("Latencies were measured on the real environment (scripts test_live_act2.py and test_live_act4.py).\n" +
      "Re-run both scripts after any change: they also reset the demo.");
  }

  // 13 ---------- Costs between events: OneLake on demand (Microsoft Learn, On-demand billing preview, November 2026)
  {
    const p = page(), sk = p.sk;
    header(p, "Costs between events · preview", "Pause closes OneLake, F0 keeps it open", C.soft);
    const w = (W - 2 * M - 0.5) / 3, y = 1.8, h = 3.8, plain = { s: "AEB7BE", f: C.white, sw: 1.1 };
    // the F0 card is the only colored one: it is the option to pick between events
    const cols = [
      { icon: fa.FaPause, color: C.warn, title: "Pause the capacity", titleColor: C.ink, sub: "What we do today", card: plain, rows: [
        ["You pay", "Storage only, per GB"],
        ["OneLake", "Closed: Snowflake can't write STATION or read FABRIC_OPS"],
        ["How", "Azure portal » Fabric capacity » Pause"]] },
      { icon: fa.FaCoins, color: C.fab, title: "Resize to F0", titleColor: C.fabDark, sub: "No provisioned CUs",
        card: { s: C.fab, f: C.fabTint, shadow: C.fabShadow, sw: 1.5 }, rows: [
        ["You pay", "Storage and the transactions actually made, no fixed price"],
        ["OneLake", "Open, billed on demand: Snowflake keeps reading and writing"],
        ["How", "Azure portal » Scale » Change size » F0, then back to F4 for the demo"]] },
      { icon: fa.FaSlidersH, color: C.soft, title: "F4 + OneLake on demand", titleColor: C.ink, sub: "Hybrid capacity", card: plain, rows: [
        ["You pay", "The F4, plus OneLake operations on their own meter"],
        ["OneLake", "Open, and its reads and writes stop using the F4's CUs"],
        ["How", "Admin portal » Capacity settings » On-demand billing » OneLake"]] },
    ];
    cols.forEach((c, i) => {
      const x = M + i * (w + 0.25);
      sk.card(x, y, w, h, c.card);
      cardHeader(p, x, y, w, c.icon, c.color, c.title, c.titleColor, c.sub);
      c.rows.forEach(([label, value], r) => {
        const ry = y + 1.12 + r * 0.86;
        if (r > 0) sk.line(x + 0.3, ry - 0.08, x + w - 0.3, ry - 0.08, { s: C.line, sw: 0.9, rough: 0.4 });
        p.text(x + 0.3, ry, w - 0.6, 0.26, label, { face: UIS, size: 11.5, color: C.soft });
        p.text(x + 0.3, ry + 0.25, w - 0.6, 0.5, value, { face: UI, size: 12.5, color: C.ink });
      });
    });
    highlightLine(p, 5.85, "OneLake on demand (East US 2): 10,000 reads of 4 MB ≈ $0.005  ·  10,000 writes ≈ $0.08", 14);
    p.text(M, 6.35, W - 2 * M, 0.3, "Preview  ·  needs on-demand quota in the region, which can default to 0  ·  Spark on F0 has its own on-demand billing",
      { face: UI, size: 11.5, color: "52616D" });
    footer(p);
    await p.finish("Use this slide when someone asks what it costs to keep the setup running, or whether a Snowflake customer has to buy a Fabric capacity to keep Iceberg tables in OneLake.\n" +
      "Pausing the capacity stops the compute bill, but OneLake then rejects every transaction: Snowflake can no longer write STATION or read FABRIC_OPS.\n" +
      "F0 (preview) has no provisioned CUs and no fixed price. OneLake is billed per GB and per transaction, so Snowflake keeps working. The rest of the demo (Spark, SQL endpoint, Power BI, data agent) was only tested on the F4, so resize back before going live.\n" +
      "The hybrid option keeps the F4 and moves OneLake reads and writes to their own meter, with a spend limit in CU hours over a rolling 24 hours. Snowflake traffic then cannot slow down the report.\n" +
      "Not tested on our environment yet. Sources: Microsoft Learn, On-demand billing (preview) and OneLake consumption, November 2026.");
  }

  // 14 ---------- Wrap-up
  {
    const p = page(), sk = p.sk;
    header(p, "Wrap-up", "What to remember", C.soft);
    const notes = [
      { t: "One copy of the data, in OneLake", f: "FFF1B8", sh: C.noteShadow, r: -2 },
      { t: "Iceberg and Delta on the same files", f: C.snowTint, sh: C.snowShadow, r: 1.5 },
      { t: "Each team keeps its own engine", f: C.fabTint, sh: C.fabShadow, r: -1.5 },
      { t: "Nothing to sync between them", f: C.aiTint, sh: C.aiShadow, r: 2 },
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
    await p.finish("Close on the four sticky notes and leave them on screen during questions.\n" +
      "Invite questions; the cheat sheet (slide 11) helps if someone asks to see a specific screen again.");
  }

  await kit.writeDeck(deck, OUT, GEO);
}

main().catch(e => { console.error(e); process.exit(1); });
