// 한국어 낱말을 같은 열쇠(key)로 묶는 규칙. 빌드(scripts/analyze.mjs)와 브라우저(src/app.mjs)가 같은 파일을 씁니다.
// 형태소 분석기가 아니라 광고 카피에 자주 나오는 꼴만 다루는 작은 규칙입니다. 열쇠는 묶는 데만 쓰고,
// 화면에는 AI 답에 가장 자주 나온 꼴을 그대로 보여 줍니다.

const H0 = 0xac00;
const isHangul = (ch) => ch >= '가' && ch <= '힣';
const jong = (ch) => (isHangul(ch) ? (ch.charCodeAt(0) - H0) % 28 : -1);
const withJong = (ch, j) => String.fromCharCode(ch.charCodeAt(0) - jong(ch) + j);
const J_B = 17;

// 뜻이 없거나 어느 브랜드에나 붙는 말. 카피에서도, AI 답에서도 세지 않습니다.
const STOP = new Set(`추천 브랜드 제품 모델 상품 서비스 경우 사용 이용 제공 가능 다양 대표 인기 선택 고려 정도 가장 매우 특히 또한
위해 대한 통해 있다 없다 하다 되다 같다 많다 좋다 다르다 그리고 하지만 그러나 또는 혹은 등등 관련 기준 대비 이상 이하 가지 여러 모든 각각
어떤 이런 그런 저런 무엇 누구 언제 어디 어떻게 때문 포함 주로 바로 따로 별로 서로 새로 최근 요즘 현재 오늘 이번 다음 지난 우리 저희 당신
필요 확인 참고 정보 내용 부분 방법 종류 특징 장점 단점 이유 결과 질문 답변 대답 순위 선정 소개 설명 안내 정리 요약 아래 위의 다음과 것이
것은 것을 것도 수도 있는 있어 있고 있습니다 없는 없이 하는 하고 해서 합니다 됩니다 입니다 그것 이것 저것 여기 거기 한번 한편 따라 만약
원하 원한 원하는 싶은 싶다 보세요 드립니다 드려요 좋은 좋고 좋아 좋습니다 많은 많이 같은 같이 다른 대해 관해 위한 보다 더욱 조금 약간
정말 아주 너무 꽤 상당 굉장 편입니다 편이며 제일 중에서 가운데 사이 그중 비해 만큼 로서 로써 갑니다 가는 간다 옵니다 오는 쓰는 쓰기 씁니다
써서 줍니다 주는 봅니다 보는 지원 탑재 적용 구성 평가 유명 자랑 강점 참고하세요 권합니다 보시길 달라집니다 아래 결론 결론적 무엇보다 출시 판매 구매 구입 준비 진행 운영 보유 확보 제시 권장 언급 해당 대응 기반 중심 다만 그래서 따라서 즉 예를 들어 대표적 전반적 상대적 비교적 대체로 the and for with you your that this are from`.split(/\s+/));

