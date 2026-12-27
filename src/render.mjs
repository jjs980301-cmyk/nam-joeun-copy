// 결과를 HTML로 그리는 함수들. 빌드가 첫 HTML에 넣을 때와 브라우저가 다시 그릴 때 같은 함수를 씁니다.
import { pct, winner, suggest } from './engine.mjs';

export const GR = 'https://www.genrank.com/ko-kr';
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const weekLabel = (w) => { const [, m, d] = String(w).split('-').map(Number); return `${m}월 ${d}일 주`; };
export const span = (weeks) => (weeks.length > 1 ? `${weekLabel(weeks.at(-1))}부터 ${weekLabel(weeks[0])}까지 ${weeks.length}주` : weekLabel(weeks[0]));
export const seg = (s) => encodeURIComponent(String(s).replace(/\//g, '-'));
export const brandHref = (base, lex, b) => `${base}b/${seg(lex.key)}/${seg(b.slug)}/`;
const KIND = { own: '주인 있는 말', lean: '한쪽으로 기운 말', shared: '돌려쓰는 말', free: '아직 주인 없는 말', brand: '브랜드 이름' };

/** 지면 뒤에 깔리는 밑줄. 글자는 투명하고 밑줄과 형광펜만 보입니다. */
export function backHtml(copy, res, mine = -1) {
  let out = '', at = 0;
  for (const m of res.marks) {
    if (m.start < at) continue;
    out += esc(copy.slice(at, m.start));
    const me = m.kind === 'brand' ? m.brand === mine : m.owners && m.owners[0][0] === mine;
    out += `<span class="${me ? 'm-me' : 'm-' + m.kind}">${esc(copy.slice(m.start, m.end))}</span>`;
    at = m.end;
  }
  return out + esc(copy.slice(at)) + '\n';
}

/** 로고 자리에 찍히는 서명 */
export function signHtml(res, lex, mine = -1) {
  if (!res.counted) return `<span class="slot">로고 자리</span><strong class="stamp none">셀 말이 없습니다</strong><span class="say">조사와 흔한 말만 있어 셀 낱말이 없습니다. 제품을 설명하는 말을 넣어 보세요.</span>`;
  const w = winner(res);
  if (!w) return `<span class="slot">로고 자리</span><strong class="stamp none">아직 아무도</strong><span class="say">센 낱말 ${res.counted}개가 모두, AI 답 ${lex.answers}편에서 어느 브랜드에게도 붙지 않은 말입니다.</span>`;
  const b = lex.brands[w.brand];
  const tops = res.sign.filter(([bi]) => bi >= 0).slice(0, 3);
  const shown = tops.reduce((s, [, x]) => s + x, 0);
  const etc = Math.max(0, 1 - shown - res.free);
  const bar = tops.map(([, s]) => `<i style="width:${(s * 100).toFixed(1)}%"></i>`).join('') + (etc > 0.005 ? `<i class="etc" style="width:${(etc * 100).toFixed(1)}%"></i>` : '') + (res.free > 0.005 ? `<i class="free" style="width:${(res.free * 100).toFixed(1)}%"></i>` : '');
  const key = tops.map(([bi, s]) => `<li><a href="${GR}/e/${seg(lex.brands[bi].slug)}" rel="noopener" title="GenRank.com에서 ${esc(lex.brands[bi].name)} 보기">${esc(lex.brands[bi].name)}</a> ${pct(s)}%</li>`).join('') + (etc > 0.005 ? `<li>그 밖의 브랜드 ${pct(etc)}%</li>` : '') + (res.free > 0.005 ? `<li>주인 없는 말 ${pct(res.free)}%</li>` : '');
  const mineLine = mine >= 0 ? `<span class="me">${w.brand === mine ? '고른 브랜드가 이 카피의 첫 서명입니다.' : `내 브랜드 ${esc(lex.brands[mine].name)}의 몫은 ${pct(res.mine)}%입니다.`}</span>` : '';
  return `<span class="slot">로고를 가리면, AI 귀에는</span><strong class="stamp">${esc(b.name)}</strong>` +
    `<span class="say">센 낱말 ${res.counted}개의 ${pct(w.share)}%가 ${esc(b.name)}에게 쓰인 말입니다.</span>${mineLine}` +
    `<div class="split" role="img" aria-label="이 카피의 말이 브랜드별로 나뉜 몫">${bar}</div><ul class="splitkey">${key}</ul>`;
}

function ruleNotes(copy, lex, rules) {
  if (!rules) return '';
  let out = '';
  const sup = new RegExp(rules.superlative.pattern, 'i').exec(copy);
  if (sup) out += `<li><span class="w">${esc(sup[0])}</span><span class="k f">근거가 필요한 말</span><blockquote class="law">${esc(rules.superlative.note)} <span class="ev"><a href="${esc(rules.superlative.url)}" rel="noopener">${esc(rules.superlative.source)}</a></span></blockquote></li>`;
  const med = rules.medical && rules.medical.categories.some((c) => lex.key.startsWith(c)) && new RegExp(rules.medical.pattern).exec(copy);
  if (med) out += `<li><span class="w">${esc(med[0])}</span><span class="k f">효능으로 읽힐 수 있는 말</span><blockquote class="law">${esc(rules.medical.note)} <span class="ev"><a href="${esc(rules.medical.url)}" rel="noopener">${esc(rules.medical.source)}</a></span></blockquote></li>`;
  const r1 = new RegExp(rules.rank1.pattern, 'i').exec(copy);
  if (r1 && lex.leader >= 0) {
    const b = lex.brands[lex.leader];
    out += `<li><span class="w">${esc(r1[0])}</span><span class="k">GenRank.com 1위는</span><p class="o">${esc(weekLabel(lex.week))} 측정에서 ${esc(lex.name)} 지수 1위는 <b><a href="${GR}/e/${seg(b.slug)}" rel="noopener">${esc(b.name)}</a></b>입니다.</p><blockquote class="law">${esc(rules.rank1.note)} <span class="ev"><a href="${esc(rules.rank1.url)}" rel="noopener">${esc(rules.rank1.source)}</a> · <a href="${GR}/c/${seg(lex.key)}" rel="noopener">GenRank.com ${esc(lex.name)} 순위</a></span></blockquote></li>`;
  }
  return out;
}

/** 밑줄 풀이: 낱말마다 누구의 말인지, 근거 문장과 GenRank.com 질문 링크 */
export function notesHtml(copy, res, lex, mine = -1, { base = '/', rules = null } = {}) {
  const rows = [];
  const seen = new Set();
  for (const m of res.marks) {
    if (m.kind === 'brand') continue;
    const id = m.kind + ':' + m.text;
    if (seen.has(id)) continue;
    seen.add(id);
    if (m.kind === 'free') {
      rows.push(`<li><span class="w m-free">${esc(m.text)}</span><span class="k f">${KIND.free}</span><p class="o">${esc(span(lex.weeks))} 동안 받은 AI 답 ${lex.answers}편에서, ${esc(lex.name)}의 어느 브랜드 문장에도 나오지 않은 말입니다.</p></li>`);
      continue;
    }
    const [bi, c] = m.owners[0];
    const b = lex.brands[bi];
    const rest = m.owners.slice(1, 4).map(([i, n]) => `<a href="${brandHref(base, lex, lex.brands[i])}">${esc(lex.brands[i].name)}</a> ${n}편`).join(', ');
    const more = m.n - Math.min(m.owners.length, 4);
    const label = bi === mine ? '내 브랜드의 말' : KIND[m.kind];
    let row = `<li><span class="w m-${bi === mine ? 'me' : m.kind}">${esc(m.text)}</span><span class="k${bi === mine ? ' f' : ''}">${label}</span>` +
      `<p class="o">AI는 이 말을 <b><a href="${brandHref(base, lex, b)}">${esc(b.name)}</a></b>에게 가장 자주 썼습니다. 이 말이 붙은 ${m.total}편 가운데 ${c}편(${pct(m.top)}%)${rest ? `, 이어서 ${rest}` : ''}${more > 0 ? `, 그 밖에 ${more}곳` : ''}.</p>`;
    const q = (m.term.q || [])[0];
    if (q) row += `<blockquote>“${esc(q[1])}” <span class="ev">${esc(lex.brands[q[0]].name)}에 대한 ${esc(q[2])}의 답 · ${esc(weekLabel(q[4]))} · <a href="${GR}/q/${seg(q[3])}" rel="noopener">GenRank.com에서 이 질문 보기</a></span></blockquote>`;
    rows.push(row + '</li>');
  }
  const law = ruleNotes(copy, lex, rules);
  if (!rows.length && !law) return `<li><p class="o">아직 밑줄 친 말이 없습니다. 카피를 한 줄 넣으면 낱말마다 누구의 말인지 여기에 풀어 적습니다.</p></li>`;
  return rows.join('') + law;
}

/** 내 브랜드를 고르면: 그 브랜드에게 주로 붙는 말, 누구도 차지하지 못한 말 */
export function tipsHtml(lex, mine = -1) {
  if (mine < 0) return `<p>내 브랜드를 고르면, AI가 그 브랜드에게 주로 쓰는 말을 여기에 보여 줍니다.</p>`;
  const s = suggest(lex, mine);
  const b = lex.brands[mine];
  const own = s.own.length ? s.own.map((t) => `<button type="button" class="chip h" data-add="${esc(t.d)}">${esc(t.d)} <small>${t.count}편</small></button>`).join('') : `<span>AI 답 ${lex.answers}편에서 ${esc(b.name)}에게만 기운 말을 찾지 못했습니다.</span>`;
  const open = s.open.map((t) => `<button type="button" class="chip" data-add="${esc(t.d)}">${esc(t.d)} <small>${t.n}곳</small></button>`).join('');
  return `<p><b>AI가 ${esc(b.name)}에게 주로 쓰는 말</b> (누르면 카피에 넣습니다)</p><p>${own}</p>` + (open ? `<p><b>여러 브랜드가 나눠 써서 주인이 약한 말</b></p><p>${open}</p>` : '');
}
