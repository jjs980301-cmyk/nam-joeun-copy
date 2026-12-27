// 휴대폰과 데스크톱 폭 여섯에서 화면을 찍고, 가로로 넘치는 곳·작은 단추·첫 화면에 보이는 것을 재서 docs/ 에 적습니다.
// 쓰는 법: (사이트를 띄운 뒤) npm i --no-save playwright && npx playwright install chromium && URL=http://localhost:4173/ node scripts/shots.mjs
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const URL0 = process.env.URL || 'http://localhost:4173/';
const WIDTHS = [[320, 568], [360, 740], [390, 844], [430, 932], [768, 1024], [1280, 800]];
await mkdir(path.join(ROOT, 'docs', 'screens'), { recursive: true });
const browser = await chromium.launch();
const rows = [];
for (const [w, h] of WIDTHS) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: w < 700 ? 2 : 1 });
  await page.goto(URL0, { waitUntil: 'networkidle' });
  const m = await page.evaluate(() => {
    const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const small = [...document.querySelectorAll('button, select, .toc a, a.btn')].filter(vis).filter((el) => el.getBoundingClientRect().height < 44 && !el.closest('.kept') && !el.classList.contains('chip')).length;
    const bottom = (id) => Math.round(document.getElementById(id).getBoundingClientRect().bottom);
    return { overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, small, h1: parseFloat(getComputedStyle(document.querySelector('h1')).fontSize), copy: parseFloat(getComputedStyle(document.getElementById('copy')).fontSize), stamp: bottom('sign'), paste: bottom('paste') };
  });
  rows.push({ w, h, ...m });
  await page.screenshot({ path: path.join(ROOT, 'docs', 'screens', `home-${w}.png`) });
  await page.close();
}
await browser.close();
const md = `# 화면을 잰 값\n\n${new Date().toISOString().slice(0, 10)}에 ${URL0} 을 크롬으로 열어 잰 값입니다. 다시 재려면 \`node scripts/shots.mjs\`.\n\n| 화면 폭×높이 | 가로 넘침(px) | 44px보다 낮은 단추 | 제목 글자(px) | 카피 글자(px) | 서명 아래끝(px) | ‘내 카피 붙여 넣기’ 아래끝(px) | 첫 화면에 단추까지 보임 |\n|---|---|---|---|---|---|---|---|\n${rows.map((r) => `| ${r.w}×${r.h} | ${r.overflow} | ${r.small} | ${r.h1} | ${r.copy} | ${r.stamp} | ${r.paste} | ${r.paste <= r.h ? '예' : '아니오'} |`).join('\n')}\n\n화면 캡처: ${rows.map((r) => `[${r.w}](screens/home-${r.w}.png)`).join(' · ')}\n\n## 정한 규칙 (src/style.css, 페이지마다 첫 HTML의 style 에 들어갑니다)\n\n- 색 넷: 종이 #fff, 먹 #0b0b0c, 파란 볼펜 #0250b0(남의 말 밑줄과 서명 도장), 형광펜 #ebff00(아직 주인 없는 말과 내 브랜드의 말). 보조 글자 #56606d(흰 바탕 대비 6.3:1).\n- 글꼴 하나: Pretendard. 굵기 400·600·700·800·900으로만 위계를 나눕니다.\n- 밑줄 셋: 한 줄(주인 있는 말·기운 말), 두 줄(돌려쓰는 말), 형광 바탕(주인 없는 말).\n- 지면에는 재단선 네 귀와 색상 바를 그려 인쇄 교정지로 읽히게 했습니다. 그라데이션, 그림자, 둥근 카드, 아이콘은 없습니다.\n- 320px부터 한 단, 620px부터 단추 네 칸, 960px부터 지면(왼쪽)과 밑줄 풀이(오른쪽) 두 단.\n- 누르는 곳은 높이 48px, 먼저 누를 단추(내 카피 붙여 넣기)는 60px.\n`;
await writeFile(path.join(ROOT, 'docs', 'phone.md'), md);
console.log(md);