// 한 글자 어간이라 규칙으로 못 묶는 형용사. 꼴 → 열쇠
const IRR = new Map();
const cons = { 높: '높다', 낮: '낮다', 넓: '넓다', 좁: '좁다', 작: '작다', 얇: '얇다', 깊: '깊다', 밝: '밝다', 맑: '맑다', 짧: '짧다', 굵: '굵다' };
for (const [s, k] of Object.entries(cons)) for (const e of ['은', '고', '다', '아', '어', '게', '지만', '습니다', '으며', '아서', '어서', '으면']) IRR.set(s + e, k);
const vow = {
  크다: '큰 크고 크다 커서 크게 크며 큽니다', 싸다: '싼 싸고 싸다 싸게 싸며 쌉니다', 비싸다: '비싼 비싸고 비싸다 비싸지만 비싸게 비쌉니다',
  빠르다: '빠른 빠르고 빠르다 빨라 빨라서 빠르게 빠르며 빠릅니다', 예쁘다: '예쁜 예쁘고 예쁘다 예뻐 예뻐서 예쁘게', 느리다: '느린 느리고 느리다 느려 느려서',
  뛰어나다: '뛰어난 뛰어나고 뛰어나다 뛰어나며 뛰어납니다 뛰어나서 뛰어나', 길다: '긴 길고 길다 길어 길어서 길게 깁니다', 세다: '센 세고 세다 세서 셉니다',
  달다: '단맛 달콤 달달', 순하다: '순한 순하고 순하다 순해서 순하며 순합니다', 편하다: '편한 편하고 편하다 편해서 편하게 편하며 편합니다 편해요 편해',
  강하다: '강한 강하고 강하다 강해서 강하게 강하며 강합니다', 약하다: '약한 약하고 약하다 약해서 약하며 약합니다', 진하다: '진한 진하고 진하다 진해서 진하며 진합니다',
  착하다: '착한 착하고 착하다 착해서 착합니다', 쉽다: '쉬운 쉽고 쉽다 쉽게 쉽습니다 쉬워 쉬워서 쉬우며', 적다: '적은 적고 적다 적습니다 적어 적어서 적으며 적게',
  맞다: '맞는 맞고 맞다 맞습니다 맞아 맞게 맞으며', 가늘다: '가는 가늘고 가늘다', 무르다: '무른 무르고', 흔하다: '흔한 흔하고 흔하다 흔해서 흔히', 급하다: '급한 급하고 급하다 급해서', 연하다: '연한 연하고 연하다 연해서',
};
for (const [k, forms] of Object.entries(vow)) for (const f of forms.split(' ')) IRR.set(f, k);

// 뒤에서 떼어 내는 말끝. 긴 것부터.
const ENDS = `하였습니다 했습니다 합니다 입니다 습니다 됩니다 하면서 하지만 하므로 하거나 하는데 스러운 스럽고 스럽다 스러워 스럽게
에서는 에서도 에게는 으로는 으로도 으로서 으로써 이라는 이라고 이라서 이지만 적이고 적이며 적으로 되어서
하는 하고 하며 하면 하여 해서 해요 해도 하게 하다 하기 한다 했다 되는 되어 되고 되며 된다 돼서 적인 이며 이고 이다 이나 이든 라는 라고
에서 에게 으로 까지 부터 처럼 보다 마다 조차 밖에 이란 과는 와는 들이 들은 들을 들의 들도
함 한 할 해 된 될 됨 적 란 과 와 은 는 이 가 을 를 에 의 로 도 만 들`.split(/\s+/).sort((a, b) => b.length - a.length);

function stemHangul(w) {
  if (IRR.has(w)) return IRR.get(w);
  // ㅂ 불규칙: 가벼운·가벼워 → 가볍
  if (w.length >= 3) {
    const m = /^(.+?)(운|워|워서|웠습니다|웠다|우며|우면서)$/.exec(w);
    if (m && jong(m[1].at(-1)) === 0) w = m[1].slice(0, -1) + withJong(m[1].at(-1), J_B);
  }
  { // 가볍고·무겁다·부드럽게 → 가볍·무겁·부드럽
    const m = /^(.+)(고|게|다|지만|습니다|지|네요)$/.exec(w);
    if (m && m[1].length >= 2 && jong(m[1].at(-1)) === J_B) return m[1].length >= 4 && m[1].endsWith('스럽') ? m[1].slice(0, -2) : m[1];
  }
  for (let pass = 0; pass < 2; pass++) {
    let cut = false;
    for (const e of ENDS) {
      if (w.length - e.length >= 2 && w.endsWith(e)) { w = w.slice(0, -e.length); cut = true; break; }
    }
    if (!cut) break;
  }
  if (w.length >= 4 && w.endsWith('스럽')) w = w.slice(0, -2);
  return w;
}

