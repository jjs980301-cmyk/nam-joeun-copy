import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { tokenize, nameVariants, findMentions, display } from '../src/ko.mjs';
import { analyzeCopy, winner, suggest } from '../src/engine.mjs';
import { attribute, lexicon } from '../scripts/analyze.mjs';
import { pickLeaves } from '../scripts/fetch.mjs';
import { GenRank, QuotaError } from '../scripts/genrank.mjs';

const keys = (s) => tokenize(s).map((t) => t.key);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

test('낱말: 조사와 말끝을 떼고 같은 말을 묶는다', () => {
  assert.deepEqual(keys('가성비가 좋습니다'), ['가성비']);
  assert.deepEqual(keys('가벼운 무게'), ['가볍', '무게']);
  assert.deepEqual(keys('가볍고 조용한 야간 모드'), ['가볍', '조용', '야간', '모드']);
  assert.deepEqual(keys('흡입력이 강력합니다'), ['흡입력', '강력']);
  assert.deepEqual(keys('편한 착용감, 빠른 배송'), ['편하다', '착용감', '빠르다', '배송']);
  assert.deepEqual(keys('추천 브랜드는 다양합니다'), []);
  assert.equal(display('가볍', '가벼운'), '가볍다');
  assert.equal(display('가성비', '가성비가'), '가성비');
});

test('브랜드 이름: 괄호 속 이름과 띄어쓰기 없는 꼴도 찾는다', () => {
  const v = nameVariants('캔바 (Canva)', 'canva');
  assert.ok(v.includes('캔바') && v.includes('canva'));
  const ents = [{ id: 'a', variants: v }, { id: 'b', variants: nameVariants('LG', 'lg') }];
  assert.deepEqual(findMentions('Canva가 좋고 캔바는 쉽다', ents).map((h) => h.id), ['a', 'a']);
  assert.deepEqual(findMentions('ALGORITHM 과 LG 는 다르다', ents).map((h) => h.id), ['b']);
});

const E = [{ id: 1, variants: ['루미홈'] }, { id: 2, variants: ['클린봇', 'cleanbot'] }];
test('문장 나누기: 목록·제목·표·비교 문장', () => {
  const a = attribute('로봇청소기는 환경에 따라 다릅니다.\n\n1. **루미홈**: 물걸레 세척이 됩니다. 값이 높습니다.\n2. **CleanBot**: 원룸에 맞습니다.\n\n결론적으로 예산을 정하세요.', E);
  assert.deepEqual(a.map((x) => x.id), [1, 1, 2]);
  const b = attribute('### 1. 루미홈\n- 장애물 회피가 정확합니다.\n- 프리미엄 라인입니다.\n\n### 2. 클린봇\n- 가볍습니다.', E);
  assert.deepEqual(b.map((x) => x.id), [1, 1, 1, 2, 2]);
  const c = attribute('| 브랜드 | 특징 |\n|---|---|\n| 루미홈 | 조용합니다. |\n| 클린봇 | 가볍습니다. |\n\n루미홈과 클린봇 모두 무난합니다.', E);
  assert.deepEqual(c.map((x) => x.id), [1, 2]);
  assert.ok(!c.some((x) => x.s.includes('루미홈')), '브랜드 이름은 가려서 낱말로 세지 않는다');
});

