// 페이지마다 다른 공유 그림(og:image, 1200×630 PNG)을 만듭니다. build.mjs 가 적어 둔 site/og/_jobs.json 을 읽습니다.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = process.env.OUT_DIR || path.join(ROOT, 'site');
const FONT = path.join(ROOT, 'node_modules', 'pretendard', 'dist', 'public', 'static');
const fontFiles = ['Black', 'Bold', 'SemiBold'].map((w) => path.join(FONT, `Pretendard-${w}.otf`));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clip = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
// 글자 폭 어림: 한글 1, 그 밖 0.56
const width = (s, size) => [...s].reduce((w, ch) => w + (ch > '\u2e7f' ? 1 : 0.56), 0) * size;

function svg(j) {
  const l1 = clip(j.line1, 16), l2 = clip(j.line2, 16);
  const size = Math.min(104, Math.floor(1040 / Math.max(width(l1, 1), width(l2, 1), 6)));
  const y1 = 300, y2 = y1 + size * 1.22;
  const mark = (x, y, dx, dy) => `<path d="M${x + dx * 26} ${y}H${x + dx * 8}M${x} ${y + dy * 26}V${y + dy * 8}" stroke="#0b0b0c" stroke-width="2"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<rect width="1200" height="630" fill="#fff"/>
${mark(56, 56, -1, -1)}${mark(1144, 56, 1, -1)}${mark(56, 574, -1, 1)}${mark(1144, 574, 1, 1)}
<rect x="56" y="56" width="1088" height="518" fill="none" stroke="#c6d0dd" stroke-width="1.5"/>
<text x="92" y="122" font-family="Pretendard" font-weight="900" font-size="30" fill="#0b0b0c">남 좋은 카피</text>
<text x="1108" y="122" text-anchor="end" font-family="Pretendard" font-weight="600" font-size="22" fill="#56606d">출처: GenRank.com</text>
<text x="92" y="${y1 - size - 14}" font-family="Pretendard" font-weight="700" font-size="30" fill="#0250b0">${esc(clip(j.kicker, 30))}</text>
${l2 ? `<rect x="84" y="${y2 - size * 0.86}" width="${Math.min(1030, width(l2, size) + 20)}" height="${size * 1.06}" fill="#ebff00"/>` : ''}
<text x="92" y="${y1}" font-family="Pretendard" font-weight="900" font-size="${size}" letter-spacing="-3" fill="#0b0b0c">${esc(l1)}</text>
<text x="92" y="${y2}" font-family="Pretendard" font-weight="900" font-size="${size}" letter-spacing="-3" fill="#0b0b0c">${esc(l2)}</text>
<path d="M92 ${y2 + 26}H${Math.min(1108, 92 + width(clip(j.foot, 34), 30) + 8)}" stroke="#0250b0" stroke-width="5"/>
<text x="92" y="${y2 + 76}" font-family="Pretendard" font-weight="700" font-size="30" fill="#0b0b0c">${esc(clip(j.foot, 34))}</text>
</svg>`;
}

const jobs = JSON.parse(await readFile(path.join(OUT, 'og', '_jobs.json'), 'utf8'));
await mkdir(path.join(OUT, 'og'), { recursive: true });
let n = 0;
for (const j of jobs) {
  const png = new Resvg(svg(j), { font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Pretendard' }, fitTo: { mode: 'width', value: 1200 } }).render().asPng();
  await writeFile(path.join(OUT, j.file), png);
  n++;
}
console.log(`공유 그림 ${n}장을 만들었습니다.`);
