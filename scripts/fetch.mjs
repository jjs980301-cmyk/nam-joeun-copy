// GenRank.com API에서 이번 주 측정을 받아 cache/ 에 저장합니다.
// 이미 받은 주는 다시 받지 않고, 새 주 측정이 completed 가 되면 그 주만 새로 받습니다.
// 쓰는 경로: GET /runs, /categories, /categories/{key}/questions, /categories/{key}/rankings,
//            /questions/results, /questions/{slug}/results?week=
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import { GenRank, QuotaError, ApiError } from './genrank.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CACHE = process.env.CACHE_DIR || path.join(ROOT, 'cache');
const cfg = JSON.parse(await readFile(path.join(ROOT, 'config.json'), 'utf8'));
const log = (...a) => console.log(...a);

const exists = (p) => access(p).then(() => true, () => false);
const readJson = async (p) => JSON.parse(await readFile(p, 'utf8'));
const save = async (p, v) => { await mkdir(path.dirname(p), { recursive: true }); await writeFile(p, JSON.stringify(v)); };
const safe = (s) => s.replace(/[^a-zA-Z0-9._-]/g, '_');

export function pickLeaves(categories, c = cfg) {
  const hasChild = new Set(categories.map((x) => x.parent_key).filter(Boolean));
  const rootOf = (k) => c.roots.find((r) => k === r || k.startsWith(r + '-'));
  const groups = new Map();
  for (const x of categories) {
    const r = rootOf(x.key);
    if (!r || hasChild.has(x.key) || (x.questions || 0) < c.minQuestionsPerLeaf || (x.brands ?? 5) < 5) continue;
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(x);
  }
  for (const g of groups.values()) g.sort((a, b) => b.questions - a.questions || (b.brands || 0) - (a.brands || 0) || a.key.localeCompare(b.key));
  // 뿌리마다 돌아가며 하나씩 뽑아, 한도가 모자란 날에도 여러 분야가 고루 들어가게 합니다
  const out = [];
  for (let i = 0; out.length < c.maxLeaves; i++) {
    let any = false;
    for (const r of c.roots) { const x = groups.get(r)?.[i]; if (x && out.length < c.maxLeaves) { out.push(x); any = true; } }
    if (!any) break;
  }
  return out;
}

