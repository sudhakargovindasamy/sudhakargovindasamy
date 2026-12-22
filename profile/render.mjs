import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as simpleIcons from 'simple-icons';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const configPath = path.join(__dirname, 'config.json');
const dataPath = path.join(__dirname, 'data', 'github.json');
const avatarPath = path.join(__dirname, 'avatar.jpg');
const cardsDir = path.join(__dirname, 'cards');
const readmePath = path.join(rootDir, 'README.md');

const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
await fs.mkdir(cardsDir, { recursive: true });

// Load live fetched GitHub data or fall back to clearly labeled sample data
let ghData;
try {
  ghData = JSON.parse(await fs.readFile(dataPath, 'utf8'));
} catch {
  ghData = {
    isSample: true,
    stats: { commits: 120, prs: 8, issues: 4, stars: 1, repos: 12, followers: 2 },
    languages: [
      { name: 'Python', color: '#3572A5', percent: 38 },
      { name: 'Java', color: '#B07219', percent: 26 },
      { name: 'JavaScript', color: '#F1E05A', percent: 20 },
      { name: 'TypeScript', color: '#3178C6', percent: 16 },
    ],
    streak: {
      totalContributions: 120,
      currentStreak: 3,
      currentStart: '',
      currentEnd: '',
      longestStreak: 14,
      longestStart: '',
      longestEnd: '',
    },
    weeks: [],
  };
}

// Load JetBrains Mono WOFF2 font buffers for subsetting
const fontDir = path.join(rootDir, 'node_modules', '@fontsource', 'jetbrains-mono', 'files');
const fontRegularBuf = await fs.readFile(path.join(fontDir, 'jetbrains-mono-latin-400-normal.woff2'));
const fontBoldBuf = await fs.readFile(path.join(fontDir, 'jetbrains-mono-latin-700-normal.woff2'));

