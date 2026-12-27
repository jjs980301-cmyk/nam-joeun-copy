// 브라우저에서 도는 부분. 첫 HTML에 이미 그려진 결과를, 사람이 넣은 카피로 다시 그립니다.
// 카피와 보관한 문장은 이 브라우저(localStorage)에만 남고 서버로 보내지 않습니다.
import { analyzeCopy, winner, pct } from './engine.mjs';
import { backHtml, signHtml, notesHtml, tipsHtml, weekLabel, esc } from './render.mjs';

const boot = JSON.parse(document.getElementById('boot').textContent);
const $ = (id) => document.getElementById(id);
const say = (msg, bad = false) => { const s = $('status'); if (!s) return; s.textContent = msg; s.classList.toggle('bad', bad); };
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('namcopy:' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('namcopy:' + k, JSON.stringify(v)); return true; } catch { return false; } },
};
const b64 = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))));
const hashArg = (name) => new URLSearchParams(location.hash.slice(1)).get(name);
async function hand(text, url) {
  // 휴대폰에서는 공유 창, 아니면 클립보드
  try { if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ text, url }); return 'shared'; } } catch (e) { if (e.name === 'AbortError') return 'cancel'; }
  try { await navigator.clipboard.writeText(url); return 'copied'; } catch { return 'fail'; }
}

if (boot.quiz) quiz(); else desk();