const answers = [
  { week: '2026-12-20', model: 'm1', slug: 'q1', text: '1. 루미홈: 물걸레 세척이 됩니다. 가성비가 좋습니다.\n2. 클린봇: 가성비가 뛰어납니다. 가벼운 무게입니다.', entities: [{ id: 1, slug: 'lumi', name: '루미홈' }, { id: 2, slug: 'cb', name: '클린봇 (CleanBot)' }] },
  { week: '2026-12-20', model: 'm2', slug: 'q1', text: '- 클린봇: 가성비가 좋고 가볍습니다. 가성비가 정말 좋습니다.\n- 루미홈: 물걸레 세척이 강점입니다.', entities: [{ id: 1, slug: 'lumi', name: '루미홈' }, { id: 2, slug: 'cb', name: '클린봇 (CleanBot)' }] },
  { week: '2026-12-20', model: 'm3', slug: 'q2', text: 'CleanBot은 가성비가 좋습니다.\n\n루미홈은 물걸레 세척을 지원합니다.', entities: [{ id: 1, slug: 'lumi', name: '루미홈' }, { id: 2, slug: 'cb', name: '클린봇 (CleanBot)' }] },
];
const lex = lexicon({ key: 'k', name: '로봇청소기', questions: [{ slug: 'q1', text: '가성비 좋은 로봇청소기는?' }, { slug: 'q2', text: '가장 좋은 로봇청소기는?' }], answers, rankings: [{ id: 1, rank: 1 }, { id: 2, rank: 2 }], weeks: ['2026-12-20'], models: { m1: '하나' } });

test('말 지도: 한 답에서 같은 말은 한 편으로 세고, 근거 문장과 질문을 남긴다', () => {
  const t = lex.terms['가성비'];
  assert.equal(t.t, 4); // 클린봇 3편 + 루미홈 1편 (둘째 답의 두 번은 한 편)
  assert.deepEqual(t.b[0], [1, 3]);
  assert.equal(lex.brands[0].name, '루미홈');
  assert.equal(lex.terms['물걸레 세척'].b[0][1], 3);
  assert.ok(t.q[0][3] === 'q1' || t.q[0][3] === 'q2');
  assert.ok(!lex.terms['로봇청소기'], '카테고리 이름은 세지 않는다');
});

test('카피 풀이: 남의 말, 주인 없는 말, 브랜드 이름을 가른다', () => {
  const r = analyzeCopy('가성비 좋은 물걸레 세척, 루미홈의 달빛', lex, 0);
  const kinds = Object.fromEntries(r.marks.map((m) => [m.text, m.kind]));
  assert.equal(kinds['루미홈'], 'brand');
  assert.equal(kinds['달빛'], 'free');
  assert.ok(['own', 'lean'].includes(kinds['가성비']));
  assert.equal(kinds['물걸레 세척'], 'own');
  const total = r.sign.reduce((s, [, x]) => s + x, 0) + r.free;
  assert.ok(Math.abs(total - 1) < 1e-9, '몫을 모두 더하면 1');
  assert.equal(lex.brands[winner(analyzeCopy('가성비', lex)).brand].name, '클린봇 (CleanBot)');
  assert.equal(analyzeCopy('', lex).counted, 0);
  assert.ok(suggest(lex, 0).own.some((x) => x.key === '물걸레 세척'));
});

test('집행 전 알림: 최상급, 1위, 효능 표현에 근거 링크를 붙인다', async () => {
  const { notesHtml } = await import('../src/render.mjs');
  const rules = JSON.parse(readFileSync(path.join(ROOT, 'rules', 'claims.json'), 'utf8'));
  const copy = '업계 최고, 1위 가성비';
  const html = notesHtml(copy, analyzeCopy(copy, lex), lex, -1, { base: '/', rules });
  assert.match(html, /근거가 필요한 말/);
  assert.match(html, /지수 1위는 <b><a href="https:\/\/www\.genrank\.com\/ko-kr\/e\/lumi"/);
  assert.match(html, /www\.genrank\.com\/mark/);
  const beauty = { ...lex, key: 'products-beauty-x' };
  assert.match(notesHtml('여드름 치료', analyzeCopy('여드름 치료', beauty), beauty, -1, { base: '/', rules }), /효능으로 읽힐 수 있는 말/);
  assert.doesNotMatch(notesHtml('여드름 치료', analyzeCopy('여드름 치료', lex), lex, -1, { base: '/', rules }), /효능으로 읽힐/);
});