const fontCache = new Map();
async function fontFaceCss(text, weights = [400, 700]) {
  const uniqueChars = [...new Set((text + ' 0123456789.-:>/()[]|+#@&→').split(''))].sort().join('');
  let css = '';
  for (const w of weights) {
    const cacheKey = `${w}:${uniqueChars}`;
    let b64 = fontCache.get(cacheKey);
    if (!b64) {
      const src = w >= 700 ? fontBoldBuf : fontRegularBuf;
      const subset = await subsetFont(src, uniqueChars, { targetFormat: 'woff2' });
      b64 = Buffer.from(subset).toString('base64');
      fontCache.set(cacheKey, b64);
    }
    css += `@font-face{font-family:'JBMono';font-style:normal;font-weight:${w};src:url(data:font/woff2;base64,${b64}) format('woff2');}`;
  }
  return css;
}

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function shortHash(text) {
  return crypto.createHash('sha1').update(String(text)).digest('hex').slice(0, 7);
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function findIconPath(slug) {
  if (!slug) return null;
  const key = 'si' + slug.charAt(0).toUpperCase() + slug.slice(1).toLowerCase();
  const icon = simpleIcons[key];
  if (icon?.path) return icon.path;
  // Fallback lookup across simpleIcons object
  for (const k of Object.keys(simpleIcons)) {
    if (k.startsWith('si') && simpleIcons[k]?.slug === slug) {
      return simpleIcons[k].path;
    }
  }
  return null;
}

function wrapText(text, maxChars) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length <= maxChars) {
      cur = (cur + ' ' + w).trim();
    } else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function formatDateShort(iso) {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

// 5x7 Pixel font for header name
const PIXEL_FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

// Preprocess avatar into 40x40 grayscale intensity matrix
let avatarGrid = null;
try {
  const { data, info } = await sharp(avatarPath)
    .resize(40, 40, { fit: 'cover', position: 'attention' })
    .grayscale()
    .normalise()
    .raw()
    .toBuffer({ resolveWithObject: true });
  avatarGrid = [];
  for (let y = 0; y < info.height; y++) {
    const row = [];
    for (let x = 0; x < info.width; x++) {
      row.push(data[y * info.width + x]);
    }
    avatarGrid.push(row);
  }
} catch (err) {
  console.warn('Could not load avatar.jpg; using geometric square portrait fallback:', err.message);
}

function baseMotionCss() {
  return `
    @keyframes popIn {
      0%, 4% { opacity: 0.14; transform: scale(0.75); }
      14%, 84% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0.14; transform: scale(0.75); }
    }
    @keyframes slideIn {
      0%, 5% { opacity: 0; transform: translateY(8px); }
      16%, 84% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(8px); }
    }
    @keyframes dropIn {
      0%, 4% { opacity: 0; transform: translateY(-10px) scaleY(0.85); }
      14%, 84% { opacity: 1; transform: translateY(0) scaleY(1); }
      94%, 100% { opacity: 0; transform: translateY(-10px) scaleY(0.85); }
    }
    @keyframes drawLine {
      0%, 5% { stroke-dashoffset: 400; }
      28%, 84% { stroke-dashoffset: 0; }
      95%, 100% { stroke-dashoffset: 400; }
    }
    @keyframes streakGlow {
      0%, 20% { opacity: 0.35; }
      32%, 82% { opacity: 1; }
      94%, 100% { opacity: 0.35; }
    }
    @keyframes nameSweep {
      0% { transform: translateX(-180px); opacity: 0; }
      20% { opacity: 0.4; }
      45% { transform: translateX(880px); opacity: 0; }
      100% { transform: translateX(880px); opacity: 0; }
    }
    .sq { transform-box: fill-box; transform-origin: center; animation: popIn 12s ease-in-out infinite; }
    .sl { animation: slideIn 12s ease-in-out infinite; }
    .dr { transform-box: fill-box; transform-origin: bottom; animation: dropIn 12s ease-in-out infinite; }
    .ln { stroke-dasharray: 400; stroke-dashoffset: 0; animation: drawLine 12s ease-in-out infinite; }
    .stk { animation: streakGlow 12s ease-in-out infinite; }
    @media (prefers-reduced-motion: reduce) {
      .sq, .sl, .dr, .ln, .stk, .sweep { animation: none !important; opacity: 1 !important; transform: none !important; stroke-dashoffset: 0 !important; }
    }
  `;
}

function wrapSvg(w, h, title, css, body, t) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <style>
    text { font-family: 'JBMono', monospace; }
    ${css}
    ${baseMotionCss()}
  </style>
  <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="18" fill="${t.bg}" stroke="${t.border}" stroke-width="2"/>
  ${body}
</svg>`;
}

// 1. HEADER (1280x420)
async function renderHeader(mode) {
  const t = config.theme[mode];
  const name = config.displayName.toUpperCase().slice(0, 8);
  const css = await fontFaceCss(name + config.role + config.location + config.username);
  const rand = seededRand(42);

  // 40x40 portrait grid on left
  const avSize = 7.4;
  const avGap = 1.1;
  const avX0 = 42;
  const avY0 = 40;
  let avRects = '';

  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      let lum = avatarGrid ? avatarGrid[y][x] : ((x + y) * 3) % 255;
      // Circular subtle crop edge fade so portrait sits elegantly inside card
      const dx = (x - 19.5) / 20;
      const dy = (y - 19.5) / 20;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 1.03) continue;

      let shadeIdx;
      if (mode === 'dark') {
        // Bright face pops in dark mode
        shadeIdx = Math.min(6, Math.max(0, Math.floor((lum / 256) * 7)));
      } else {
        // Darker features pop cleanly on light background
        shadeIdx = Math.min(6, Math.max(0, Math.floor(((255 - lum) / 256) * 7)));
      }
      if (dist > 0.94 && shadeIdx > 1) shadeIdx -= 1;
      const color = t.avatarShades[shadeIdx];
      const delay = ((x + y) * 0.018).toFixed(3);
      avRects += `<rect class="sq" style="animation-delay:${delay}s" x="${(avX0 + x * (avSize + avGap)).toFixed(1)}" y="${(avY0 + y * (avSize + avGap)).toFixed(1)}" width="${avSize}" height="${avSize}" rx="1.8" fill="${color}"/>`;
    }
  }

  // Name in 5x7 pixel font on right grid
  const cols = name.length * 6 - 1;
  const rows = 7;
  const cell = Math.min(15.5, Math.floor(780 / Math.max(cols, 1)) - 2);
  const gap = 2.5;
  const nameW = cols * (cell + gap);
  const nameX0 = 430;
  const nameY0 = 105;

  let nameRects = '';
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const charIdx = Math.floor(c / 6);
      const localC = c % 6;
      const ch = name[charIdx] || ' ';
      const isLit = localC < 5 && (PIXEL_FONT[ch]?.[r]?.[localC] === '1');
      const px = (nameX0 + c * (cell + gap)).toFixed(1);
      const py = (nameY0 + r * (cell + gap)).toFixed(1);
      const delay = (0.1 + c * 0.032 + rand() * 0.12).toFixed(3);
      if (isLit) {
        const fill = r < 2 ? t.squares[4] : r < 5 ? t.squares[3] : t.squares[2];
        nameRects += `<rect class="sq" style="animation-delay:${delay}s" x="${px}" y="${py}" width="${cell}" height="${cell}" rx="2.5" fill="${fill}"/>`;
      } else {
        const dim = rand() > 0.72 ? t.squares[1] : t.squares[0];
        nameRects += `<rect x="${px}" y="${py}" width="${cell}" height="${cell}" rx="2.5" fill="${dim}" opacity="${mode === 'dark' ? '0.45' : '0.6'}"/>`;
      }
    }
  }

  const body = `
    <defs>
      <linearGradient id="sweep-${mode}" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="${t.squares[4]}" stop-opacity="0"/>
        <stop offset="50%" stop-color="#FFFFFF" stop-opacity="0.32"/>
        <stop offset="100%" stop-color="${t.squares[4]}" stop-opacity="0"/>
      </linearGradient>
      <clipPath id="nameClip-${mode}">
        <rect x="${nameX0}" y="${nameY0}" width="${nameW}" height="${rows * (cell + gap)}"/>
      </clipPath>
    </defs>
    ${avRects}
    <text x="${nameX0}" y="78" fill="${t.muted}" font-size="14" letter-spacing="2">@${esc(config.username)}  //  GITHUB PROFILE</text>
    ${nameRects}
    <g clip-path="url(#nameClip-${mode})">
      <rect class="sweep" style="animation:nameSweep 12s ease-in-out infinite" x="${nameX0}" y="${nameY0}" width="120" height="${rows * (cell + gap)}" fill="url(#sweep-${mode})"/>
    </g>
    <text class="sl" style="animation-delay:0.8s" x="${nameX0}" y="${nameY0 + rows * (cell + gap) + 52}" fill="${t.text}" font-size="22" font-weight="700">${esc(config.role)}</text>
    <text class="sl" style="animation-delay:0.95s" x="${nameX0}" y="${nameY0 + rows * (cell + gap) + 88}" fill="${t.muted}" font-size="16">LOCATION: ${esc(config.location)}</text>
  `;
  return wrapSvg(1280, 420, `${config.displayName} - ${config.role}`, css, body, t);
}

// 2. ABOUT (git log --graph)
async function renderAbout(mode) {
  const t = config.theme[mode];
  const rows = config.about;
  const h = 110 + rows.length * 54;
  const allText = 'git log --graph --oneline about' + rows.map((r) => r.message + r.date + (r.branch || '') + shortHash(r.message)).join('');
  const css = await fontFaceCss(allText);

  const lineTop = 94;
  const lineBottom = 94 + (rows.length - 1) * 54;
  let items = `<line class="ln" x1="56" y1="${lineTop}" x2="56" y2="${lineBottom}" stroke="${t.squares[3]}" stroke-width="3" stroke-linecap="round"/>`;

  rows.forEach((row, i) => {
    const y = 94 + i * 54;
    const hash = shortHash(row.message);
    const delay = (0.15 + i * 0.2).toFixed(2);
    const dotFill = i === 0 ? t.squares[4] : t.squares[3];
    const branchTag = row.branch ? `  (${row.branch})` : '';
    items += `
      <g class="sl" style="animation-delay:${delay}s">
        <circle cx="56" cy="${y}" r="8" fill="${dotFill}" stroke="${t.bg}" stroke-width="3"/>
        <text x="84" y="${y + 5}" fill="${t.squares[4]}" font-size="15" font-weight="700">${esc(hash)}</text>
        <text x="172" y="${y + 5}" fill="${t.text}" font-size="15">${esc(row.message)}${branchTag ? `<tspan fill="${t.squares[3]}" font-weight="700">${esc(branchTag)}</tspan>` : ''}</text>
        <text x="1234" y="${y + 5}" text-anchor="end" fill="${t.muted}" font-size="13">${esc(row.date)}</text>
      </g>`;
  });

  const body = `
    <text x="42" y="48" fill="${t.muted}" font-size="14" letter-spacing="1.5">$ git log --graph --oneline --decorate</text>
    <text x="1234" y="48" text-anchor="end" fill="${t.squares[3]}" font-size="13" font-weight="700">ABOUT</text>
    ${items}
  `;
  return wrapSvg(1280, h, 'About - git log timeline', css, body, t);
}

// 3. STACK (8 square tiles per row)
async function renderStack(mode) {
  const t = config.theme[mode];
  const cols = 8;
  const rows = Math.ceil(config.stack.length / cols);
  const tileW = 136;
  const tileH = 112;
  const gap = 14;
  const x0 = 42;
  const y0 = 76;
  const h = y0 + rows * (tileH + gap) + 28;
  const css = await fontFaceCss('STACK TOOLS ' + config.stack.map((s) => s.name).join(''));

  let tiles = '';
  config.stack.forEach((item, idx) => {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    const x = x0 + c * (tileW + gap);
    const y = y0 + r * (tileH + gap);
    const delay = (0.08 + idx * 0.06).toFixed(2);
    const dPath = findIconPath(item.slug);
    const iconSvg = dPath
      ? `<g transform="translate(${x + tileW / 2 - 19}, ${y + 20}) scale(1.58)"><path d="${dPath}" fill="${t.squares[4]}"/></g>`
      : `<rect x="${x + tileW / 2 - 16}" y="${y + 22}" width="32" height="32" rx="6" fill="none" stroke="${t.squares[4]}" stroke-width="2.5"/>`;
    tiles += `
      <g class="sq" style="animation-delay:${delay}s">
        <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="12" fill="${t.squares[0]}" stroke="${t.border}" stroke-width="1.5"/>
        ${iconSvg}
        <text x="${x + tileW / 2}" y="${y + 88}" text-anchor="middle" fill="${t.text}" font-size="13" font-weight="700">${esc(item.name)}</text>
      </g>`;
  });

  const body = `
    <text x="42" y="48" fill="${t.muted}" font-size="14" letter-spacing="1.5">TECH STACK // ${config.stack.length} TOOLS</text>
    ${tiles}
  `;
  return wrapSvg(1280, h, 'Tech Stack', css, body, t);
}

// 4. STATS (half-width 630x340, log-scale stacked block towers)
async function renderStats(mode) {
  const t = config.theme[mode];
  const entries = [
    { label: 'Commits', val: ghData.stats.commits },
    { label: 'PRs', val: ghData.stats.prs },
    { label: 'Issues', val: ghData.stats.issues },
    { label: 'Stars', val: ghData.stats.stars },
    { label: 'Repos', val: ghData.stats.repos },
  ];
  const sampleTag = ghData.isSample ? '  [Sample data]' : '';
  const css = await fontFaceCss('STATS ' + sampleTag + entries.map((e) => e.label + e.val).join(''));

  const maxLog = Math.max(1, ...entries.map((e) => Math.log10(e.val + 1)));
  const maxBlocks = 10;
  const colW = 104;
  const startX = 48;
  const baseY = 278;
  const bSize = 16;
  const bGap = 4;

  let towers = '';
  entries.forEach((entry, i) => {
    const cx = startX + i * colW + 30;
    const count = entry.val > 0
      ? Math.max(1, Math.round((Math.log10(entry.val + 1) / maxLog) * maxBlocks))
      : 0;
    for (let b = 0; b < count; b++) {
      const y = baseY - (b + 1) * (bSize + bGap);
      const shadeIdx = Math.min(4, 1 + Math.floor((b / maxBlocks) * 4));
      const delay = (0.1 + i * 0.1 + b * 0.04).toFixed(2);
      towers += `<rect class="dr" style="animation-delay:${delay}s" x="${cx - 18}" y="${y}" width="36" height="${bSize}" rx="3.5" fill="${t.squares[shadeIdx]}"/>`;
    }
    if (count === 0) {
      towers += `<rect x="${cx - 18}" y="${baseY - bSize}" width="36" height="${bSize}" rx="3.5" fill="${t.squares[0]}"/>`;
    }
    const labelY = baseY - Math.max(count, 1) * (bSize + bGap) - 12;
    towers += `<text class="sl" style="animation-delay:${(0.35 + i * 0.08).toFixed(2)}s" x="${cx}" y="${labelY}" text-anchor="middle" fill="${t.text}" font-size="18" font-weight="700">${entry.val}</text>`;
    towers += `<text x="${cx}" y="${baseY + 26}" text-anchor="middle" fill="${t.muted}" font-size="13">${esc(entry.label)}</text>`;
  });

  const body = `
    <text x="36" y="44" fill="${t.muted}" font-size="14" letter-spacing="1.5">GITHUB STATS${esc(sampleTag)}</text>
    <text x="594" y="44" text-anchor="end" fill="${t.squares[3]}" font-size="12">LOG SCALE</text>
    ${towers}
  `;
  return wrapSvg(630, 340, 'GitHub Stats', css, body, t);
}

// 5. LANGUAGES (half-width 630x340, 10x10 waffle = 100 squares)
async function renderLanguages(mode) {
  const t = config.theme[mode];
  const langs = ghData.languages.slice(0, 5);
  const sum = langs.reduce((s, l) => s + l.percent, 0) || 1;
  const allocated = langs.map((l) => ({ ...l, sq: Math.round((l.percent / sum) * 100) }));
  let diff = 100 - allocated.reduce((s, l) => s + l.sq, 0);
  if (allocated.length > 0 && diff !== 0) allocated[0].sq += diff;

  const sampleTag = ghData.isSample ? '  [Sample data]' : '';
  const css = await fontFaceCss('LANGUAGES 1% ' + sampleTag + langs.map((l) => l.name + l.percent + '%').join(''));

  // Build 100 cells mapped to shades of red theme (distinct contrast)
  const palette = [t.squares[4], t.squares[3], t.squares[2], t.squares[1], t.muted];
  const cells = [];
  allocated.forEach((l, idx) => {
    const color = palette[idx % palette.length];
    for (let k = 0; k < l.sq && cells.length < 100; k++) cells.push(color);
  });
  while (cells.length < 100) cells.push(t.squares[0]);

  let grid = '';
  const gx0 = 36;
  const gy0 = 76;
  const size = 20;
  const gap = 3.5;
  cells.forEach((color, idx) => {
    const r = Math.floor(idx / 10);
    const c = idx % 10;
    const delay = (0.05 + idx * 0.012).toFixed(3);
    grid += `<rect class="sq" style="animation-delay:${delay}s" x="${(gx0 + c * (size + gap)).toFixed(1)}" y="${(gy0 + r * (size + gap)).toFixed(1)}" width="${size}" height="${size}" rx="3.5" fill="${color}"/>`;
  });

  let legend = '';
  allocated.forEach((l, idx) => {
    const ly = 100 + idx * 42;
    const color = palette[idx % palette.length];
    legend += `
      <g class="sl" style="animation-delay:${(0.2 + idx * 0.1).toFixed(2)}s">
        <rect x="306" y="${ly - 11}" width="14" height="14" rx="3" fill="${color}"/>
        <text x="332" y="${ly + 1}" fill="${t.text}" font-size="14" font-weight="700">${esc(l.name)}</text>
        <text x="594" y="${ly + 1}" text-anchor="end" fill="${t.muted}" font-size="13">${l.percent.toFixed(1)}%</text>
      </g>`;
  });

  const body = `
    <text x="36" y="44" fill="${t.muted}" font-size="14" letter-spacing="1.5">LANGUAGES${esc(sampleTag)}</text>
    <text x="594" y="44" text-anchor="end" fill="${t.squares[3]}" font-size="12">1 SQ = 1%</text>
    ${grid}
    ${legend}
  `;
  return wrapSvg(630, 340, 'Languages Breakdown', css, body, t);
}

// 6. STREAK (full width 1280x285)
async function renderStreak(mode) {
  const t = config.theme[mode];
  const st = ghData.streak;
  const sampleTag = ghData.isSample ? '  [Sample data]' : '';
  const txt = `STREAK CONTRIBUTIONS TOTAL CURRENT LONGEST ${st.totalContributions} ${st.currentStreak} ${st.longestStreak} ${formatDateShort(st.longestStart)} ${formatDateShort(st.longestEnd)} ${formatDateShort(st.currentStart)} ${sampleTag}`;
  const css = await fontFaceCss(txt);

  const weeks = ghData.weeks.slice(-52);
  const gx0 = 42;
  const gy0 = 86;
  const cell = 12;
  const gap = 3;

  let grid = '';
  const hasWeeks = weeks.length > 0;
  if (hasWeeks) {
    weeks.forEach((w, wi) => {
      (w.contributionDays || []).forEach((d, di) => {
        const lvlMap = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
        const lvl = lvlMap[d.contributionLevel] ?? 0;
        const inLongest = st.longestStart && st.longestEnd && d.date >= st.longestStart && d.date <= st.longestEnd && d.contributionCount > 0;
        const fill = inLongest ? t.squares[4] : t.squares[lvl];
        const cls = inLongest ? 'stk' : '';
        const delay = inLongest ? (0.4 + wi * 0.03).toFixed(2) : '0';
        grid += `<rect ${cls ? `class="${cls}" style="animation-delay:${delay}s"` : ''} x="${gx0 + wi * (cell + gap)}" y="${gy0 + di * (cell + gap)}" width="${cell}" height="${cell}" rx="2.5" fill="${fill}"${inLongest ? ` stroke="${t.text}" stroke-width="0.6"` : ''}/>`;
      });
    });
  } else {
    // Clean empty grid placeholder when no live token data
    for (let wi = 0; wi < 52; wi++) {
      for (let di = 0; di < 7; di++) {
        grid += `<rect x="${gx0 + wi * (cell + gap)}" y="${gy0 + di * (cell + gap)}" width="${cell}" height="${cell}" rx="2.5" fill="${t.squares[0]}"/>`;
      }
    }
  }

  const metricX = 856;
  const metrics = `
    <g transform="translate(${metricX}, 78)">
      <text x="0" y="0" fill="${t.muted}" font-size="12" letter-spacing="1">TOTAL CONTRIBUTIONS</text>
      <text x="0" y="34" fill="${t.text}" font-size="28" font-weight="700">${st.totalContributions}</text>
      <text x="0" y="76" fill="${t.muted}" font-size="12" letter-spacing="1">CURRENT STREAK</text>
      <text x="0" y="108" fill="${t.squares[3]}" font-size="24" font-weight="700">${st.currentStreak} days</text>
      <text x="0" y="128" fill="${t.muted}" font-size="11">${esc(st.currentStart ? `${formatDateShort(st.currentStart)} - ${formatDateShort(st.currentEnd)}` : 'Active daily')}</text>
      <text x="210" y="76" fill="${t.muted}" font-size="12" letter-spacing="1">LONGEST STREAK</text>
      <text x="210" y="108" fill="${t.squares[4]}" font-size="24" font-weight="700">${st.longestStreak} days</text>
      <text x="210" y="128" fill="${t.muted}" font-size="11">${esc(st.longestStart ? `${formatDateShort(st.longestStart)} - ${formatDateShort(st.longestEnd)}` : '—')}</text>
    </g>
  `;

  const body = `
    <text x="42" y="48" fill="${t.muted}" font-size="14" letter-spacing="1.5">CONTRIBUTION STREAK // LAST 12 MONTHS${esc(sampleTag)}</text>
    ${grid}
    <line x1="836" y1="68" x2="836" y2="232" stroke="${t.border}" stroke-width="1.5"/>
    ${metrics}
    <text x="42" y="232" fill="${t.muted}" font-size="12">Less</text>
    ${t.squares.map((c, i) => `<rect x="${82 + i * 16}" y="220" width="12" height="12" rx="2" fill="${c}"/>`).join('')}
    <text x="168" y="232" fill="${t.muted}" font-size="12">More</text>
  `;
  return wrapSvg(1280, 268, 'Contribution Streak', css, body, t);
}

// 7. PROJECTS HEADING & 4 HALF-WIDTH CARDS
async function renderProjectsHeading(mode) {
  const t = config.theme[mode];
  const css = await fontFaceCss('FEATURED PROJECTS CLICK ANY CARD TO OPEN REPO');
  const body = `
    <text x="42" y="44" fill="${t.muted}" font-size="14" letter-spacing="1.5">FEATURED PROJECTS</text>
    <text x="1238" y="44" text-anchor="end" fill="${t.squares[3]}" font-size="12">CLICK ANY CARD TO OPEN REPO →</text>
  `;
  return wrapSvg(1280, 72, 'Featured Projects', css, body, t);
}

async function renderProjectCard(project, idx, mode) {
  const t = config.theme[mode];
  const descLines = wrapText(project.description, 52).slice(0, 2);
  const css = await fontFaceCss(project.name + descLines.join('') + project.language + project.tags.join(''));
  const delay = (0.08 + idx * 0.1).toFixed(2);

  let tagX = 32;
  const tagsSvg = project.tags.map((tag) => {
    const tw = Math.max(58, tag.length * 8.5 + 22);
    const el = `<rect x="${tagX}" y="138" width="${tw}" height="24" rx="12" fill="${t.squares[0]}" stroke="${t.border}" stroke-width="1"/><text x="${tagX + tw / 2}" y="154" text-anchor="middle" fill="${t.text}" font-size="11">${esc(tag)}</text>`;
    tagX += tw + 8;
    return el;
  }).join('');

  const body = `
    <g class="sl" style="animation-delay:${delay}s">
      <rect x="32" y="28" width="12" height="12" rx="2.5" fill="${t.squares[4]}"/>
      <text x="54" y="39" fill="${t.text}" font-size="17" font-weight="700">${esc(project.name)}</text>
      <circle cx="515" cy="34" r="5" fill="${project.langColor || t.squares[3]}"/>
      <text x="528" y="39" fill="${t.muted}" font-size="12">${esc(project.language)}</text>
      ${descLines.map((ln, i) => `<text x="32" y="${74 + i * 24}" fill="${t.muted}" font-size="14">${esc(ln)}</text>`).join('')}
      ${tagsSvg}
    </g>
  `;
  return wrapSvg(630, 186, project.name, css, body, t);
}

// 8. LINKS (4 buttons, 300x84)
async function renderLinkCard(link, idx, mode) {
  const t = config.theme[mode];
  const css = await fontFaceCss(link.label + link.sub);
  const dPath = findIconPath(link.slug);
  const iconSvg = dPath
    ? `<g transform="translate(24, 24) scale(1.45)"><path d="${dPath}" fill="${t.squares[4]}"/></g>`
    : `<rect x="26" y="26" width="32" height="32" rx="6" fill="none" stroke="${t.squares[4]}" stroke-width="2.5"/>`;

  const body = `
    <g class="sq" style="animation-delay:${(idx * 0.08).toFixed(2)}s">
      ${iconSvg}
      <text x="74" y="39" fill="${t.text}" font-size="16" font-weight="700">${esc(link.label)}</text>
      <text x="74" y="59" fill="${t.muted}" font-size="12">${esc(link.sub)}</text>
    </g>
  `;
  return wrapSvg(300, 84, link.label, css, body, t);
}

// 9. FOOTER (1280x104)
async function renderFooter(mode) {
  const t = config.theme[mode];
  const css = await fontFaceCss('$ git push origin main Everything up-to-date');
  const bars = 26;
  let barRects = '';
  for (let i = 0; i < bars; i++) {
    const fill = i > bars - 6 ? t.squares[4] : i > bars - 14 ? t.squares[3] : t.squares[2];
    barRects += `<rect class="sq" style="animation-delay:${(i * 0.055).toFixed(2)}s" x="${340 + i * 20}" y="42" width="14" height="18" rx="3" fill="${fill}"/>`;
  }
  const body = `
    <text x="42" y="57" fill="${t.text}" font-size="15" font-weight="700">$ git push origin main</text>
    ${barRects}
    <text class="sl" style="animation-delay:1.5s" x="1236" y="57" text-anchor="end" fill="${t.squares[4]}" font-size="15" font-weight="700">Everything up-to-date</text>
  `;
  return wrapSvg(1280, 104, 'Footer - git push origin main', css, body, t);
}

// Write all cards (light & dark)
const rendered = [];
async function saveCard(name, svg) {
  const trimmed = svg.trim();
  if (!trimmed.startsWith('<svg') || !trimmed.endsWith('</svg>')) {
    throw new Error(`Invalid SVG output for ${name}`);
  }
  await fs.writeFile(path.join(cardsDir, name), trimmed, 'utf8');
  rendered.push(name);
}

for (const mode of ['light', 'dark']) {
  await saveCard(`header-${mode}.svg`, await renderHeader(mode));
  await saveCard(`about-${mode}.svg`, await renderAbout(mode));
  await saveCard(`stack-${mode}.svg`, await renderStack(mode));
  await saveCard(`stats-${mode}.svg`, await renderStats(mode));
  await saveCard(`languages-${mode}.svg`, await renderLanguages(mode));
  await saveCard(`streak-${mode}.svg`, await renderStreak(mode));
  await saveCard(`projects-heading-${mode}.svg`, await renderProjectsHeading(mode));
  for (let i = 0; i < config.projects.length; i++) {
    await saveCard(`project-${i}-${mode}.svg`, await renderProjectCard(config.projects[i], i, mode));
  }
  for (let i = 0; i < config.links.length; i++) {
    await saveCard(`link-${i}-${mode}.svg`, await renderLinkCard(config.links[i], i, mode));
  }
  await saveCard(`footer-${mode}.svg`, await renderFooter(mode));
}

// Build README.md with <picture> dark/light switching
function pic(name, alt, width = '100%') {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="./profile/cards/${name}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="./profile/cards/${name}-light.svg"><img src="./profile/cards/${name}-dark.svg" width="${width}" alt="${esc(alt)}"></picture>`;
}

