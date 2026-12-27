// data/ (analyze.mjs 가 센 값)로 정적 사이트를 만듭니다. 화면 내용은 모두 첫 HTML에 들어갑니다.
// 페이지: / , /c/<카테고리>/ , /b/<카테고리>/<브랜드>/ , /q/<질문>/ , /t/ (블라인드로 묻기), /about/
import { readFile, writeFile, mkdir, readdir, rm, cp } from 'node:fs/promises';
import path from 'node:path';
import { analyzeCopy, winner, pct, tidy } from '../src/engine.mjs';
import { GR, esc, weekLabel, span, seg, brandHref, backHtml, signHtml, notesHtml, tipsHtml } from '../src/render.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DATA = process.env.DATA_DIR || path.join(ROOT, 'data');
const OUT = process.env.OUT_DIR || path.join(ROOT, 'site');
const BASE = (process.env.BASE || '/').replace(/\/?$/, '/');
const SITE = (process.env.SITE_URL || 'http://localhost:4173').replace(/\/$/, '') + BASE;
const REPO = process.env.REPO_URL || 'https://github.com/';
const readJson = async (p) => JSON.parse(await readFile(p, 'utf8'));
const cfg = await readJson(path.join(ROOT, 'config.json'));
const rules = await readJson(path.join(ROOT, 'rules', 'claims.json'));
const css = (await readFile(path.join(ROOT, 'src', 'style.css'), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim();
const edition = await readJson(path.join(DATA, 'edition.json'));
const index = await readJson(path.join(DATA, 'index.json'));
const sample = !!edition.sample;
const NAME = cfg.siteName;
const ogJobs = [];
const urls = [];

const write = async (rel, html) => { const p = path.join(OUT, rel); await mkdir(path.dirname(p), { recursive: true }); await writeFile(p, html); };
const dirSeg = (s) => String(s).replace(/\//g, '-');

function page({ rel, title, desc, og, body, boot = null, noindex = false }) {
  const url = SITE + rel.split('/').map(encodeURIComponent).join('/').replace(/index\.html$/, '');
  const ogFile = `og/${og.file}.png`;
  ogJobs.push({ ...og, file: ogFile });
  if (!noindex) urls.push(url);
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
${noindex ? '<meta name="robots" content="noindex">\n' : ''}<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(NAME)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(SITE + ogFile)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<style>${css}</style>
</head>
<body>
<div class="wrap">
<header class="top">
<a class="name" href="${BASE}">${esc(NAME)}</a>
<span class="src">출처: <a href="${GR}" rel="noopener">GenRank.com</a> · ${esc(weekLabel(edition.latest))} 측정${sample ? ' · 시험용 가짜 데이터' : ''}</span>
</header>
<main>
${body}
</main>
<footer>
<p><strong>출처: GenRank.com</strong> · 이 화면의 숫자는 모두 GenRank.com API v2가 준 AI 답 원문을 센 값입니다. ${esc(span(edition.weeks))}, 질문 ${edition.totals.questions}개, AI 답 ${edition.totals.answers}편.</p>
<p>AI가 브랜드를 말할 때 쓴 낱말을 센 것이고, 제품의 품질이나 판매 순위가 아닙니다. 순위와 질문 원문은 <a href="${GR}" rel="noopener">GenRank.com</a>에서 볼 수 있습니다.</p>
<p class="tools"><a href="${BASE}about/">세는 법과 한계</a> · <a href="${esc(REPO)}" rel="noopener">코드(GitHub)</a> · <a href="https://www.genrank.com/data/api" rel="noopener">GenRank.com API 문서</a></p>
</footer>
</div>
${boot ? `<script type="application/json" id="boot">${JSON.stringify(boot).replace(/</g, '\\u003c')}</script>\n<script type="module" src="${BASE}assets/app.mjs"></script>` : ''}
</body>
</html>
`;
}

/** 교정대: 고르는 줄 + 지면 + 단추 + 밑줄 풀이. 첫 HTML에 예문의 결과까지 그려 넣습니다. */
function desk(lex, { home }) {
  const copy = lex.example ? lex.example.copy : '';
  const res = analyzeCopy(copy, lex);
  const catPick = home
    ? `<label>카테고리<select id="cat" aria-label="카테고리 고르기">${index.map((c) => `<option value="${esc(c.key)}"${c.key === lex.key ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>`
    : `<label>카테고리<select id="cat" aria-label="카테고리 고르기">${index.map((c) => `<option value="${esc(c.key)}"${c.key === lex.key ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>`;
  return `<section class="desk" id="desk">
<div class="pick">
${catPick}
<label>내 브랜드<select id="mine" aria-label="내 브랜드 고르기"><option value="-1">고르지 않음</option>${lex.brands.map((b, i) => `<option value="${i}">${esc(b.name)}</option>`).join('')}</select></label>
</div>
<div class="bench">
<div>
<div class="sheet"><span class="crop"></span>
<div class="slug"><span id="slugcat">${esc(lex.name)} 광고 시안</span><span>${esc(weekLabel(lex.week))} 측정 · AI 답 <span id="slugn">${lex.answers}</span>편</span></div>
<div class="copybox"><div class="back" id="back" aria-hidden="true">${backHtml(copy, res)}</div><textarea id="copy" rows="3" maxlength="300" spellcheck="false" aria-label="광고 카피" placeholder="카피를 여기에 붙여 넣으세요">${esc(copy)}</textarea></div>
<div class="sign" id="sign" aria-live="polite">${signHtml(res, lex)}</div>
<div class="colorbar" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
</div>
<div class="acts">
<button type="button" class="go" id="paste">내 카피 붙여 넣기</button>
<button type="button" id="speak" hidden>소리 내어 읽기</button>
<button type="button" id="blind">블라인드로 묻기</button>
<button type="button" id="keep">보관</button>
<button type="button" id="print">교정지 인쇄</button>
</div>
<p class="status" id="status" role="status" aria-live="polite">${lex.example ? `지금 적힌 카피는 ${esc(lex.name)} AI 답에 가장 흔한 세 마디로 쓴 것입니다. 지우고 내 카피를 넣어 보세요.` : ''}</p>
</div>
<div class="side">
<h2>밑줄 풀이</h2>
<ol class="notes" id="notes">${notesHtml(copy, res, lex, -1, { base: BASE, rules })}</ol>
<div class="tips" id="tips">${tipsHtml(lex)}</div>
<ul class="kept" id="kept"></ul>
</div>
</div>
</section>`;
}

function ownedByBrand(lex, limit = 12) {
  const rows = lex.brands.map(() => []);
  const ents = Object.entries(lex.terms);
  for (const [k, t] of ents) {
    const top = t.b[0][1] / t.t;
    if (top < 0.6 || t.b[0][1] < 2 || !t.nn) continue;
    rows[t.b[0][0]].push({ key: k, k, d: t.d, c: t.b[0][1], t: t.t });
  }
  // 두 마디 말과 그 낱말이 같은 편수라면 두 마디 말만 남깁니다
  return rows.map((r) => tidy(r.sort((a, b) => b.c - a.c), (x) => x.c).slice(0, limit));
}

function sharedWords(lex, limit = 14) {
  return Object.entries(lex.terms).filter(([k, t]) => !k.includes(' ') && t.nn && t.n >= 4 && t.b[0][1] / t.t < 0.4)
    .sort((a, b) => b[1].n - a[1].n || b[1].t - a[1].t).slice(0, limit).map(([k, t]) => ({ k, ...t }));
}

function categoryPage(lex) {
  const owned = ownedByBrand(lex);
  const shared = sharedWords(lex);
  const ex = lex.example;
  const exWin = ex && ex.winner !== null ? lex.brands[ex.winner] : null;
  const head = `<h1>${esc(lex.name)} 카피, 로고를 가리면 누구 광고입니까</h1>
<p class="lead">카피를 넣으면 AI가 그 말을 ${esc(lex.name)}의 어느 브랜드에게 썼는지 밑줄로 보여 줍니다. 시안을 넘기기 전에 여는 교정지입니다.</p>
<p class="meta">${esc(span(lex.weeks))} · 질문 ${lex.questions.length}개 · AI 답 ${lex.answers}편 · 출처: <a href="${GR}/c/${seg(lex.key)}" rel="noopener">GenRank.com ${esc(lex.name)} 순위</a></p>`;
  const ownedHtml = owned.map((r, i) => r.length ? `<li><span class="b"><a href="${brandHref(BASE, lex, lex.brands[i])}">${esc(lex.brands[i].name)}</a> <i><a href="${GR}/e/${seg(lex.brands[i].slug)}" rel="noopener">GenRank.com${lex.brands[i].rank ? ` 지수 ${lex.brands[i].rank}위` : '에서 보기'}</a></i></span><span class="ws">${r.map((x) => `<span>${esc(x.d)} <i>${x.c}/${x.t}편</i></span>`).join('')}</span></li>` : '').join('');
  const sharedHtml = shared.map((t) => `<li><span class="b">${esc(t.d)}</span><span class="ws"><span>${t.n}개 브랜드가 나눠 씀 <i>${t.t}편</i></span><span>가장 자주: <a href="${brandHref(BASE, lex, lex.brands[t.b[0][0]])}">${esc(lex.brands[t.b[0][0]].name)}</a> <i>${t.b[0][1]}편</i></span></span></li>`).join('');
  const changed = (lex.changed || []).map((c) => `<li><span class="b">${esc(c.d)}</span><span class="ws"><span>${esc(weekLabel(lex.weeks[1]))} ${esc(c.from)} → ${esc(weekLabel(lex.weeks[0]))} <b>${esc(c.to)}</b></span></span></li>`).join('');
  const body = `${head}
${desk(lex, { home: false })}
<section>
<h2>${esc(lex.name)}에서 주인 있는 말</h2>
<p class="meta">어떤 말이 붙은 AI 답의 60% 이상이 한 브랜드 문장이면 그 브랜드의 말로 봅니다. 숫자는 그 브랜드 편수/전체 편수. ${esc(weekLabel(lex.week))} 측정까지.</p>
<ul class="words">${ownedHtml || '<li><span class="b">없음</span><span class="ws">이 카테고리에는 한 브랜드가 60% 이상 차지한 말이 아직 없습니다.</span></li>'}</ul>
</section>
<section>
<h2>여럿이 돌려쓰는 말</h2>
<p class="meta">네 브랜드 이상에게 붙고 어느 브랜드도 40%를 넘지 못한 말입니다. 이 말만으로 쓴 카피는 가장 자주 불리는 브랜드의 광고로 들립니다.${ex && exWin ? ` 가장 흔한 세 마디 “${esc(ex.words.join(', '))}”로 쓰면 서명은 <b>${esc(exWin.name)}</b>(${pct(ex.share)}%).` : ''}</p>
<ul class="words">${sharedHtml || '<li><span class="b">없음</span><span class="ws">돌려쓰는 말로 볼 만큼 여러 브랜드에 붙은 말이 아직 없습니다.</span></li>'}</ul>
</section>
${changed ? `<section><h2>이번 주에 첫 주인이 바뀐 말</h2><p class="meta">두 주를 따로 세어, 그 말이 가장 자주 붙은 브랜드가 달라진 경우입니다. 한 주의 답은 편수가 적어 다음 주에 다시 바뀔 수 있습니다.</p><ul class="words">${changed}</ul></section>` : ''}
<section class="cols">
<div><h2>센 질문</h2><ul class="toc">${lex.questions.map((q) => `<li><a href="${BASE}q/${seg(q.slug)}/"><span class="t">${esc(q.text)}</span><span class="d"></span><span class="r">AI 답 속 말</span></a></li>`).join('')}</ul></div>
<div><h2>브랜드별 말</h2><ul class="toc">${lex.brands.slice(0, 24).map((b) => `<li><a href="${brandHref(BASE, lex, b)}"><span class="t">${esc(b.name)}</span><span class="d"></span><span class="r">답 ${b.a}편${b.rank ? ` · 지수 ${b.rank}위` : ''}</span></a></li>`).join('')}</ul></div>
</section>`;
  return page({
    rel: `c/${dirSeg(lex.key)}/index.html`,
    title: `${lex.name} 카피, AI 귀에는 누구 광고일까 | ${NAME}`,
    desc: `${lex.name} 광고 카피를 넣으면 AI가 그 말을 어느 브랜드에게 썼는지 밑줄로 보여 줍니다. ${weekLabel(lex.week)} 측정, AI 답 ${lex.answers}편. 출처: GenRank.com`,
    og: { file: `c-${dirSeg(lex.key)}`, kicker: `${lex.name} 카피`, line1: '로고를 가리면', line2: '누구 광고입니까', foot: ex && exWin ? `가장 흔한 세 마디로 쓰면 → ${exWin.name}` : `AI 답 ${lex.answers}편` },
    body, boot: bootOf(lex),
  });
}

function brandPage(lex, i, owned) {
  const b = lex.brands[i];
  const mine = owned[i];
  const borrowed = Object.entries(lex.terms).filter(([k, t]) => !k.includes(' ') && t.nn && t.b.some(([bi]) => bi === i) && t.b[0][0] !== i)
    .map(([k, t]) => ({ k, d: t.d, me: t.b.find(([bi]) => bi === i)[1], t: t.t, top: lex.brands[t.b[0][0]], topc: t.b[0][1] })).sort((x, y) => y.me - x.me).slice(0, 12);
  const quotes = [];
  for (const [, t] of Object.entries(lex.terms)) for (const q of t.q || []) if (q[0] === i && quotes.length < 5 && !quotes.some((x) => x[1] === q[1])) quotes.push(q);
  const body = `<h1>AI가 ${esc(b.name)}에게 쓰는 말</h1>
<p class="lead">${esc(lex.name)} 질문 ${lex.questions.length}개에 AI가 한 답 ${lex.answers}편 가운데 ${b.a}편에 ${esc(b.name)} 이름이 나옵니다. 그 문장에 붙은 낱말을 셌습니다.</p>
<p class="meta">${esc(span(lex.weeks))} 측정 · 출처: <a href="${GR}/e/${seg(b.slug)}" rel="noopener">GenRank.com ${esc(b.name)} 페이지</a>${b.rank ? ` · ${esc(lex.name)} 지수 ${b.rank}위` : ''}</p>
<p><a class="btn go" href="${BASE}c/${seg(lex.key)}/#mine=${i}">${esc(b.name)} 카피 교정하기</a></p>
<section>
<h2>${esc(b.name)}의 말</h2>
<p class="meta">이 말이 붙은 답의 60% 이상이 ${esc(b.name)} 문장입니다. 카피에 쓰면 AI 귀에 이 브랜드로 들리는 말입니다.</p>
<ul class="words">${mine.length ? mine.map((x) => `<li><span class="b">${esc(x.d)}</span><span class="ws"><span>${x.t}편 중 ${x.c}편 <i>${pct(x.c / x.t)}%</i></span></span></li>`).join('') : `<li><span class="b">아직 없음</span><span class="ws">AI 답 ${lex.answers}편에서 ${esc(b.name)}만 60% 이상 차지한 말을 찾지 못했습니다.</span></li>`}</ul>
</section>
<section>
<h2>남과 나눠 쓰는 말</h2>
<p class="meta">${esc(b.name)}에게도 붙지만 다른 브랜드에게 더 자주 붙는 말입니다. 이 말로 쓴 카피는 오른쪽 브랜드의 광고로 들리기 쉽습니다.</p>
<ul class="words">${borrowed.length ? borrowed.map((x) => `<li><span class="b">${esc(x.d)}</span><span class="ws"><span>${esc(b.name)} ${x.me}편</span><span>가장 자주: <a href="${brandHref(BASE, lex, x.top)}">${esc(x.top.name)}</a> <i>${x.topc}편</i></span></span></li>`).join('') : '<li><span class="b">없음</span><span class="ws">다른 브랜드에 더 자주 붙는 말이 없습니다.</span></li>'}</ul>
</section>
<section>
<h2>근거 문장</h2>
<ol class="notes">${quotes.length ? quotes.map((q) => `<li><blockquote>“${esc(q[1])}” <span class="ev">${esc(q[2])}의 답 · ${esc(weekLabel(q[4]))} · <a href="${GR}/q/${seg(q[3])}" rel="noopener">GenRank.com에서 이 질문 보기</a></span></blockquote></li>`).join('') : '<li><p class="o">옮겨 적을 만한 문장이 없습니다.</p></li>'}</ol>
<p class="meta"><a href="${BASE}c/${seg(lex.key)}/">${esc(lex.name)}의 다른 브랜드 보기</a></p>
</section>`;
  return page({
    rel: `b/${dirSeg(lex.key)}/${dirSeg(b.slug)}/index.html`,
    title: `AI가 ${b.name}에게 쓰는 말 — ${lex.name} | ${NAME}`,
    desc: `${lex.name} AI 답 ${lex.answers}편에서 ${b.name} 문장에 붙은 말${mine.length ? ': ' + mine.slice(0, 4).map((x) => x.d).join(', ') : ''}. ${weekLabel(lex.week)} 측정. 출처: GenRank.com`,
    og: { file: `b-${dirSeg(lex.key)}-${i}`, kicker: `${lex.name} · ${b.name}`, line1: `AI가 ${b.name}에게`, line2: '쓰는 말', foot: mine.length ? mine.slice(0, 3).map((x) => x.d).join(' · ') : `AI 답 ${b.a}편` },
    body,
  });
}

function questionPage(lex, q) {
  const rows = lex.brands.map(() => []);
  for (const [k, t] of Object.entries(lex.terms)) for (const qq of t.q || []) if (qq[3] === q.slug && !k.includes(' ')) rows[qq[0]].push({ d: t.d, s: qq[1], m: qq[2], w: qq[4] });
  const list = rows.map((r, i) => r.length ? `<li><span class="w">${esc(lex.brands[i].name)}</span><span class="k">${r.slice(0, 6).map((x) => esc(x.d)).join(' · ')}</span><blockquote>“${esc(r[0].s)}” <span class="ev">${esc(r[0].m)}의 답 · ${esc(weekLabel(r[0].w))} · <a href="${brandHref(BASE, lex, lex.brands[i])}">${esc(lex.brands[i].name)}의 말 모두 보기</a></span></blockquote></li>` : '').join('');
  const body = `<h1>“${esc(q.text)}”</h1>
<p class="lead">이 질문에 AI가 한 답에서, 브랜드마다 어떤 말이 붙었는지 옮겨 적었습니다.</p>
<p class="meta">${esc(span(lex.weeks))} 측정 · 출처: <a href="${GR}/q/${seg(q.slug)}" rel="noopener">GenRank.com에서 이 질문의 답 원문 보기</a> · 카테고리 <a href="${BASE}c/${seg(lex.key)}/">${esc(lex.name)}</a></p>
<p><a class="btn go" href="${BASE}c/${seg(lex.key)}/">${esc(lex.name)} 카피 교정하기</a></p>
<section><h2>브랜드마다 붙은 말</h2><ol class="notes">${list || '<li><p class="o">이 질문에서는 브랜드 하나만 말하는 문장을 찾지 못했습니다.</p></li>'}</ol></section>`;
  return page({
    rel: `q/${dirSeg(q.slug)}/index.html`,
    title: `${q.text} — AI 답에서 브랜드마다 붙은 말 | ${NAME}`,
    desc: `“${q.text}”에 AI가 한 답에서 브랜드마다 어떤 말이 붙었는지 셌습니다. ${weekLabel(lex.week)} 측정. 출처: GenRank.com`,
    og: { file: `q-${dirSeg(q.slug)}`, kicker: lex.name, line1: q.text.length > 16 ? q.text.slice(0, 16) : q.text, line2: q.text.length > 16 ? q.text.slice(16, 34) : '답 속 브랜드의 말', foot: `AI 답에서 브랜드마다 붙은 말` },
    body,
  });
}

const bootOf = (lex) => ({ base: BASE, site: SITE, cat: lex.key, week: edition.latest, cats: index.map((c) => [c.key, c.name]), rules });

function homePage(lex) {
  const f = edition.findings;
  const ev1 = index.filter((c) => c.example).map((c) => `<li><a href="${BASE}c/${seg(c.key)}/">${esc(c.name)}</a>: “${esc(c.example.words.join(', '))}” → ${esc(c.example.winner || '주인 없음')}${c.example.isLeader ? ' (지수 1위)' : c.leader ? ` (지수 1위는 ${esc(c.leader)})` : ''} · <a href="${GR}/c/${seg(c.key)}" rel="noopener">GenRank.com 순위</a></li>`).join('');
  const found = [];
  if (f.withExample) found.push(`<li><span class="num">${f.leaderSigned}<small> / ${f.withExample}개 카테고리</small></span><p>카테고리마다 AI 답에 가장 흔한 세 마디로 카피를 썼더니, ${f.withExample}개 가운데 ${f.leaderSigned}개에서 GenRank.com 지수 1위 브랜드의 서명이 찍혔습니다. 흔한 말로 쓴 광고가 누구 몫이 되는지 센 값입니다.</p><details><summary>카테고리별로 보기</summary><ul>${ev1}</ul></details></li>`);
  if (f.topBrands) found.push(`<li><span class="num">${f.topBrandsNoOwn}<small> / 지수 5위 안 브랜드 ${f.topBrands}개</small></span><p>지수 5위 안에 든 브랜드 ${f.topBrands}개 가운데 ${f.topBrandsNoOwn}개는, AI 답에서 그 브랜드만 60% 이상 차지한 말이 하나도 없습니다. 자주 불리지만 자기 말은 없는 브랜드입니다.</p></li>`);
  if (f.everywhere.length) found.push(`<li><span class="num">${esc(f.everywhere[0].d)}<small> · ${f.everywhere[0].cats.length}개 카테고리</small></span><p>가장 여러 카테고리에서 돌려쓰는 말입니다. 네 브랜드 이상에게 붙고 누구도 40%를 넘지 못했습니다. 이어서 ${f.everywhere.slice(1, 6).map((e) => `${esc(e.d)}(${e.cats.length})`).join(', ')}.</p><details><summary>‘${esc(f.everywhere[0].d)}’를 돌려쓰는 카테고리</summary><ul>${f.everywhere[0].cats.map((c) => `<li><a href="${BASE}c/${seg(c.key)}/">${esc(c.name)}</a> · <a href="${GR}/c/${seg(c.key)}" rel="noopener">GenRank.com 순위</a></li>`).join('')}</ul></details></li>`);
  if (f.changed.length) found.push(`<li><span class="num">${f.changed.length}<small>개의 말</small></span><p>${esc(weekLabel(edition.latest))} 측정에서 첫 주인이 바뀐 말입니다. ${f.changed.slice(0, 4).map((c) => `<a href="${BASE}c/${seg(c.key)}/">${esc(c.name)}</a>의 ‘${esc(c.d)}’: ${esc(c.from)} → ${esc(c.to)}`).join(', ')}.</p></li>`);
  const body = `<h1>카피를 넣으면, AI가 그 말을 어느 브랜드에게 쓰는지 밑줄로 보여 줍니다.</h1>
<p class="lead">시안을 넘기기 전날 밤, 헤드라인 후보를 붙여 넣는 교정지입니다. 로고를 가려도 우리 광고로 들리는지 봅니다.</p>
${desk(lex, { home: true })}
<section class="found">
<h2>${esc(weekLabel(edition.latest))} 교정지에서 나온 것</h2>
<p class="meta">${esc(span(edition.weeks))} · 카테고리 ${edition.totals.categories}개 · 질문 ${edition.totals.questions}개 · AI 답 ${edition.totals.answers}편에서 브랜드 하나만 말하는 문장 ${edition.totals.sentences}개를 셌습니다. 출처: <a href="${GR}" rel="noopener">GenRank.com</a></p>
<ol>${found.join('')}</ol>
</section>
<section>
<h2>카테고리 차례</h2>
<p class="meta">오른쪽은 그 카테고리에서 가장 흔한 세 마디로 쓴 카피에 찍히는 서명입니다.</p>
<ul class="toc">${index.map((c) => `<li><a href="${BASE}c/${seg(c.key)}/"><span class="t">${esc(c.name)}</span><span class="d"></span><span class="r">${c.example && c.example.winner ? `<b>${esc(c.example.winner)}</b> ${pct(c.example.share)}%` : `답 ${c.answers}편`}</span></a></li>`).join('')}</ul>
</section>
<section class="how">
<h2>세는 법</h2>
<ol>
<li>GenRank.com API로 카테고리마다 질문과 AI 서비스 여섯 곳의 답 원문을 받습니다.</li>
<li>답을 문장으로 잘라, 브랜드 하나만 말하는 문장의 낱말을 그 브랜드 몫으로 셉니다. 브랜드를 둘 이상 견주는 문장은 버립니다.</li>
<li>카피의 낱말마다 그 말이 붙은 답이 브랜드별로 몇 편인지 나눠, 가장 큰 몫을 가진 브랜드를 로고 자리에 찍습니다.</li>
</ol>
<p class="meta"><a href="${BASE}about/">세는 법과 한계 자세히</a></p>
</section>`;
  return page({
    rel: 'index.html',
    title: `${NAME} — 이 카피, 로고를 가리면 누구 광고입니까`,
    desc: `광고 카피를 넣으면 AI가 그 말을 어느 브랜드에게 썼는지 밑줄로 보여 주는 집행 전 교정지. ${weekLabel(edition.latest)} 측정, AI 답 ${edition.totals.answers}편. 출처: GenRank.com`,
    og: { file: 'home', kicker: '집행 전 교정지', line1: '이 카피, 로고를 가리면', line2: '누구 광고입니까', foot: `AI 답 ${edition.totals.answers}편에서 센 말의 주인` },
    body, boot: bootOf(lex),
  });
}

function aboutPage() {
  const body = `<h1>세는 법과 한계</h1>
<p class="lead">${esc(NAME)}는 광고 카피의 낱말이 AI 답에서 어느 브랜드에게 붙어 나왔는지 세는 도구입니다.</p>
<section><h2>데이터</h2>
<p>출처: <a href="${GR}" rel="noopener">GenRank.com</a>. GenRank.com은 같은 질문을 매주 AI 서비스 여섯 곳에 묻고 답에 나온 브랜드를 셉니다. 이 사이트는 그 API v2에서 아래 경로를 읽습니다.</p>
<ul><li>GET /runs — 새로 측정을 마친 주가 있는지</li><li>GET /categories — 카테고리 나무와 질문 수</li><li>GET /categories/{key}/questions — 카테고리의 질문</li><li>GET /categories/{key}/rankings — 지수 순위</li><li>GET /questions/results — 이번 주 AI 답 원문과 답에 나온 브랜드</li><li>GET /questions/{slug}/results?week= — 지난 주들의 답</li></ul>
<p>이번 판: ${esc(span(edition.weeks))}, 카테고리 ${edition.totals.categories}개, 질문 ${edition.totals.questions}개, AI 답 ${edition.totals.answers}편. 받은 응답은 저장해 두고 쓰며, 날마다 새 주 측정이 끝났는지 확인해 끝났을 때만 다시 받습니다.${edition.partial ? ' 이번에는 API 한도 때문에 일부만 받았고, 다음 갱신 때 이어서 받습니다.' : ''}</p></section>
<section><h2>세는 규칙</h2>
<ol><li>답을 줄과 문장으로 자릅니다. 문장에 브랜드가 하나만 나오면 그 문장의 낱말은 그 브랜드 몫입니다. 목록 항목(“1. 브랜드: …”) 아래 딸린 줄도 그 브랜드 몫입니다.</li><li>브랜드가 둘 이상 나오는 문장과, 브랜드 없이 시작하는 머리말·맺음말은 세지 않습니다.</li><li>조사와 말끝을 떼어 같은 말을 묶습니다(가벼운·가볍고 → 가볍다). 형태소 분석기가 아니라 작은 규칙이라 잘못 묶이는 말이 있습니다.</li><li>한 답에서 같은 브랜드에 같은 말이 여러 번 나와도 한 편으로 셉니다.</li><li>어떤 말이 붙은 답의 60% 이상이 한 브랜드면 ‘주인 있는 말’, 네 브랜드 이상에 붙고 누구도 40%를 넘지 못하면 ‘돌려쓰는 말’입니다.</li></ol></section>
<section><h2>한계</h2>
<ul><li>AI가 답에 쓴 말을 센 것입니다. 제품의 품질, 판매량, 소비자 인식을 잰 것이 아닙니다.</li><li>카테고리마다 질문이 몇 개뿐이라 답 편수가 적습니다. 적은 편수에서 나온 몫은 다음 주에 바뀔 수 있어, 숫자 옆에 편수를 함께 적습니다.</li><li>‘근거가 필요한 말’ 알림은 법률 판단이 아닙니다. 표시·광고의 공정화에 관한 법률과 공정거래위원회 고시를 직접 확인하세요.</li><li>카피와 보관한 문장은 이 브라우저에만 남고 서버로 보내지 않습니다. ‘소리 내어 읽기’는 브라우저의 음성 인식 기능을 쓰며, 브라우저에 따라 소리가 그 회사 서버로 갈 수 있습니다.</li></ul></section>
<section><h2>쓴 도구</h2><p>기획, 코드, 문구, 화면 디자인, 시험은 Claude(Anthropic)가 했습니다. 참가자는 출품을 지시하고 계정과 배포, 제출을 맡았습니다. 글꼴: Pretendard(SIL OFL). 공유 그림: resvg. 데이터: GenRank.com API v2.</p></section>`;
  return page({ rel: 'about/index.html', title: `세는 법과 한계 | ${NAME}`, desc: `${NAME}가 GenRank.com API의 AI 답 원문에서 말의 주인을 세는 규칙과 한계, 쓴 API 경로.`, og: { file: 'about', kicker: NAME, line1: '세는 법과', line2: '한계', foot: '출처: GenRank.com' }, body });
}

function blindPage() {
  const body = `<section class="desk quiz" id="quiz"><p class="meta">동료가 보낸 블라인드 질문입니다. 브랜드 이름은 가려져 있습니다.</p><h1>이 카피는 어느 브랜드의 광고 같습니까</h1><p class="q" id="qcopy">질문 주소가 잘렸거나 비어 있습니다. 보낸 사람에게 주소를 다시 받아 주세요.</p><div class="opts" id="qopts"></div><p class="status" id="status" role="status" aria-live="polite"></p><p class="meta"><a href="${BASE}">내 카피도 교정해 보기</a></p></section>`;
  return page({ rel: 't/index.html', title: `블라인드로 묻기 | ${NAME}`, desc: '브랜드 이름을 가린 카피가 어느 브랜드의 광고로 들리는지 동료에게 묻는 화면입니다. 출처: GenRank.com', og: { file: 'blind', kicker: '블라인드로 묻기', line1: '이 카피는', line2: '어느 브랜드 같습니까', foot: NAME }, body, boot: { base: BASE, site: SITE, quiz: true }, noindex: true });
}

async function main() {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(path.join(OUT, 'assets'), { recursive: true });
  await mkdir(path.join(OUT, 'data'), { recursive: true });
  for (const f of ['ko.mjs', 'engine.mjs', 'render.mjs', 'app.mjs']) await cp(path.join(ROOT, 'src', f), path.join(OUT, 'assets', f));
  await cp(path.join(DATA, 'c'), path.join(OUT, 'data', 'c'), { recursive: true });
  for (const f of ['index.json', 'edition.json']) await cp(path.join(DATA, f), path.join(OUT, 'data', f)); // 센 값은 누구나 받아 다시 빌드할 수 있게 함께 둡니다
  const first = index.find((c) => c.key === cfg.defaultCategory) || index.find((c) => c.example) || index[0];
  let pages = 0;
  for (const c of index) {
    const lex = await readJson(path.join(DATA, 'c', c.key.replace(/[^a-zA-Z0-9._-]/g, '_') + '.json'));
    if (c.key === first.key) { await write('index.html', homePage(lex)); pages++; }
    await write(`c/${dirSeg(lex.key)}/index.html`, categoryPage(lex)); pages++;
    const owned = ownedByBrand(lex);
    for (let i = 0; i < Math.min(lex.brands.length, 24); i++) { await write(`b/${dirSeg(lex.key)}/${dirSeg(lex.brands[i].slug)}/index.html`, brandPage(lex, i, owned)); pages++; }
    for (const q of lex.questions) { await write(`q/${dirSeg(q.slug)}/index.html`, questionPage(lex, q)); pages++; }
  }
  await write('about/index.html', aboutPage());
  await write('t/index.html', blindPage());
  await write('404.html', page({ rel: '404.html', title: `없는 주소 | ${NAME}`, desc: '찾는 페이지가 없습니다.', og: { file: 'home', kicker: '', line1: '', line2: '', foot: '' }, body: `<h1>이 주소에는 교정지가 없습니다</h1><p class="lead">카테고리나 브랜드가 이번 주 측정에서 빠졌을 수 있습니다.</p><p><a class="btn go" href="${BASE}">첫 화면으로</a></p>`, noindex: true }));
  await write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}sitemap.xml\n`);
  await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...new Set(urls)].map((u) => `<url><loc>${esc(u)}</loc><lastmod>${edition.latest}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  await write('.nojekyll', '');
  const seen = new Set();
  await write('og/_jobs.json', JSON.stringify(ogJobs.filter((j) => !seen.has(j.file) && seen.add(j.file))));
  console.log(`페이지 ${pages + 3}장을 만들었습니다 → ${OUT} (BASE=${BASE})`);
}

main().catch((e) => { console.error('빌드 실패: ' + e.stack); process.exit(1); });