function desk() {
  const cache = new Map();
  let lex = null, mine = -1, last = null, touched = false, timer = 0;
  const copyEl = $('copy');
  const file = (key) => `${boot.base}data/c/${key.replace(/[^a-zA-Z0-9._-]/g, '_')}.json`;

  async function load(key) {
    if (cache.has(key)) return cache.get(key);
    const slow = setTimeout(() => say('연결이 느립니다. 이 카테고리의 말 지도를 받는 중입니다.'), 3000);
    const ctl = new AbortController();
    const kill = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch(file(key), { signal: ctl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (!j.brands?.length || !Object.keys(j.terms || {}).length) throw new Error('empty');
      cache.set(key, j);
      return j;
    } finally { clearTimeout(slow); clearTimeout(kill); }
  }

  function grow() { copyEl.style.height = 'auto'; copyEl.style.height = copyEl.scrollHeight + 'px'; }
  function draw() {
    if (!lex) return;
    const copy = copyEl.value;
    last = analyzeCopy(copy, lex, mine);
    $('back').innerHTML = backHtml(copy, last, mine);
    $('sign').innerHTML = signHtml(last, lex, mine);
    $('notes').innerHTML = notesHtml(copy, last, lex, mine, { base: boot.base, rules: boot.rules });
    $('tips').innerHTML = tipsHtml(lex, mine);
    grow();
    const st = $('sign').querySelector('.stamp');
    if (st) { st.classList.add('hit'); setTimeout(() => st.classList.remove('hit'), 180); }
  }
  function setCopy(t) { copyEl.value = t; touched = true; draw(); }

  async function setCat(key, keepCopy) {
    try {
      lex = await load(key);
    } catch (e) {
      say(e.message === 'empty' ? '이 카테고리는 이번 주에 센 답이 없습니다. 다른 카테고리를 골라 주세요.' : '말 지도를 받지 못했습니다. 지금 보이는 결과는 처음 열렸을 때의 것입니다. 연결을 확인한 뒤 카테고리를 다시 골라 주세요.', true);
      return;
    }
    mine = -1;
    $('mine').innerHTML = '<option value="-1">고르지 않음</option>' + lex.brands.map((b, i) => `<option value="${i}">${esc(b.name)}</option>`).join('');
    $('slugcat').textContent = lex.name + ' 광고 시안';
    $('slugn').textContent = lex.answers;
    if (!keepCopy && !touched && lex.example) copyEl.value = lex.example.copy;
    draw();
    kept();
  }

  // 보관함: 지난번에 본 카피와 그때의 서명. 새 주 측정이 나오면 몫이 어떻게 달라졌는지 견줍니다.
  function kept() {
    const list = store.get('kept', []);
    const blind = store.get('blind', {});
    const rows = list.map((k, i) => {
      let now = '';
      if (lex && k.c === lex.key && k.week !== lex.week) {
        const r = analyzeCopy(k.copy, lex); const w = winner(r);
        now = w ? ` → ${weekLabel(lex.week)} ${esc(lex.brands[w.brand].name)} ${pct(w.share)}%` : ` → ${weekLabel(lex.week)} 주인 없음`;
      }
      const v = k.blind && blind[k.blind] ? blind[k.blind].votes : [];
      const tally = v.length ? `<br>블라인드 답 ${v.length}명: ${Object.entries(v.reduce((m, x) => (m[x] = (m[x] || 0) + 1, m), {})).map(([n, c]) => `${esc(n)} ${c}`).join(', ')}` : '';
      return `<li><b>${esc(k.copy)}</b><br>${esc(k.n)} · ${weekLabel(k.week)} ${k.w ? `${esc(k.w)} ${k.s}%` : '주인 없음'}${now}${tally}<br><button type="button" data-open="${i}">다시 열기</button> <button type="button" data-del="${i}">지우기</button></li>`;
    });
    $('kept').innerHTML = rows.length ? `<li><b>보관한 카피 ${rows.length}개</b> — 새 주 측정이 나오면 서명이 어떻게 달라졌는지 여기에 적습니다.</li>` + rows.join('') : '';
  }
  function keep(extra = {}) {
    if (!last || !copyEl.value.trim()) return say('보관할 카피가 없습니다. 먼저 한 줄 넣어 주세요.', true);
    const w = winner(last);
    const list = store.get('kept', []).filter((k) => !(k.c === lex.key && k.copy === copyEl.value));
    list.unshift({ c: lex.key, n: lex.name, copy: copyEl.value, week: lex.week, w: w ? lex.brands[w.brand].name : null, s: w ? pct(w.share) : 0, ...extra });
    if (!store.set('kept', list.slice(0, 12))) return say('이 브라우저가 저장을 막아 보관하지 못했습니다.', true);
    kept();
    return true;
  }

  copyEl.addEventListener('input', () => { touched = true; clearTimeout(timer); timer = setTimeout(draw, 90); if (!copyEl.value.trim()) say('카피를 한 줄 넣어 주세요.'); else say(''); });
  $('cat').addEventListener('change', (e) => {
    if (location.pathname.includes('/c/')) { location.href = `${boot.base}c/${encodeURIComponent(e.target.value)}/`; return; }
    history.replaceState(null, '', '#c=' + encodeURIComponent(e.target.value));
    setCat(e.target.value, touched);
  });
  $('mine').addEventListener('change', (e) => { mine = Number(e.target.value); draw(); say(mine >= 0 ? `${lex.brands[mine].name}의 말에는 형광펜을 칠했습니다.` : ''); });
  $('tips').addEventListener('click', (e) => { const b = e.target.closest('[data-add]'); if (b) setCopy((copyEl.value.trim() + ' ' + b.dataset.add).trim().slice(0, 300)); });
  $('kept').addEventListener('click', (e) => {
    const list = store.get('kept', []);
    if (e.target.dataset.open) { const k = list[e.target.dataset.open]; if (k.c !== lex.key) { $('cat').value = k.c; touched = true; copyEl.value = k.copy; setCat(k.c, true); } else setCopy(k.copy); scrollTo({ top: 0, behavior: 'smooth' }); }
    if (e.target.dataset.del) { list.splice(e.target.dataset.del, 1); store.set('kept', list); kept(); }
  });
  $('paste').addEventListener('click', async () => {
    try {
      const t = (await navigator.clipboard.readText()).trim();
      if (!t) return say('클립보드가 비어 있습니다. 카피를 복사한 뒤 다시 눌러 주세요.', true);
      setCopy(t.slice(0, 300)); say('붙여 넣었습니다. 밑줄 친 말이 남의 말입니다.');
    } catch {
      copyEl.focus(); copyEl.select();
      say('브라우저가 클립보드 읽기를 막았습니다. 지면을 눌러 직접 붙여 넣어 주세요.', true);
    }
  });
  $('keep').addEventListener('click', () => { if (keep()) say('보관했습니다. 새 주 측정이 나오면 달라진 서명을 아래에서 볼 수 있습니다.'); });
  $('print').addEventListener('click', () => { if (!copyEl.value.trim()) return say('인쇄할 카피가 없습니다.', true); window.print(); });
  $('blind').addEventListener('click', async () => {
    if (!last || !last.counted) return say('블라인드로 물을 카피가 없습니다. 먼저 한 줄 넣어 주세요.', true);
    // 브랜드 이름은 가리고, 보기는 서명 1~3등과 내 브랜드로 만듭니다
    let masked = copyEl.value;
    for (const m of [...last.marks].reverse()) if (m.kind === 'brand') masked = masked.slice(0, m.start) + '●●●' + masked.slice(m.end);
    const ids = [...new Set([...(mine >= 0 ? [mine] : []), ...last.sign.filter(([bi]) => bi >= 0).slice(0, 3).map(([bi]) => bi), ...lex.brands.map((_, i) => i)])].slice(0, 4);
    const names = ids.map((i) => lex.brands[i].name).sort((a, b) => a.localeCompare(b, 'ko'));
    const id = Math.random().toString(36).slice(2, 9);
    const blind = store.get('blind', {});
    blind[id] = { copy: masked, votes: [], seen: [] };
    store.set('blind', blind);
    keep({ blind: id });
    const url = `${boot.site}t/#q=${b64({ i: id, n: lex.name, t: masked, o: names })}`;
    const how = await hand(`이 카피, 어느 브랜드 광고 같아요? (${lex.name})`, url);
    say(how === 'copied' ? '블라인드 질문 주소를 복사했습니다. 동료에게 보내면, 답이 담긴 주소가 돌아옵니다.' : how === 'shared' ? '보냈습니다. 동료가 답을 고르면 답이 담긴 주소를 돌려줍니다.' : how === 'cancel' ? '보내기를 그만두었습니다.' : '주소를 복사하지 못했습니다. 주소: ' + url, how === 'fail');
  });
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) {
    const btn = $('speak');
    btn.hidden = false;
    btn.addEventListener('click', () => {
      const rec = new SR();
      rec.lang = 'ko-KR'; rec.interimResults = false; rec.maxAlternatives = 1;
      say('듣고 있습니다. 회의에서 읽듯이 카피를 소리 내어 읽어 주세요.');
      rec.onresult = (e) => { setCopy(e.results[0][0].transcript.slice(0, 300)); say('받아 적었습니다. 틀린 글자는 지면에서 고쳐 주세요.'); };
      rec.onerror = (e) => say(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? '마이크를 허락하지 않아 듣지 못했습니다. 지면에 직접 적어 주세요.' : '말을 알아듣지 못했습니다. 다시 눌러 주세요.', true);
      try { rec.start(); } catch { say('이미 듣고 있습니다.'); }
    });
  }

  // 돌아온 블라인드 답: #a=<질문>.<고른 이름>.<한 번만 세는 표>
  const ans = hashArg('a');
  if (ans) {
    try {
      const a = unb64(ans); const blind = store.get('blind', {});
      if (!blind[a.i]) say('이 브라우저에서 보낸 블라인드 질문이 아니라 답을 셀 수 없습니다. 질문을 보낸 브라우저에서 열어 주세요.', true);
      else if (blind[a.i].seen.includes(a.k)) say('이미 센 답입니다.');
      else { blind[a.i].seen.push(a.k); blind[a.i].votes.push(a.v); store.set('blind', blind); say(`블라인드 답이 도착했습니다: “${a.v}”. 지금까지 ${blind[a.i].votes.length}명.`); }
    } catch { say('받은 주소가 잘려 답을 읽지 못했습니다. 주소를 다시 받아 주세요.', true); }
    history.replaceState(null, '', location.pathname);
  }
  const startCat = hashArg('c') && boot.cats.some(([k]) => k === hashArg('c')) ? hashArg('c') : boot.cat;
  if (startCat !== boot.cat) $('cat').value = startCat;
  setCat(startCat, false).then(() => {
    const m = Number(hashArg('mine'));
    if (lex && hashArg('mine') !== null && lex.brands[m]) { $('mine').value = String(m); mine = m; draw(); }
  });
  grow();
  addEventListener('resize', grow);
}

function quiz() {
  let q;
  try { q = unb64(hashArg('q') || ''); } catch { q = null; }
  if (!q || !q.t || !Array.isArray(q.o)) return say('질문 주소가 잘렸습니다. 보낸 사람에게 주소를 다시 받아 주세요.', true);
  $('qcopy').textContent = q.t;
  const opts = [...q.o, '모르겠습니다'];
  $('qopts').innerHTML = opts.map((n, i) => `<button type="button" data-i="${i}">${esc(n)}</button>`).join('');
  $('qopts').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const v = opts[b.dataset.i];
    const url = `${boot.site}#a=${b64({ i: q.i, v, k: Math.random().toString(36).slice(2, 8) })}`;
    const how = await hand(`블라인드 답: ${v}`, url);
    $('qopts').innerHTML = `<p class="q">${esc(v)}</p>`;
    say(how === 'copied' ? '답이 담긴 주소를 복사했습니다. 질문을 보낸 사람에게 그대로 붙여 보내 주세요.' : how === 'shared' ? '답을 보냈습니다.' : '주소를 복사하지 못했습니다. 이 주소를 보낸 사람에게 전해 주세요: ' + url, how === 'fail');
  });
}
