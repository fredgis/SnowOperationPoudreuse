// Renders the report header illustration (sky gradient, mountains, gondola, snowflakes) to PNG.
// Usage: node make_images.js   (NODE_PATH must point to the global node_modules for sharp)
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

function snowflake(x, y, r, opacity) {
  let lines = "";
  for (let i = 0; i < 3; i++) {
    const a = (Math.PI / 3) * i;
    const dx = r * Math.cos(a), dy = r * Math.sin(a);
    lines += `<line x1="${x - dx}" y1="${y - dy}" x2="${x + dx}" y2="${y + dy}"/>`;
  }
  return `<g stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round" opacity="${opacity}">${lines}</g>`;
}

const flakes = [[700, 18, 4, 0.55], [745, 70, 3, 0.45], [905, 14, 3.5, 0.6], [1015, 12, 3, 0.5], [1150, 16, 4, 0.55],
  [1230, 28, 3, 0.5], [960, 58, 2.5, 0.4], [1110, 78, 3, 0.45], [650, 50, 2.5, 0.35]]
  .map(([x, y, r, o]) => snowflake(x, y, r, o)).join("");

const header = `<svg xmlns="http://www.w3.org/2000/svg" width="2560" height="192" viewBox="0 0 1280 96">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#0E4F75"/>
      <stop offset="0.5" stop-color="#1E9ED1"/>
      <stop offset="1" stop-color="#117865"/>
    </linearGradient>
  </defs>
  <rect width="1280" height="96" fill="url(#sky)"/>
  <polygon points="640,96 760,44 830,74 930,26 1030,70 1110,36 1200,62 1280,40 1280,96" fill="#FFFFFF" fill-opacity="0.14"/>
  <polygon points="700,96 820,52 900,96" fill="#FFFFFF" fill-opacity="0.22"/>
  <polygon points="860,96 990,38 1120,96" fill="#FFFFFF" fill-opacity="0.26"/>
  <polygon points="1050,96 1170,50 1280,96" fill="#FFFFFF" fill-opacity="0.22"/>
  <polygon points="990,38 974,52 983,49 990,55 998,49 1006,52" fill="#FFFFFF" fill-opacity="0.95"/>
  <polygon points="820,52 808,62 815,60 820,65 826,60 832,62" fill="#FFFFFF" fill-opacity="0.9"/>
  <polygon points="1170,50 1158,60 1165,58 1170,63 1176,58 1182,60" fill="#FFFFFF" fill-opacity="0.9"/>
  <line x1="610" y1="3" x2="1280" y2="14" stroke="#FFFFFF" stroke-opacity="0.85" stroke-width="1.4"/>
  <line x1="660" y1="3.8" x2="660" y2="16" stroke="#FFFFFF" stroke-width="1.4"/>
  <rect x="648" y="16" width="24" height="18" rx="4" fill="#FBE38E" stroke="#1F2A37" stroke-width="1"/>
  <rect x="652" y="20" width="7" height="6" rx="1" fill="#D6F0FB"/>
  <rect x="661" y="20" width="7" height="6" rx="1" fill="#D6F0FB"/>
  ${flakes}
</svg>`;

(async () => {
  const out = path.join(__dirname, "..", "StaticResources", "RegisteredResources");
  fs.mkdirSync(out, { recursive: true });
  await sharp(Buffer.from(header)).png().toFile(path.join(out, "powderday_header.png"));
  console.log("written:", path.join(out, "powderday_header.png"));
})();