async function main() {
  const key = process.env.GENRANK_API_KEY;
  const manifestPath = path.join(CACHE, 'manifest.json');
  if (!key) {
    if (await exists(manifestPath)) { log('GENRANK_API_KEY 가 없어 새로 받지 않고, 저장해 둔 응답으로 빌드합니다.'); return; }
    console.error('GENRANK_API_KEY 가 없고 저장해 둔 응답도 없습니다.\n키는 https://www.genrank.com/api-key 에서 받아 환경 변수(깃허브에서는 저장소 Secrets)에 넣습니다.');
    process.exit(1);
  }
  const api = new GenRank({ key, base: cfg.apiBase, language: cfg.language, reserve: cfg.quotaReserve, log });
  const manifest = (await exists(manifestPath)) ? await readJson(manifestPath) : { weeks: [], leaves: [], complete: {} };
  let partial = null;

  try {
    // 1) 새로 측정을 마친 주가 있는지
    const { body: runs } = await api.get('/runs', { scope: 'national', weeks: 8 });
    const done = [...new Set(runs.runs.filter((r) => r.status === 'completed').map((r) => r.week_start))].sort().reverse();
    if (!done.length) throw new Error('completed 인 주가 없습니다.');
    const latest = done[0];
    const weeks = done.slice(0, 1 + cfg.historyWeeks);
    log(`측정을 마친 최신 주: ${latest} (받아 둘 주: ${weeks.join(', ')})`);
    if (manifest.latest === latest && weeks.every((w) => manifest.complete?.[w])) { log('새 주 측정이 없습니다. 저장해 둔 응답을 그대로 씁니다.'); return; }
    manifest.latest = latest; manifest.weeks = weeks; manifest.complete ||= {};
    const dir = (w, ...p) => path.join(CACHE, w, ...p);

    // 2) 카테고리 나무 (주마다 한 번)
    const catPath = dir(latest, 'categories.json');
    if (!(await exists(catPath))) await save(catPath, (await api.get('/categories', { limit: 1000 })).body);
    const cats = await readJson(catPath);
    const leaves = pickLeaves(cats.categories);
    manifest.leaves = leaves.map((x) => x.key);
    manifest.methodology_version = cats.meta?.methodology_version || manifest.methodology_version || null;
    log(`카테고리 ${cats.categories.length}개 가운데 ${leaves.length}개를 읽습니다.`);

    // 3) 카테고리 하나씩: 질문 목록 → 이번 주 AI 답(질문 하나가 1건) → 지수 순위.
    //    한도가 모자라면 여기까지 받은 카테고리만으로도 화면이 만들어집니다.
    const slugs = [];
    for (const [n, leaf] of leaves.entries()) {
      const qPath = dir(latest, 'questions', safe(leaf.key) + '.json');
      if (!(await exists(qPath))) await save(qPath, (await api.get(`/categories/${encodeURIComponent(leaf.key)}/questions`, { limit: 100 })).body);
      const qs = (await readJson(qPath)).questions
        .filter((q) => q.status === 'active' && !q.region_id)
        .sort((a, b) => (b.rank?.score ?? 0) - (a.rank?.score ?? 0) || (b.weeks_measured ?? 0) - (a.weeks_measured ?? 0))
        .slice(0, cfg.maxQuestionsPerLeaf).map((q) => q.slug);
      const need = [];
      for (const s of qs) if (!(await exists(dir(latest, 'results', safe(s) + '.json')))) need.push(s);
      if (need.length) {
        const { body } = await api.get('/questions/results', { slugs: need.join(',') }, { cost: need.length });
        for (const r of body.results || []) await save(dir(latest, 'results', safe(r.question.slug) + '.json'), r);
        for (const s of body.missing || []) await save(dir(latest, 'results', safe(s) + '.json'), { missing: true, question: { slug: s } });
      }
      const rPath = dir(latest, 'rankings', safe(leaf.key) + '.json');
      if (!(await exists(rPath))) await save(rPath, (await api.get(`/categories/${encodeURIComponent(leaf.key)}/rankings`, { limit: 50 })).body);
      slugs.push(...qs);
      log(`  ${n + 1}/${leaves.length} ${leaf.key}: 질문 ${qs.length}개`);
    }
    const uniq = [...new Set(slugs)];
    manifest.complete[latest] = true;

    // 4) 지난 주들: 말의 주인이 바뀌었는지 보려고 받습니다 (질문·주마다 1건)
    for (const w of weeks.slice(1)) {
      let got = 0;
      for (const s of uniq) {
        const p = dir(w, 'results', safe(s) + '.json');
        if (await exists(p)) continue;
        try {
          await save(p, (await api.get(`/questions/${encodeURIComponent(s)}/results`, { week: w })).body);
        } catch (e) {
          if (e instanceof ApiError && e.status === 404) await save(p, { missing: true, question: { slug: s }, week_start: w });
          else throw e;
        }
        if (++got % 25 === 0) log(`  ${w} 주 답 ${got}건`);
      }
      manifest.complete[w] = true;
    }
  } catch (e) {
    if (e instanceof QuotaError) { partial = e.message; log('한도 때문에 여기까지 받았습니다: ' + e.message + '\n다음 실행 때 이어서 받습니다.'); }
    else { await finish(); throw e; }
  }
  await finish();

  async function finish() {
    manifest.fetched_at = new Date().toISOString();
    manifest.partial = partial;
    manifest.api = { calls: api.calls, day_remaining: api.dayRemaining, month_remaining: api.monthRemaining };
    if (manifest.latest) await save(manifestPath, manifest);
    log(`API 호출 ${api.calls}번. 오늘 남은 한도 ${api.dayRemaining ?? '모름'}건.`);
  }
}

if (process.argv[1] === new URL(import.meta.url).pathname) main().catch((e) => { console.error('받기 실패: ' + e.message); process.exit(1); });