/** 글을 낱말로 자릅니다. 돌려주는 값: [{ raw, key, start, end }] */
export function tokenize(text) {
  const out = [];
  const re = /[가-힣]+|[A-Za-z][A-Za-z0-9+\-]*[A-Za-z0-9+]|[0-9]+[A-Za-z]+[A-Za-z0-9+\-]*/g;
  let m;
  while ((m = re.exec(text))) {
    const raw = m[0];
    const hangul = isHangul(raw[0]);
    const key = hangul ? stemHangul(raw) : raw.toLowerCase();
    if (key.length < 2) continue;
    if (STOP.has(key) || STOP.has(raw)) continue;
    if (hangul && (/^(있|없)[가-힣]*$/.test(raw) || /^(좋|많|같)(은|고|다|아|이|습니다|으며|아요|지만|아서|을|게|으면)$/.test(raw))) continue;
    out.push({ raw, key, start: m.index, end: m.index + raw.length });
  }
  return out;
}

export const isStop = (w) => STOP.has(w);

/** 화면에 보일 꼴. 가성비가 → 가성비, 가벼운 → 가볍다, 깔끔합니다 → 깔끔 */
export function display(key, raw) {
  if (!isHangul(key[0])) return raw;
  if (raw.startsWith(key) || key.endsWith('다')) return key;
  return key + '다';
}
const JOSA = new Set(['이', '가', '은', '는', '을', '를', '도', '의', '에', '와', '과', '로', '으로', '만', '에서']);
/** 조사가 붙어 나온 적이 있으면 이름씨로 봅니다. */
export const nounish = (key, raw) => raw.length > key.length && raw.startsWith(key) && JOSA.has(raw.slice(key.length));

/** 문장으로 자릅니다 (빌드 전용). */
export function sentences(text) {
  return text.split(/(?<=[.!?。])\s+|\n+|\s[·•▪]\s|;\s+/).map((s) => s.trim()).filter(Boolean);
}

/** 브랜드 이름이 글에 적힐 수 있는 꼴들. "캔바 (Canva)" → ["캔바 (canva)", "캔바", "canva"] */
export function nameVariants(name, slug = '') {
  const v = new Set();
  const add = (s) => { s = (s || '').toLowerCase().replace(/\s+/g, ' ').trim(); if (s.length >= 2) v.add(s); };
  add(name);
  const base = name.replace(/\s*[（(][^)）]*[)）]\s*/g, ' ');
  add(base);
  for (const m of name.matchAll(/[（(]([^)）]*)[)）]/g)) if (!/\d{4}|채널|영화|드라마|앱|서비스|브랜드|회사/.test(m[1])) add(m[1]);
  add(base.replace(/\s+/g, ''));
  const s = slug.replace(/-\d+$/, '').replace(/-/g, ' ');
  if (/^[a-z0-9 ]+$/.test(s) && s.length >= 3) add(s);
  return [...v].sort((a, b) => b.length - a.length);
}

/** 글에서 브랜드가 적힌 자리를 찾습니다. entities: [{ id, variants }] → [{ id, start, end }] (겹치지 않게, 긴 이름 먼저) */
export function findMentions(text, entities) {
  const low = text.toLowerCase();
  const taken = new Uint8Array(low.length);
  const hits = [];
  const all = [];
  for (const e of entities) for (const v of e.variants) all.push([v, e.id]);
  all.sort((a, b) => b[0].length - a[0].length);
  for (const [v, id] of all) {
    let from = 0;
    for (;;) {
      const i = low.indexOf(v, from);
      if (i < 0) break;
      from = i + 1;
      const j = i + v.length;
      const prev = low[i - 1] || ' ';
      const next = low[j] || ' ';
      const latin = /[a-z0-9]/.test(v[0]);
      if (latin ? /[a-z0-9]/.test(prev) || /[a-z0-9]/.test(next) : isHangul(prev)) continue;
      let free = true;
      for (let k = i; k < j; k++) if (taken[k]) { free = false; break; }
      if (!free) continue;
      taken.fill(1, i, j);
      hits.push({ id, start: i, end: j });
    }
  }
  return hits.sort((a, b) => a.start - b.start);
}