test('읽을 카테고리 고르기: 고른 뿌리 아래 잎만, 질문 많은 순으로', () => {
  const cats = [{ key: 'products-home', parent_key: 'products', questions: 9, brands: 50 }, { key: 'products-home-a', parent_key: 'products-home', questions: 5, brands: 20 }, { key: 'products-home-b', parent_key: 'products-home', questions: 2, brands: 20 }, { key: 'people-x', parent_key: 'people', questions: 9, brands: 20 }];
  assert.deepEqual(pickLeaves(cats, { roots: ['products-home'], minQuestionsPerLeaf: 3, maxLeaves: 5 }).map((c) => c.key), ['products-home-a']);
});

test('API 클라이언트: 헤더로 남은 한도를 읽고, 한도가 끝나면 멈춘다', async () => {
  const seen = [];
  const res = (status, body, h = {}) => ({ ok: status < 400, status, statusText: '', headers: { get: (n) => h[n] ?? null }, json: async () => body });
  const queue = [res(200, { ok: 1 }, { 'X-Quota-Remaining': '30', 'X-RateLimit-Remaining': '9' }), res(429, { code: 'QUOTA_EXCEEDED', error: '끝' })];
  const api = new GenRank({ key: 'grk_test', reserve: 20, log: () => {}, fetchImpl: async (url, o) => { seen.push([String(url), o.headers.Authorization]); return queue.shift(); } });
  assert.deepEqual((await api.get('/runs', { weeks: 4 })).body, { ok: 1 });
  assert.match(seen[0][0], /\/runs\?language=ko&weeks=4$/);
  assert.equal(seen[0][1], 'Bearer grk_test');
  assert.equal(api.dayRemaining, 30);
  await assert.rejects(() => api.get('/questions/results', {}, { cost: 50 }), QuotaError, '남은 한도보다 큰 요청은 보내지 않는다');
  assert.equal(seen.length, 1);
  await assert.rejects(() => api.get('/runs'), QuotaError);
});

test('빌드: 가짜 응답으로 끝까지 돌리면 첫 HTML에 내용과 출처가 들어 있다', () => {
  const tmp = mkdtempSync(path.join(tmpdir(), 'namcopy-'));
  const env = { ...process.env, CACHE_DIR: path.join(tmp, 'cache'), DATA_DIR: path.join(tmp, 'data'), OUT_DIR: path.join(tmp, 'site'), BASE: '/nam-joeun-copy/', SITE_URL: 'https://example.github.io' };
  const run = (f, ...a) => execFileSync('node', [path.join(ROOT, f), ...a], { env, stdio: 'pipe' });
  run('test/make-fixtures.mjs', env.CACHE_DIR); run('scripts/analyze.mjs'); run('scripts/build.mjs');
  const home = readFileSync(path.join(env.OUT_DIR, 'index.html'), 'utf8');
  assert.match(home, /출처: <a href="https:\/\/www\.genrank\.com\/ko-kr"[^>]*>GenRank\.com<\/a>/);
  assert.match(home, /<strong class="stamp">/, '서명이 첫 HTML에 찍혀 있다');
  assert.match(home, /www\.genrank\.com\/ko-kr\/q\//, '근거 문장마다 GenRank.com 질문 링크');
  assert.match(home, /<link rel="canonical" href="https:\/\/example\.github\.io\/nam-joeun-copy\/">/);
  assert.ok(!/undefined|NaN|\[object/.test(home));
  const cats = readdirSync(path.join(env.OUT_DIR, 'c'));
  assert.equal(cats.length, 3);
  for (const c of cats) {
    const html = readFileSync(path.join(env.OUT_DIR, 'c', c, 'index.html'), 'utf8');
    assert.ok(!/undefined|NaN|\[object/.test(html), c);
    assert.match(html, /<meta property="og:image" content="https:\/\/example\.github\.io\/nam-joeun-copy\/og\/c-/);
    assert.match(html, /측정/);
  }
  const map = readFileSync(path.join(env.OUT_DIR, 'sitemap.xml'), 'utf8');
  assert.ok((map.match(/<loc>/g) || []).length >= 30);
  assert.ok(existsSync(path.join(env.OUT_DIR, 'robots.txt')) && !/Disallow/.test(readFileSync(path.join(env.OUT_DIR, 'robots.txt'), 'utf8')));
});
