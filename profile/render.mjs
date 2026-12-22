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
    stats: { commits: 0, prs: 0, issues: 0, stars: 0, repos: 0, followers: 0 },
    languages: [],
    streak: {
      totalContributions: 0,
      currentStreak: 0,
      currentStart: '',
      currentEnd: '',
      longestStreak: 0,
      longestStart: '',
      longestEnd: '',
    },
    weeks: [],
  };
}

// Load font buffers (Space Grotesk for display headlines + JetBrains Mono for HUD/code)
const sgDir = path.join(rootDir, 'node_modules', '@fontsource', 'space-grotesk', 'files');
const jmDir = path.join(rootDir, 'node_modules', '@fontsource', 'jetbrains-mono', 'files');

const sg500 = await fs.readFile(path.join(sgDir, 'space-grotesk-latin-500-normal.woff2'));
const sg700 = await fs.readFile(path.join(sgDir, 'space-grotesk-latin-700-normal.woff2'));
const jm400 = await fs.readFile(path.join(jmDir, 'jetbrains-mono-latin-400-normal.woff2'));
const jm700 = await fs.readFile(path.join(jmDir, 'jetbrains-mono-latin-700-normal.woff2'));

const fontCache = new Map();
async function fontCss(text, { display = true, mono = true } = {}) {
  const chars = [...new Set((text + ' 0123456789.,-:/()[]|+&@#•›↗—→_').split(''))].sort().join('');
  let css = '';
  const entries = [];
  if (display) {
    entries.push(['Display', 500, sg500], ['Display', 700, sg700]);
  }
  if (mono) {
    entries.push(['JBMono', 400, jm400], ['JBMono', 700, jm700]);
  }
  for (const [family, weight, buf] of entries) {
    const key = `${family}:${weight}:${chars}`;
    let b64 = fontCache.get(key);
    if (!b64) {
      const subset = await subsetFont(buf, chars, { targetFormat: 'woff2' });
      b64 = Buffer.from(subset).toString('base64');
      fontCache.set(key, b64);
    }
    css += `@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};src:url(data:font/woff2;base64,${b64}) format('woff2');}`;
  }
  return css;
}

