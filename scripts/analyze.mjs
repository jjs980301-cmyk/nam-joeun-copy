// cache/ 에 저장해 둔 GenRank.com 응답(AI 답 원문)을 읽어, 카테고리마다
// "어떤 말이 어느 브랜드에게 몇 편에서 붙었는지"를 세고 data/ 에 적습니다.
// 화면에 나오는 숫자는 모두 여기서 센 값입니다. 손으로 적어 둔 데이터가 없습니다.
import { readFile, writeFile, mkdir, readdir, access, rm } from 'node:fs/promises';
import path from 'node:path';
import { tokenize, sentences, nameVariants, findMentions, display, nounish } from '../src/ko.mjs';
import { analyzeCopy, winner } from '../src/engine.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CACHE = process.env.CACHE_DIR || path.join(ROOT, 'cache');
const DATA = process.env.DATA_DIR || path.join(ROOT, 'data');
const exists = (p) => access(p).then(() => true, () => false);
const readJson = async (p) => JSON.parse(await readFile(p, 'utf8'));
const safe = (s) => s.replace(/[^a-zA-Z0-9._-]/g, '_');
const jongOf = (ch) => (ch >= '가' && ch <= '힣' ? (ch.charCodeAt(0) - 0xac00) % 28 : -1);
export const eunNeun = (w) => { const j = jongOf(w.at(-1)); return j < 0 ? '은(는)' : j ? '은' : '는'; };

/**
 * AI 답 한 편을 문장으로 잘라, 브랜드 하나만 말하는 문장을 그 브랜드 몫으로 돌립니다.
 * 목록의 항목(1. 브랜드 …)에 딸린 줄은 그 브랜드 몫, 브랜드가 둘 이상 나오는 비교 문장은 버립니다.
 * @returns [{ id, s }]  id: 브랜드 id, s: 브랜드 이름을 가린 문장, o: 원문 문장
 */