const readme = `<div align="center">

${pic('header', `${config.displayName} - ${config.role}`)}

<br/>

${pic('about', 'About - git log timeline')}

<br/>

${pic('stack', 'Tech Stack')}

<br/>

${pic('stats', 'GitHub Stats', '49%')}
${pic('languages', 'Languages Breakdown', '49%')}

<br/>

${pic('streak', 'Contribution Streak')}

<br/>

${pic('projects-heading', 'Featured Projects')}

<a href="${config.projects[0].url}">${pic('project-0', config.projects[0].name, '49%')}</a>
<a href="${config.projects[1].url}">${pic('project-1', config.projects[1].name, '49%')}</a>

<a href="${config.projects[2].url}">${pic('project-2', config.projects[2].name, '49%')}</a>
<a href="${config.projects[3].url}">${pic('project-3', config.projects[3].name, '49%')}</a>

<br/>

<a href="${config.links[0].url}">${pic('link-0', config.links[0].label, '23%')}</a>
<a href="${config.links[1].url}">${pic('link-1', config.links[1].label, '23%')}</a>
<a href="${config.links[2].url}">${pic('link-2', config.links[2].label, '23%')}</a>
<a href="${config.links[3].url}">${pic('link-3', config.links[3].label, '23%')}</a>

<br/>

${pic('footer', 'git push origin main - Everything up-to-date')}

</div>
`;

await fs.writeFile(readmePath, readme, 'utf8');
console.log(`Rendered ${rendered.length} SVGs (${ghData.isSample ? 'SAMPLE data' : 'LIVE GitHub data'}) and updated README.md.`);
