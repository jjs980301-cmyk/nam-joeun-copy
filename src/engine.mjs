// 카피 한 줄을 받아, 낱말마다 "AI가 그 말을 어느 브랜드에게 썼는지"를 셉니다.
// 빌드(첫 HTML에 넣는 결과)와 브라우저(사람이 직접 넣은 카피)가 같은 함수를 씁니다.
import { tokenize, nameVariants, findMentions } from './ko.mjs';

/**
 * @param {string} copy 광고 카피
 * @param {object} lex  data/c/<key>.json (terms, brands, stop)
 * @param {number} mine 내 브랜드의 brands 인덱스 (없으면 -1)
 * @returns {{marks: Array, sign: Array, free: number, counted: number, mine: number, answers: number}}
 *   marks: [{ start, end, text, kind: 'own'|'lean'|'shared'|'free'|'brand', term, owners: [[brandIdx, count]], total, n, top }]
 *   sign:  [[brandIdx, share]]  이 카피에 찍히는 서명. share 를 모두 더하고 free 를 더하면 1.
 */
export function analyzeCopy(copy, lex, mine = -1) {
  const stop = new Set(lex.stop || []);
  // 카피에 브랜드 이름이 적혀 있으면 그 자리는 세지 않습니다.
  const ents = lex.brands.map((b, i) => ({ id: i, variants: b.v || nameVariants(b.name, b.slug) }));
  const named = findMentions(copy, ents);
  let masked = copy;
  for (const h of named) masked = masked.slice(0, h.start) + ' '.repeat(h.end - h.start) + masked.slice(h.end);
  const toks = tokenize(masked).filter((t) => !stop.has(t.key));
  const marks = named.map((h) => ({ start: h.start, end: h.end, text: copy.slice(h.start, h.end), kind: 'brand', brand: h.id }));

  for (let i = 0; i < toks.length; i++) {
    const a = toks[i], b = toks[i + 1];
    let term = null, start = a.start, end = a.end;
    if (b && b.start - a.end <= 2 && lex.terms[a.key + ' ' + b.key]) { term = lex.terms[a.key + ' ' + b.key]; end = b.end; i++; }
    else if (lex.terms[a.key]) term = lex.terms[a.key];
    const text = copy.slice(start, end);
    if (!term) { marks.push({ start, end, text, kind: 'free' }); continue; }
    const top = term.b[0][1] / term.t;
    const kind = top >= 0.6 ? 'own' : term.n >= 4 && top < 0.4 ? 'shared' : 'lean';
    marks.push({ start, end, text, kind, term, owners: term.b, total: term.t, n: term.n, top });
  }
  marks.sort((x, y) => x.start - y.start);

  const share = new Map();
  let free = 0, counted = 0;
  for (const m of marks) {
    if (m.kind === 'brand') continue;
    counted++;
    if (m.kind === 'free') { free++; continue; }
    let seen = 0;
    for (const [bi, c] of m.owners) { share.set(bi, (share.get(bi) || 0) + c / m.total); seen += c; }
    // 표에 다 싣지 못한 작은 브랜드 몫은 '그 밖의 브랜드'(-2)로 남깁니다.
    if (seen < m.total) share.set(-2, (share.get(-2) || 0) + (m.total - seen) / m.total);
  }
  const sign = [...share.entries()].map(([bi, s]) => [bi, s / (counted || 1)]).sort((x, y) => y[1] - x[1]);
  return {
    marks, sign, counted,
    free: counted ? free / counted : 0,
    mine: mine >= 0 ? (sign.find(([bi]) => bi === mine)?.[1] || 0) : -1,
    answers: lex.answers,
  };
}

/** 서명 1등 (그 밖의 브랜드 묶음은 빼고). 없으면 null */
export function winner(result) {
  const w = result.sign.find(([bi]) => bi >= 0);
  return w ? { brand: w[0], share: w[1] } : null;
}

/** 내 브랜드에게 주로 붙는 말, 아직 누구의 것도 아닌 말을 골라 줍니다. */
export function suggest(lex, mine, limit = 8) {
  const own = [], open = [];
  for (const [key, t] of Object.entries(lex.terms)) {
    const me = t.b.find(([bi]) => bi === mine);
    if (!t.nn) continue;
    if (me && me[1] / t.t >= 0.5 && me[1] >= 2) own.push({ key, d: t.d, share: me[1] / t.t, count: me[1] });
    else if (t.n >= 4 && t.b[0][1] / t.t < 0.25) open.push({ key, d: t.d, n: t.n, total: t.t });
  }
  own.sort((a, b) => b.count - a.count || b.key.length - a.key.length);
  open.sort((a, b) => b.total - a.total);
  return { own: tidy(own, (x) => x.count).slice(0, limit), open: open.filter((x) => !x.key.includes(' ')).slice(0, limit) };
}

/** 두 마디 말이 있으면 같은 편수의 낱말과, 낱말이 겹치는 다른 두 마디 말은 뺍니다. */
export function tidy(rows, count) {
  const keep = [], used = new Set();
  for (const r of rows.filter((x) => x.key.includes(' '))) {
    const parts = r.key.split(' ');
    if (parts.some((p) => used.has(p + ':' + count(r)))) continue;
    parts.forEach((p) => used.add(p + ':' + count(r)));
    keep.push(r);
  }
  for (const r of rows.filter((x) => !x.key.includes(' '))) if (!used.has(r.key + ':' + count(r))) keep.push(r);
  return keep.sort((a, b) => count(b) - count(a));
}

export const pct = (x) => Math.round(x * 100);