// Prepare crisp circular-ready WebP base64 portrait from avatar.jpg
let avatarDataUri = null;
try {
  const buf = await sharp(avatarPath)
    .resize(320, 320, { fit: 'cover', position: 'attention' })
    .webp({ quality: 88 })
    .toBuffer();
  avatarDataUri = `data:image/webp;base64,${buf.toString('base64')}`;
} catch (err) {
  console.warn('Avatar load failed; using stylized monogram:', err.message);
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

function findIconPath(slug) {
  if (!slug) return null;
  const key = 'si' + slug.charAt(0).toUpperCase() + slug.slice(1).toLowerCase();
  if (simpleIcons[key]?.path) return simpleIcons[key].path;
  for (const k of Object.keys(simpleIcons)) {
    if (k.startsWith('si') && simpleIcons[k]?.slug === slug) return simpleIcons[k].path;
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

function motionCss() {
  return `
    @keyframes fadeUp {
      0%, 4% { opacity: 0; transform: translateY(10px); }
      14%, 88% { opacity: 1; transform: translateY(0); }
      96%, 100% { opacity: 0; transform: translateY(8px); }
    }
    @keyframes popSoft {
      0%, 4% { opacity: 0.2; transform: scale(0.92); }
      14%, 88% { opacity: 1; transform: scale(1); }
      96%, 100% { opacity: 0.2; transform: scale(0.92); }
    }
    @keyframes barGrow {
      0%, 5% { transform: scaleY(0.05); opacity: 0.25; }
      20%, 88% { transform: scaleY(1); opacity: 1; }
      96%, 100% { transform: scaleY(0.05); opacity: 0.25; }
    }
    @keyframes barGrowX {
      0%, 5% { transform: scaleX(0.02); opacity: 0.35; }
      22%, 88% { transform: scaleX(1); opacity: 1; }
      96%, 100% { transform: scaleX(0.02); opacity: 0.35; }
    }
    @keyframes drawLine {
      0%, 4% { stroke-dashoffset: 600; }
      24%, 88% { stroke-dashoffset: 0; }
      96%, 100% { stroke-dashoffset: 600; }
    }
    @keyframes orbitCW {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    @keyframes orbitCCW {
      from { transform: rotate(360deg); }
      to { transform: rotate(0deg); }
    }
    @keyframes pulseDot {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.4; transform: scale(1.45); }
    }
    @keyframes cursorBlink {
      0%, 49% { opacity: 1; }
      50%, 100% { opacity: 0; }
    }
    @keyframes laserBorder {
      0% { stroke-dashoffset: 3400; }
      100% { stroke-dashoffset: 0; }
    }
    @keyframes lightSweep {
      0% { transform: translateX(-280px); opacity: 0; }
      18% { opacity: 0.28; }
      42% { transform: translateX(1320px); opacity: 0; }
      100% { transform: translateX(1320px); opacity: 0; }
    }
    @keyframes haloPulse {
      0%, 100% { opacity: 0.45; }
      50% { opacity: 0.85; }
    }
    @keyframes streakPulse {
      0%, 20% { opacity: 0.45; }
      35%, 84% { opacity: 1; }
      95%, 100% { opacity: 0.45; }
    }
    .fu { animation: fadeUp 12s cubic-bezier(.22,.61,.36,1) infinite; }
    .ps { transform-box: fill-box; transform-origin: center; animation: popSoft 12s cubic-bezier(.22,.61,.36,1) infinite; }
    .by { transform-box: fill-box; transform-origin: bottom; animation: barGrow 12s cubic-bezier(.22,.61,.36,1) infinite; }
    .bx { transform-box: fill-box; transform-origin: left; animation: barGrowX 12s cubic-bezier(.22,.61,.36,1) infinite; }
    .ln { stroke-dasharray: 600; stroke-dashoffset: 0; animation: drawLine 12s ease-in-out infinite; }
    .stk { animation: streakPulse 12s ease-in-out infinite; }
    .orb1 { transform-box: fill-box; transform-origin: center; animation: orbitCW 24s linear infinite; }
    .orb2 { transform-box: fill-box; transform-origin: center; animation: orbitCCW 34s linear infinite; }
    .pdot { transform-box: fill-box; transform-origin: center; animation: pulseDot 2.4s ease-in-out infinite; }
    .cur { animation: cursorBlink 1s step-end infinite; }
    .halo { animation: haloPulse 4.5s ease-in-out infinite; }
    .sweep { animation: lightSweep 9s ease-in-out infinite; }
    .laser { stroke-dasharray: 320 3080; animation: laserBorder 10s linear infinite; }
    @media (prefers-reduced-motion: reduce) {
      .fu, .ps, .by, .bx, .ln, .stk, .orb1, .orb2, .pdot, .cur, .halo, .sweep, .laser {
        animation: none !important; opacity: 1 !important; transform: none !important; stroke-dashoffset: 0 !important;
      }
      .sweep, .laser { opacity: 0 !important; }
    }
  `;
}

function cardShell(id, w, h, title, css, defs, body, t, { spotlight = true, laser = false, radius = 20 } = {}) {
  const isDark = t.canvas === '#07070C';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <style>
    .disp { font-family: 'Display', sans-serif; }
    .mono { font-family: 'JBMono', monospace; }
    ${css}
    ${motionCss()}
  </style>
  <defs>
    <linearGradient id="bg-${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${t.card}"/>
      <stop offset="100%" stop-color="${t.canvas}"/>
    </linearGradient>
    <linearGradient id="topSpec-${id}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${t.accent}" stop-opacity="0"/>
      <stop offset="35%" stop-color="${t.accent}" stop-opacity="${isDark ? '0.65' : '0.45'}"/>
      <stop offset="65%" stop-color="${t.accentSoft}" stop-opacity="${isDark ? '0.35' : '0.2'}"/>
      <stop offset="100%" stop-color="${t.accent}" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="spot-${id}" cx="15%" cy="10%" r="70%">
      <stop offset="0%" stop-color="${t.accent}" stop-opacity="${isDark ? '0.16' : '0.07'}"/>
      <stop offset="60%" stop-color="${t.accent}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="dots-${id}" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1" fill="${t.dotGrid}" fill-opacity="${t.dotOpacity}"/>
    </pattern>
    <clipPath id="clip-${id}">
      <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${radius}"/>
    </clipPath>
    ${defs}
  </defs>
  <g clip-path="url(#clip-${id})">
    <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${radius}" fill="url(#bg-${id})"/>
    <rect x="1" y="1" width="${w - 2}" height="${h - 2}" fill="url(#dots-${id})"/>
    ${spotlight ? `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" fill="url(#spot-${id})"/>` : ''}
    ${body}
    <rect x="40" y="1" width="${w - 80}" height="1.5" fill="url(#topSpec-${id})"/>
  </g>
  <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${radius}" fill="none" stroke="${t.border}" stroke-width="1.5"/>
  ${laser ? `<rect class="laser" x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${radius}" fill="none" stroke="${t.borderGlow}" stroke-width="2" stroke-linecap="round"/>` : ''}
</svg>`;
}

// 1. CINEMATIC HERO HEADER (1280x440)
async function renderHeader(mode) {
  const t = config.theme[mode];
  const isDark = mode === 'dark';
  const st = ghData.stats;
  const textAll = config.displayName + config.badge + config.role + config.typingText + config.location + config.status + config.username +
    `${ghData.streak.totalContributions} CONTRIBUTIONS ${st.commits} COMMITS ${st.repos} REPOS ${st.followers} FOLLOWERS`;
  const css = await fontCss(textAll);

  const defs = `
    <linearGradient id="nameGrad-${mode}" x1="0" y1="0" x2="1" y2="0.15">
      <stop offset="0%" stop-color="${t.text}"/>
      <stop offset="68%" stop-color="${t.text}"/>
      <stop offset="100%" stop-color="${t.accentSoft}"/>
    </linearGradient>
    <radialGradient id="avHalo-${mode}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${t.accent}" stop-opacity="${isDark ? '0.55' : '0.28'}"/>
      <stop offset="65%" stop-color="${t.accent}" stop-opacity="${isDark ? '0.14' : '0.07'}"/>
      <stop offset="100%" stop-color="${t.accent}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="rightGlow-${mode}" cx="92%" cy="85%" r="55%">
      <stop offset="0%" stop-color="${t.accent}" stop-opacity="${isDark ? '0.2' : '0.08'}"/>
      <stop offset="100%" stop-color="${t.accent}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="beam-${mode}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="50%" stop-color="${t.accentSoft}" stop-opacity="${isDark ? '0.18' : '0.12'}"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="avClip-${mode}">
      <circle cx="205" cy="212" r="102"/>
    </clipPath>
    <linearGradient id="ringGrad-${mode}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${t.accent}"/>
      <stop offset="50%" stop-color="${t.accentSoft}" stop-opacity="0.1"/>
      <stop offset="100%" stop-color="${t.accent}"/>
    </linearGradient>
  `;

  const avatarEl = avatarDataUri
    ? `<image href="${avatarDataUri}" x="103" y="110" width="204" height="204" preserveAspectRatio="xMidYMid slice" clip-path="url(#avClip-${mode})"/>`
    : `<circle cx="205" cy="212" r="102" fill="${t.cardSoft}"/><text class="disp" x="205" y="232" text-anchor="middle" fill="${t.text}" font-size="68" font-weight="700">SG</text>`;

  const hudTicks = `
    <path d="M24 38 L24 24 L38 24 M1242 24 L1256 24 L1256 38 M24 402 L24 416 L38 416 M1242 416 L1256 416 L1256 402"
      fill="none" stroke="${t.dim}" stroke-width="1.5" opacity="0.55"/>
  `;

  const body = `
    <rect x="0" y="0" width="1280" height="440" fill="url(#rightGlow-${mode})"/>
    <!-- Ambient diagonal cinema beam -->
    <g transform="skewX(-24)">
      <rect class="sweep" x="0" y="-20" width="220" height="500" fill="url(#beam-${mode})"/>
    </g>
    ${hudTicks}

    <!-- Left Portrait with orbital glowing rings -->
    <circle class="halo" cx="205" cy="212" r="158" fill="url(#avHalo-${mode})"/>
    <circle class="orb1" cx="205" cy="212" r="128" fill="none" stroke="url(#ringGrad-${mode})" stroke-width="1.8" stroke-dasharray="140 80 30 60"/>
    <circle class="orb2" cx="205" cy="212" r="142" fill="none" stroke="${t.border}" stroke-width="1.2" stroke-dasharray="10 14"/>
    <circle cx="205" cy="212" r="108" fill="none" stroke="${t.accent}" stroke-width="2.2" opacity="0.85"/>
    ${avatarEl}

    <!-- Status pill under portrait -->
    <g transform="translate(86, 358)">
      <rect width="238" height="32" rx="16" fill="${t.cardSoft}" stroke="${t.border}" stroke-width="1.2"/>
      <circle class="pdot" cx="18" cy="16" r="4.5" fill="${t.emerald}"/>
      <text class="mono" x="32" y="20" fill="${t.text}" font-size="10.5" font-weight="700" letter-spacing="1">${esc(config.status)}</text>
    </g>

    <!-- Right Editorial Hero Typography -->
    <g transform="translate(405, 86)">
      <rect x="0" y="-20" width="380" height="28" rx="14" fill="${t.accent}" fill-opacity="${isDark ? '0.14' : '0.09'}" stroke="${t.accent}" stroke-opacity="0.45" stroke-width="1"/>
      <text class="mono" x="16" y="-2" fill="${t.accentSoft}" font-size="11.5" font-weight="700" letter-spacing="1.6">${esc(config.badge)}</text>

      <text class="disp fu" style="animation-delay:0.08s" x="0" y="92" fill="url(#nameGrad-${mode})" font-size="88" font-weight="700" letter-spacing="-2">${esc(config.displayName)}</text>

      <text class="disp fu" style="animation-delay:0.18s" x="2" y="138" fill="${t.text}" font-size="22" font-weight="500">${esc(config.role)}</text>

      <!-- Terminal typing line -->
      <rect x="0" y="164" width="760" height="44" rx="10" fill="${t.cardSoft}" stroke="${t.border}" stroke-width="1.2"/>
      <text class="mono" x="18" y="191" fill="${t.accent}" font-size="14" font-weight="700">&gt;</text>
      <text class="mono" x="38" y="191" fill="${t.muted}" font-size="14">${esc(config.typingText)}<tspan class="cur" fill="${t.accent}" font-weight="700"> _</tspan></text>

      <!-- Location & Live KPI strip -->
      <line x1="0" y1="242" x2="760" y2="242" stroke="${t.border}" stroke-width="1"/>
      <text class="mono" x="0" y="274" fill="${t.muted}" font-size="12" letter-spacing="1">${esc(config.location.toUpperCase())}</text>
      <text class="mono" x="210" y="274" fill="${t.dim}" font-size="12">•</text>
      <text class="mono" x="230" y="274" fill="${t.text}" font-size="12" font-weight="700">${ghData.streak.totalContributions}<tspan fill="${t.muted}" font-weight="400"> CONTRIB</tspan></text>
      <text class="mono" x="372" y="274" fill="${t.text}" font-size="12" font-weight="700">${st.commits}<tspan fill="${t.muted}" font-weight="400"> COMMITS</tspan></text>
      <text class="mono" x="502" y="274" fill="${t.text}" font-size="12" font-weight="700">${st.repos}<tspan fill="${t.muted}" font-weight="400"> REPOS</tspan></text>
      <text class="mono" x="612" y="274" fill="${t.text}" font-size="12" font-weight="700">${st.followers}<tspan fill="${t.muted}" font-weight="400"> FOLLOWERS</tspan></text>
    </g>
  `;
  return cardShell(`hdr-${mode}`, 1280, 440, `${config.displayName} - ${config.badge}`, css, defs, body, t, { laser: true });
}

// 2. ABOUT - CINEMATIC GIT LOG TIMELINE (1280x365)
async function renderAbout(mode) {
  const t = config.theme[mode];
  const rows = config.about;
  const h = 112 + rows.length * 52;
  const allText = 'ABOUT git log --graph --oneline ' + rows.map((r) => r.message + r.date + (r.branch || '') + shortHash(r.message)).join('');
  const css = await fontCss(allText);

  const lineTop = 104;
  const lineBottom = 104 + (rows.length - 1) * 52;
  let items = `
    <line x1="56" y1="${lineTop}" x2="56" y2="${lineBottom}" stroke="${t.border}" stroke-width="2.5"/>
    <line class="ln" x1="56" y1="${lineTop}" x2="56" y2="${lineBottom}" stroke="${t.accent}" stroke-width="2.5" stroke-linecap="round"/>
  `;

  rows.forEach((row, i) => {
    const y = 104 + i * 52;
    const hash = shortHash(row.message);
    const delay = (0.1 + i * 0.16).toFixed(2);
    const isHead = i === 0;
    items += `
      <g class="fu" style="animation-delay:${delay}s">
        ${isHead ? `<circle class="halo" cx="56" cy="${y}" r="13" fill="${t.accent}" opacity="0.28"/>` : ''}
        <circle cx="56" cy="${y}" r="6.5" fill="${isHead ? t.accent : t.card}" stroke="${isHead ? t.accentSoft : t.accent}" stroke-width="2.2"/>
        <rect x="82" y="${y - 12}" width="72" height="24" rx="6" fill="${t.cardSoft}" stroke="${t.border}" stroke-width="1"/>
        <text class="mono" x="118" y="${y + 4}" text-anchor="middle" fill="${t.accentSoft}" font-size="12" font-weight="700">${esc(hash)}</text>
        <text class="disp" x="172" y="${y + 5}" fill="${t.text}" font-size="16" font-weight="${isHead ? '700' : '500'}">${esc(row.message)}</text>
        ${row.branch ? `<rect x="780" y="${y - 12}" width="128" height="24" rx="12" fill="${t.accent}" fill-opacity="0.14" stroke="${t.accent}" stroke-opacity="0.5" stroke-width="1"/><text class="mono" x="844" y="${y + 4}" text-anchor="middle" fill="${t.accentSoft}" font-size="11" font-weight="700">${esc(row.branch)}</text>` : ''}
        <text class="mono" x="1234" y="${y + 4}" text-anchor="end" fill="${t.dim}" font-size="12">${esc(row.date)}</text>
      </g>`;
  });

  const body = `
    <circle cx="44" cy="40" r="5" fill="${t.accent}"/>
    <circle cx="62" cy="40" r="5" fill="${t.border}"/>
    <circle cx="80" cy="40" r="5" fill="${t.border}"/>
    <text class="mono" x="102" y="44" fill="${t.muted}" font-size="12.5" letter-spacing="1">$ git log --graph --oneline --decorate</text>
    <text class="mono" x="1234" y="44" text-anchor="end" fill="${t.accentSoft}" font-size="11.5" font-weight="700" letter-spacing="1.5">JOURNEY</text>
    <line x1="28" y1="62" x2="1252" y2="62" stroke="${t.border}" stroke-width="1"/>
    ${items}
  `;
  return cardShell(`abt-${mode}`, 1280, h, 'About Timeline', css, '', body, t);
}

// 3. TECH STACK - 8x2 FROSTED BENTO GRID (1280x316)
async function renderStack(mode) {
  const t = config.theme[mode];
  const cols = 8;
  const rows = Math.ceil(config.stack.length / cols);
  const tileW = 140;
  const tileH = 104;
  const gap = 12;
  const x0 = 38;
  const y0 = 78;
  const h = y0 + rows * (tileH + gap) + 26;
  const css = await fontCss('TECH STACK ARSENAL ' + config.stack.map((s) => s.name).join(''));

  let tiles = '';
  config.stack.forEach((item, idx) => {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    const x = x0 + c * (tileW + gap);
    const y = y0 + r * (tileH + gap);
    const delay = (0.05 + (c + r) * 0.09).toFixed(2);
    const dPath = findIconPath(item.slug);
    const iconSvg = dPath
      ? `<g transform="translate(${x + tileW / 2 - 17}, ${y + 20}) scale(1.42)"><path d="${dPath}" fill="${t.text}"/></g>`
      : `<rect x="${x + tileW / 2 - 15}" y="${y + 22}" width="30" height="30" rx="6" fill="none" stroke="${t.accent}" stroke-width="2"/>`;
    tiles += `
      <g class="ps" style="animation-delay:${delay}s">
        <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="14" fill="${t.cardSoft}" stroke="${t.border}" stroke-width="1.2"/>
        <line x1="${x + 22}" y1="${y + 1}" x2="${x + tileW - 22}" y2="${y + 1}" stroke="${t.accent}" stroke-opacity="0.45" stroke-width="1.5"/>
        ${iconSvg}
        <text class="disp" x="${x + tileW / 2}" y="${y + 82}" text-anchor="middle" fill="${t.muted}" font-size="12.5" font-weight="500">${esc(item.name)}</text>
      </g>`;
  });

  const body = `
    <text class="mono" x="38" y="46" fill="${t.muted}" font-size="12.5" letter-spacing="1.8">TECH ARSENAL  //  ${config.stack.length} TECHNOLOGIES</text>
    <text class="mono" x="1242" y="46" text-anchor="end" fill="${t.accentSoft}" font-size="11.5" font-weight="700" letter-spacing="1.5">STACK</text>
    ${tiles}
  `;
  return cardShell(`stk-${mode}`, 1280, h, 'Tech Stack', css, '', body, t);
}

// 4. STATS - TELEMETRY HUD (630x350)
async function renderStats(mode) {
  const t = config.theme[mode];
  const entries = [
    { label: 'COMMITS', val: ghData.stats.commits },
    { label: 'PRs', val: ghData.stats.prs },
    { label: 'ISSUES', val: ghData.stats.issues },
    { label: 'STARS', val: ghData.stats.stars },
    { label: 'REPOS', val: ghData.stats.repos },
  ];
  const sampleTag = ghData.isSample ? ' [SAMPLE]' : '';
  const css = await fontCss('TELEMETRY LOG SCALE ' + sampleTag + entries.map((e) => e.label + e.val).join(''));

  const defs = `
    <linearGradient id="meterGrad-${mode}" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0%" stop-color="${t.accentDeep}"/>
      <stop offset="65%" stop-color="${t.accent}"/>
      <stop offset="100%" stop-color="${t.accentSoft}"/>
    </linearGradient>
  `;

  const maxLog = Math.max(1, ...entries.map((e) => Math.log10(e.val + 1)));
  const maxH = 180;
  const baseY = 282;
  const colW = 108;
  const x0 = 58;

  let gridLines = '';
  for (let i = 0; i <= 3; i++) {
    const gy = baseY - (i * maxH) / 3;
    gridLines += `<line x1="34" y1="${gy}" x2="596" y2="${gy}" stroke="${t.border}" stroke-width="1" stroke-dasharray="3 6" opacity="0.7"/>`;
  }

  let cols = '';
  entries.forEach((e, i) => {
    const cx = x0 + i * colW + 40;
    const hBar = e.val > 0 ? Math.max(18, Math.round((Math.log10(e.val + 1) / maxLog) * maxH)) : 6;
    const delay = (0.08 + i * 0.1).toFixed(2);
    cols += `
      <rect x="${cx - 22}" y="${baseY - maxH}" width="44" height="${maxH}" rx="10" fill="${t.cardSoft}" opacity="0.55"/>
      <rect class="by" style="animation-delay:${delay}s" x="${cx - 22}" y="${baseY - hBar}" width="44" height="${hBar}" rx="10" fill="url(#meterGrad-${mode})"/>
      <text class="disp fu" style="animation-delay:${(0.25 + i * 0.08).toFixed(2)}s" x="${cx}" y="${baseY - hBar - 12}" text-anchor="middle" fill="${t.text}" font-size="22" font-weight="700">${e.val}</text>
      <text class="mono" x="${cx}" y="${baseY + 28}" text-anchor="middle" fill="${t.muted}" font-size="11" letter-spacing="1">${esc(e.label)}</text>
    `;
  });

  const body = `
    <text class="mono" x="34" y="42" fill="${t.muted}" font-size="12" letter-spacing="1.8">GITHUB TELEMETRY${esc(sampleTag)}</text>
    <text class="mono" x="596" y="42" text-anchor="end" fill="${t.accentSoft}" font-size="11" font-weight="700">LOG SCALE</text>
    ${gridLines}
    ${cols}
  `;
  return cardShell(`stat-${mode}`, 630, 350, 'GitHub Stats', css, defs, body, t);
}

// 5. LANGUAGES - SEGMENTED BAR + RANKED BARS (630x350)
async function renderLanguages(mode) {
  const t = config.theme[mode];
  const langs = ghData.languages.slice(0, 5);
  const totalPct = langs.reduce((s, l) => s + l.percent, 0) || 1;
  const sampleTag = ghData.isSample ? ' [SAMPLE]' : '';
  const css = await fontCss('LANGUAGE BREAKDOWN ' + sampleTag + langs.map((l) => l.name + l.percent.toFixed(1) + '%').join(''));

  const segColors = [t.accent, t.accentSoft, '#E1527A', '#A83254', t.dim];

  // Top unified proportional pill bar
  const barW = 562;
  let bx = 34;
  let topBar = `<rect x="34" y="68" width="${barW}" height="14" rx="7" fill="${t.cardSoft}"/>`;
  langs.forEach((l, i) => {
    const w = Math.max(4, Math.round((l.percent / totalPct) * barW));
    const clampedW = Math.min(w, 34 + barW - bx);
    if (clampedW > 0) {
      topBar += `<rect class="bx" style="animation-delay:${(0.1 + i * 0.08).toFixed(2)}s" x="${bx}" y="68" width="${clampedW}" height="14" rx="${i === 0 ? 7 : 2}" fill="${segColors[i % segColors.length]}"/>`;
      bx += clampedW + 2;
    }
  });

  // Ranked clean rows with glowing track
  let rows = '';
  langs.forEach((l, i) => {
    const y = 122 + i * 44;
    const fillW = Math.max(8, Math.round((l.percent / 100) * 562));
    const col = segColors[i % segColors.length];
    rows += `
      <g class="fu" style="animation-delay:${(0.15 + i * 0.09).toFixed(2)}s">
        <circle cx="42" cy="${y - 4}" r="4.5" fill="${col}"/>
        <text class="disp" x="56" y="${y}" fill="${t.text}" font-size="14.5" font-weight="700">${esc(l.name)}</text>
        <text class="mono" x="596" y="${y}" text-anchor="end" fill="${t.muted}" font-size="13">${l.percent.toFixed(1)}%</text>
        <rect x="34" y="${y + 10}" width="562" height="5" rx="2.5" fill="${t.cardSoft}"/>
        <rect class="bx" style="animation-delay:${(0.2 + i * 0.1).toFixed(2)}s" x="34" y="${y + 10}" width="${fillW}" height="5" rx="2.5" fill="${col}"/>
      </g>`;
  });

  const body = `
    <text class="mono" x="34" y="42" fill="${t.muted}" font-size="12" letter-spacing="1.8">LANGUAGE MIX${esc(sampleTag)}</text>
    <text class="mono" x="596" y="42" text-anchor="end" fill="${t.accentSoft}" font-size="11" font-weight="700">PUBLIC REPOS</text>
    ${topBar}
    ${rows}
  `;
  return cardShell(`lang-${mode}`, 630, 350, 'Language Breakdown', css, '', body, t);
}

// 6. STREAK & HEATMAP (1280x295)
async function renderStreak(mode) {
  const t = config.theme[mode];
  const st = ghData.streak;
  const sampleTag = ghData.isSample ? ' [SAMPLE]' : '';
  const txt = `CONTRIBUTION HEATMAP LAST 12 MONTHS TOTAL CURRENT LONGEST DAYS ${st.totalContributions} ${st.currentStreak} ${st.longestStreak} ${formatDateShort(st.longestStart)} ${formatDateShort(st.longestEnd)} ${formatDateShort(st.currentStart)} ${formatDateShort(st.currentEnd)} ${sampleTag}`;
  const css = await fontCss(txt);

  const weeks = ghData.weeks.slice(-52);
  const gx0 = 38;
  const gy0 = 88;
  const cell = 12;
  const gap = 3;
  const lvlMap = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

  let grid = '';
  if (weeks.length > 0) {
    weeks.forEach((w, wi) => {
      (w.contributionDays || []).forEach((d, di) => {
        const lvl = lvlMap[d.contributionLevel] ?? 0;
        const inLongest = st.longestStart && st.longestEnd && d.date >= st.longestStart && d.date <= st.longestEnd && d.contributionCount > 0;
        const fill = inLongest ? t.accent : t.heat[lvl];
        grid += `<rect ${inLongest ? `class="stk" style="animation-delay:${(0.3 + wi * 0.025).toFixed(2)}s"` : ''} x="${gx0 + wi * (cell + gap)}" y="${gy0 + di * (cell + gap)}" width="${cell}" height="${cell}" rx="2.5" fill="${fill}"${inLongest ? ` stroke="${t.text}" stroke-width="0.9"` : ''}/>`;
      });
    });
  }

  const body = `
    <text class="mono" x="38" y="46" fill="${t.muted}" font-size="12.5" letter-spacing="1.8">CONTRIBUTION HEATMAP  //  LAST 12 MONTHS${esc(sampleTag)}</text>
    ${grid}
    <text class="mono" x="38" y="238" fill="${t.dim}" font-size="11">Less</text>
    ${t.heat.map((c, i) => `<rect x="${76 + i * 16}" y="227" width="11" height="11" rx="2.5" fill="${c}"/>`).join('')}
    <text class="mono" x="160" y="238" fill="${t.dim}" font-size="11">More</text>

    <!-- Right KPI glass panel -->
    <rect x="844" y="64" width="398" height="190" rx="16" fill="${t.cardSoft}" stroke="${t.border}" stroke-width="1.2"/>
    <text class="mono" x="872" y="96" fill="${t.muted}" font-size="10.5" letter-spacing="1.5">TOTAL CONTRIBUTIONS</text>
    <text class="disp" x="872" y="138" fill="${t.text}" font-size="44" font-weight="700">${st.totalContributions}</text>
    <line x1="872" y1="158" x2="1214" y2="158" stroke="${t.border}" stroke-width="1"/>

    <text class="mono" x="872" y="185" fill="${t.muted}" font-size="10" letter-spacing="1.2">CURRENT STREAK</text>
    <text class="disp" x="872" y="216" fill="${t.accentSoft}" font-size="24" font-weight="700">${st.currentStreak} days</text>
    <text class="mono" x="872" y="236" fill="${t.dim}" font-size="10">${esc(st.currentStart ? `${formatDateShort(st.currentStart)} – ${formatDateShort(st.currentEnd)}` : '—')}</text>

    <line x1="1044" y1="172" x2="1044" y2="238" stroke="${t.border}" stroke-width="1"/>
    <text class="mono" x="1064" y="185" fill="${t.muted}" font-size="10" letter-spacing="1.2">LONGEST STREAK</text>
    <text class="disp" x="1064" y="216" fill="${t.accent}" font-size="24" font-weight="700">${st.longestStreak} days</text>
    <text class="mono" x="1064" y="236" fill="${t.dim}" font-size="10">${esc(st.longestStart ? `${formatDateShort(st.longestStart)} – ${formatDateShort(st.longestEnd)}` : '—')}</text>
  `;
  return cardShell(`strk-${mode}`, 1280, 290, 'Contribution Streak', css, '', body, t);
}

// 7. PROJECTS HEADING & 4 SHOWCASE CARDS
async function renderProjectsHeading(mode) {
  const t = config.theme[mode];
  const css = await fontCss('SELECTED WORK FEATURED REPOSITORIES CLICK TO INSPECT');
  const body = `
    <rect x="38" y="28" width="4" height="22" rx="2" fill="${t.accent}"/>
    <text class="disp" x="54" y="45" fill="${t.text}" font-size="18" font-weight="700" letter-spacing="1">FEATURED PROJECTS</text>
    <text class="mono" x="1242" y="44" text-anchor="end" fill="${t.muted}" font-size="11.5" letter-spacing="1.2">CLICK ANY CARD TO OPEN REPO ↗</text>
  `;
  return cardShell(`ph-${mode}`, 1280, 74, 'Featured Projects', css, '', body, t, { spotlight: false });
}

async function renderProjectCard(p, idx, mode) {
  const t = config.theme[mode];
  const num = String(idx + 1).padStart(2, '0');
  const desc = wrapText(p.description, 52).slice(0, 2);
  const css = await fontCss(num + p.name + desc.join('') + p.language + p.tags.join('') + 'OPEN REPO ↗');
  const delay = (0.06 + idx * 0.1).toFixed(2);

  let tagX = 32;
  const tagsSvg = p.tags.map((tag) => {
    const tw = Math.max(58, tag.length * 8 + 24);
    const el = `<rect x="${tagX}" y="148" width="${tw}" height="24" rx="12" fill="${t.cardSoft}" stroke="${t.border}" stroke-width="1"/><text class="mono" x="${tagX + tw / 2}" y="164" text-anchor="middle" fill="${t.muted}" font-size="10.5">${esc(tag)}</text>`;
    tagX += tw + 8;
    return el;
  }).join('');

  const body = `
    <!-- Editorial index watermark -->
    <text class="disp" x="598" y="106" text-anchor="end" fill="${t.text}" opacity="0.045" font-size="118" font-weight="700">${num}</text>
    <g class="fu" style="animation-delay:${delay}s">
      <rect x="32" y="28" width="28" height="3.5" rx="2" fill="${t.accent}"/>
      <text class="disp" x="32" y="62" fill="${t.text}" font-size="21" font-weight="700">${esc(p.name)}</text>
      <circle cx="38" cy="84" r="4" fill="${p.langColor || t.accent}"/>
      <text class="mono" x="50" y="88" fill="${t.muted}" font-size="11.5">${esc(p.language)}</text>
      ${desc.map((ln, i) => `<text class="disp" x="32" y="${114 + i * 21}" fill="${t.muted}" font-size="13.5" font-weight="500">${esc(ln)}</text>`).join('')}
      ${tagsSvg}
      <text class="mono" x="598" y="164" text-anchor="end" fill="${t.accentSoft}" font-size="11" font-weight="700">OPEN ↗</text>
    </g>
  `;
  return cardShell(`prj-${idx}-${mode}`, 630, 198, p.name, css, '', body, t);
}

// 8. LINK BUTTONS (300x88)
async function renderLinkCard(link, idx, mode) {
  const t = config.theme[mode];
  const css = await fontCss(link.label + link.sub + '›');
  const dPath = findIconPath(link.slug);
  const iconSvg = dPath
    ? `<g transform="translate(27, 29) scale(1.22)"><path d="${dPath}" fill="${t.accent}"/></g>`
    : `<circle cx="42" cy="44" r="10" fill="none" stroke="${t.accent}" stroke-width="2"/>`;

  const body = `
    <g class="ps" style="animation-delay:${(idx * 0.08).toFixed(2)}s">
      <rect x="18" y="20" width="48" height="48" rx="14" fill="${t.accent}" fill-opacity="0.12" stroke="${t.accent}" stroke-opacity="0.35" stroke-width="1"/>
      ${iconSvg}
      <text class="disp" x="82" y="41" fill="${t.text}" font-size="16" font-weight="700">${esc(link.label)}</text>
      <text class="mono" x="82" y="60" fill="${t.muted}" font-size="10.5">${esc(link.sub.slice(0, 24))}</text>
      <text class="disp" x="278" y="51" text-anchor="end" fill="${t.dim}" font-size="22">›</text>
    </g>
  `;
  return cardShell(`lnk-${idx}-${mode}`, 300, 88, link.label, css, '', body, t, { spotlight: false, radius: 16 });
}

// 9. CINEMATIC END FOOTER (1280x112)
async function renderFooter(mode) {
  const t = config.theme[mode];
  const css = await fontCss('$ git push origin main Everything up-to-date AUTO-UPDATED DAILY VIA GITHUB ACTIONS');
  const bars = 26;
  let barRects = '';
  for (let i = 0; i < bars; i++) {
    const opacity = (0.35 + (i / bars) * 0.65).toFixed(2);
    barRects += `<rect class="ps" style="animation-delay:${(i * 0.045).toFixed(2)}s" x="${316 + i * 21}" y="38" width="14" height="10" rx="3" fill="${t.accent}" fill-opacity="${opacity}"/>`;
  }
  const body = `
    <text class="mono" x="40" y="48" fill="${t.text}" font-size="14" font-weight="700"><tspan fill="${t.accent}">$</tspan> git push origin main</text>
    ${barRects}
    <text class="mono fu" style="animation-delay:1.1s" x="1240" y="48" text-anchor="end" fill="${t.accentSoft}" font-size="13.5" font-weight="700">Everything up-to-date</text>
    <line x1="40" y1="68" x2="1240" y2="68" stroke="${t.border}" stroke-width="1"/>
    <text class="mono" x="640" y="92" text-anchor="middle" fill="${t.dim}" font-size="10.5" letter-spacing="2">AUTO-UPDATED DAILY VIA GITHUB ACTIONS  •  PURE ANIMATED SVG ENGINE</text>
  `;
  return cardShell(`ftr-${mode}`, 1280, 112, 'Footer - git push origin main', css, '', body, t, { spotlight: false });
}

// Write & verify all SVGs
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

function pic(name, alt, width = '100%') {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="./profile/cards/${name}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="./profile/cards/${name}-light.svg"><img src="./profile/cards/${name}-dark.svg" width="${width}" alt="${esc(alt)}"></picture>`;
}

const readme = `<div align="center">

${pic('header', `${config.displayName} - ${config.badge}`)}

<br/>

${pic('about', 'Journey Timeline')}

<br/>

${pic('stack', 'Tech Arsenal')}

<br/>

${pic('stats', 'GitHub Telemetry', '49%')}
${pic('languages', 'Language Mix', '49%')}

<br/>

${pic('streak', 'Contribution Heatmap')}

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
console.log(`Rendered ${rendered.length} cinematic SVGs (${ghData.isSample ? 'SAMPLE' : 'LIVE'} data) and updated README.md.`);