export function attribute(text, ents) {
  const out = [];
  let cur = null, afterBlank = true;
  for (const rawLine of text.split('\n')) {
    if (/^\s*\|?\s*:?-{3,}/.test(rawLine)) continue; // 표의 구분선
    const line = rawLine.replace(/[*_`#>|]+/g, ' ').replace(/^\s*(?:[-•▪◦·–]|\d+\s*[.)])\s+/, '').replace(/\s+/g, ' ').trim();
    if (!line) { afterBlank = true; continue; }
    const head = /^\s*(#{1,6}\s|\d+\s*[.)]\s)/.test(rawLine) || /^\s*\*\*[^*]+\*\*\s*$/.test(rawLine);
    const bullet = /^\s*[-*•▪◦·]\s/.test(rawLine);
    const sub = /^\s{2,}/.test(rawLine);
    const row = /^\s*\|/.test(rawLine);
    const lineIds = [...new Set(findMentions(line, ents).map((h) => h.id))];
    if (head || row) cur = lineIds.length === 1 ? lineIds[0] : null;
    else if (bullet && !sub) { if (lineIds.length !== 1 && afterBlank) cur = null; }
    else if (!bullet && afterBlank && lineIds.length === 0) cur = null; // 브랜드 없는 새 문단은 누구의 말도 아님
    afterBlank = false;
    for (const s of sentences(line)) {
      const hits = findMentions(s, ents);
      const ids = [...new Set(hits.map((h) => h.id))];
      if (ids.length > 1) { cur = null; continue; }
      if (ids.length === 1) cur = ids[0];
      if (cur === null) continue;
      let masked = s;
      for (const h of hits) masked = masked.slice(0, h.start) + ' '.repeat(h.end - h.start) + masked.slice(h.end);
      out.push({ id: cur, s: masked, o: s });
    }
  }
  return out;
}

/** 카테고리 하나의 말 지도를 만듭니다. answers: [{ week, model, slug, text, entities:[{id,slug,name}] }] */
export function lexicon({ key, name, questions, answers, rankings = [], weeks = [], models = {} }) {
  const stop = new Set(tokenize(name).map((t) => t.key)); // 카테고리 이름 자체는 누구의 말도 아님
  const brand = new Map(); // id → { id, slug, name, answers:Set }
  const terms = new Map(); // key → { forms:Map, by:Map(id → Set(answerIdx)), quotes:[] }
  let attributed = 0;
  answers.forEach((a, ai) => {
    const ents = a.entities.map((e) => ({ id: e.id, variants: nameVariants(e.name, e.slug) }));
    for (const e of a.entities) if (!brand.has(e.id)) brand.set(e.id, { id: e.id, slug: e.slug, name: e.name, answers: new Set() });
    for (const seg of attribute(a.text, ents)) {
      attributed++;
      brand.get(seg.id).answers.add(ai);
      const toks = tokenize(seg.s).filter((t) => !stop.has(t.key));
      const grams = toks.map((t) => [t.key, display(t.key, t.raw), nounish(t.key, t.raw) || (t.raw.startsWith(t.key) && /^(한|하고|하며|합니다|해서|하다|해요|하게|함)$/.test(t.raw.slice(t.key.length))) || t.key.endsWith('다') || !/^[가-힣]/.test(t.key)]);
      for (let i = 0; i + 1 < toks.length; i++) if (toks[i + 1].start - toks[i].end <= 2) grams.push([toks[i].key + ' ' + toks[i + 1].key, display(toks[i].key, toks[i].raw) + ' ' + display(toks[i + 1].key, toks[i + 1].raw), false]);
      for (const [k, shown, nn] of grams) {
        let t = terms.get(k);
        if (!t) terms.set(k, (t = { forms: new Map(), by: new Map(), quotes: [], nn: k.includes(' ') }));
        if (nn) t.nn = true;
        t.forms.set(shown, (t.forms.get(shown) || 0) + 1);
        if (!t.by.has(seg.id)) t.by.set(seg.id, new Set());
        const set = t.by.get(seg.id);
        if (!set.has(ai)) { set.add(ai); if (t.quotes.length < 40) t.quotes.push({ id: seg.id, s: seg.o, model: a.model, slug: a.slug, week: a.week }); }
      }
    }
  });

  const rankOf = new Map(rankings.map((r) => [r.id, r.rank]));
  const brands = [...brand.values()].filter((b) => b.answers.size > 0)
    .sort((x, y) => (rankOf.get(x.id) ?? 999) - (rankOf.get(y.id) ?? 999) || y.answers.size - x.answers.size)
    .slice(0, 60);
  const bi = new Map(brands.map((b, i) => [b.id, i]));
  const minDf = answers.length >= 60 ? 3 : 2;
  const outTerms = {};
  const rows = [];
  for (const [k, t] of terms) {
    const owners = [...t.by.entries()].filter(([id]) => bi.has(id)).map(([id, set]) => [bi.get(id), set.size]).sort((x, y) => y[1] - x[1] || x[0] - y[0]);
    const total = owners.reduce((s, o) => s + o[1], 0);
    if (total < minDf) continue;
    if (k.includes(' ') && total < minDf + 1) continue; // 두 마디 말은 조금 더 자주 나와야 싣습니다
    rows.push([k, t, owners, total]);
  }
  rows.sort((x, y) => y[3] - x[3]);
  const short = (s) => { s = s.replace(/\s+/g, ' ').trim(); return s.length > 96 ? s.slice(0, 94) + '…' : s; };
  for (const [k, t, owners, total] of rows.slice(0, 420)) {
    const d = [...t.forms.entries()].sort((x, y) => y[1] - x[1] || x[0].length - y[0].length)[0][0];
    const q = [];
    for (const [idx] of owners.slice(0, 2)) {
      const hit = t.quotes.find((x) => bi.get(x.id) === idx && x.s.length >= 12);
      if (hit) q.push([idx, short(hit.s), models[hit.model] || hit.model, hit.slug, hit.week]);
    }
    outTerms[k] = { d, t: total, n: owners.length, b: owners.slice(0, 6), q };
    if (t.nn) outTerms[k].nn = 1;
  }

  const lex = {
    key, name, weeks, week: weeks[0] || null, answers: answers.length, sentences: attributed,
    questions: questions.map((q) => ({ slug: q.slug, text: q.text })),
    brands: brands.map((b) => ({ slug: b.slug, name: b.name, rank: rankOf.get(b.id) ?? null, a: b.answers.size, v: nameVariants(b.name, b.slug) })),
    terms: outTerms, stop: [...stop],
  };
  // 이 카테고리에서 가장 흔한 세 마디로 쓴 카피 (예문도 데이터에서 만듭니다)
  const common = Object.entries(outTerms)
    .filter(([k, t]) => !k.includes(' ') && t.nn && t.d === k && /^[가-힣]+$/.test(k) && !k.endsWith('다') && t.n >= 3)
    .sort((x, y) => y[1].t - x[1].t || y[1].n - x[1].n).slice(0, 3).map(([, t]) => t.d);
  if (common.length === 3) {
    const copy = `${common[0]}, ${common[1]}, ${common[2]}. ${name}${eunNeun(name)} ○○.`;
    const r = analyzeCopy(copy, lex);
    const w = winner(r);
    lex.example = { copy, words: common, winner: w ? w.brand : null, share: w ? w.share : 0 };
  }
  lex.leader = lex.brands.findIndex((b) => b.rank === 1);
  return lex;
}

/** 한 주치 답만으로 센 "말의 첫 주인" (주인이 바뀐 말을 찾는 데 씁니다) */
function topOwners(lex) {
  const m = new Map();
  for (const [k, t] of Object.entries(lex.terms)) if (!k.includes(' ') && t.b[0][1] >= 2 && (!t.b[1] || t.b[0][1] > t.b[1][1])) m.set(k, [lex.brands[t.b[0][0]], t]);
  return m;
}

async function main() {
  const manifest = await readJson(path.join(CACHE, 'manifest.json'));
  const { latest, weeks } = manifest;
  const cats = await readJson(path.join(CACHE, latest, 'categories.json'));
  const byKey = new Map(cats.categories.map((c) => [c.key, c]));
  await rm(DATA, { recursive: true, force: true });
  await mkdir(path.join(DATA, 'c'), { recursive: true });
  const models = {};
  const index = [];
  const sharedAcross = new Map();
  let totalAnswers = 0, totalQuestions = 0, totalSentences = 0, leaderSigned = 0, withExample = 0, topBrands = 0, topBrandsNoOwn = 0;
  const changed = [];

  for (const key of manifest.leaves) {
    const qPath = path.join(CACHE, latest, 'questions', safe(key) + '.json');
    if (!(await exists(qPath))) continue;
    const qs = (await readJson(qPath)).questions.filter((q) => q.status === 'active' && !q.region_id);
    const rPath = path.join(CACHE, latest, 'rankings', safe(key) + '.json');
    const rankings = (await exists(rPath)) ? (await readJson(rPath)).rankings || [] : [];
    const answers = [], used = [], perWeek = new Map();
    for (const q of qs) {
      let any = false;
      for (const w of weeks) {
        const p = path.join(CACHE, w, 'results', safe(q.slug) + '.json');
        if (!(await exists(p))) continue;
        const r = await readJson(p);
        if (r.missing || !r.responses) continue;
        for (const m of r.models || []) models[m.model_id] = m.name;
        for (const resp of r.responses) {
          if (resp.status !== 'ok' || !resp.response_text || !(resp.entities || []).length) continue;
          const pool = new Map((r.entities || []).map((e) => [e.id, e]));
          for (const e of resp.entities) pool.set(e.id, e);
          const a = { week: resp.week_start || r.week_start || w, model: resp.model_id, slug: q.slug, text: resp.response_text, entities: [...pool.values()] };
          answers.push(a); any = true;
          if (!perWeek.has(a.week)) perWeek.set(a.week, []);
          perWeek.get(a.week).push(a);
        }
      }
      if (any) used.push(q);
    }
    if (answers.length < 12) continue; // 답이 너무 적은 카테고리는 싣지 않습니다
    const c = byKey.get(key) || { key, name_ko: key };
    const usedWeeks = [...perWeek.keys()].sort().reverse();
    const lex = lexicon({ key, name: c.name_ko || key, questions: used, answers, rankings, weeks: usedWeeks, models });
    lex.parent = c.parent_key || null;
    lex.methodology = manifest.methodology_version || null;

    // 주인이 바뀐 말: 가장 최근 주와 그 앞 주를 따로 세어 견줍니다
    lex.changed = [];
    if (usedWeeks.length >= 2 && perWeek.get(usedWeeks[0]).length >= 8 && perWeek.get(usedWeeks[1]).length >= 8) {
      const now = topOwners(lexicon({ key, name: lex.name, questions: used, answers: perWeek.get(usedWeeks[0]), rankings }));
      const was = topOwners(lexicon({ key, name: lex.name, questions: used, answers: perWeek.get(usedWeeks[1]), rankings }));
      for (const [k, [b, t]] of now) {
        const p = was.get(k);
        if (p && p[0].slug !== b.slug && lex.terms[k]) lex.changed.push({ k, d: lex.terms[k].d, from: p[0].name, fromSlug: p[0].slug, to: b.name, toSlug: b.slug, n: t.b[0][1] });
      }
      lex.changed.sort((x, y) => y.n - x.n); lex.changed = lex.changed.slice(0, 8);
      for (const ch of lex.changed.slice(0, 2)) changed.push({ key, name: lex.name, ...ch });
    }

    await writeFile(path.join(DATA, 'c', safe(key) + '.json'), JSON.stringify(lex));
    totalAnswers += answers.length; totalQuestions += used.length; totalSentences += lex.sentences;
    const kinds = { own: [], shared: [] };
    for (const [k, t] of Object.entries(lex.terms)) {
      const top = t.b[0][1] / t.t;
      if (!t.nn) continue;
      if (top >= 0.6 && t.b[0][1] >= 3) kinds.own.push(k);
      else if (t.n >= 4 && top < 0.4 && !k.includes(' ')) { kinds.shared.push(k); const s = sharedAcross.get(t.d) || { d: t.d, cats: [], n: 0 }; s.cats.push({ key, name: lex.name }); s.n += t.n; sharedAcross.set(t.d, s); }
    }
    for (const [i, b] of lex.brands.entries()) {
      if (!(b.rank && b.rank <= 5 && b.a >= 5)) continue;
      topBrands++;
      if (!Object.values(lex.terms).some((t) => t.nn && t.b[0][0] === i && t.b[0][1] / t.t >= 0.6 && t.b[0][1] >= 3)) topBrandsNoOwn++;
    }
    if (lex.example) { withExample++; if (lex.example.winner !== null && lex.example.winner === lex.leader) leaderSigned++; }
    index.push({
      key, name: lex.name, answers: lex.answers, questions: used.length, brands: lex.brands.length, week: lex.week,
      example: lex.example ? { copy: lex.example.copy, words: lex.example.words, winner: lex.brands[lex.example.winner]?.name ?? null, winnerSlug: lex.brands[lex.example.winner]?.slug ?? null, share: lex.example.share, isLeader: lex.example.winner === lex.leader } : null,
      leader: lex.brands[lex.leader]?.name ?? null, leaderSlug: lex.brands[lex.leader]?.slug ?? null,
      own: kinds.own.length, shared: kinds.shared.length,
    });
    console.log(`${key}: 답 ${answers.length}편, 문장 ${lex.sentences}개, 말 ${Object.keys(lex.terms).length}개`);
  }
  if (!index.length) throw new Error('분석할 답이 없습니다. fetch 가 먼저 끝나야 합니다.');
  index.sort((a, b) => b.answers - a.answers);
  const everywhere = [...sharedAcross.values()].sort((a, b) => b.cats.length - a.cats.length || b.n - a.n).slice(0, 12);
  const edition = {
    latest, weeks: [...new Set(index.flatMap(() => weeks))].sort().reverse(), methodology: manifest.methodology_version || null,
    fetched_at: manifest.fetched_at, partial: manifest.partial || null, sample: !!manifest.sample, models,
    totals: { categories: index.length, questions: totalQuestions, answers: totalAnswers, sentences: totalSentences },
    findings: { withExample, leaderSigned, topBrands, topBrandsNoOwn, everywhere, changed: changed.slice(0, 12) },
  };
  await writeFile(path.join(DATA, 'index.json'), JSON.stringify(index));
  await writeFile(path.join(DATA, 'edition.json'), JSON.stringify(edition));
  console.log(`카테고리 ${index.length}개, 질문 ${totalQuestions}개, AI 답 ${totalAnswers}편을 셌습니다.`);
}

if (process.argv[1] === new URL(import.meta.url).pathname) main().catch((e) => { console.error('분석 실패: ' + e.message); process.exit(1); });
