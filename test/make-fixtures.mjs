// 시험용 가짜 응답을 만듭니다. 브랜드도 답도 모두 지어낸 것이고, 배포하는 화면에는 쓰지 않습니다.
// API 문서의 응답 모양(QuestionResultsResponse 등)만 그대로 따릅니다.
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const OUT = process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'cache');
let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const shuffle = (a) => a.map((x) => [rnd(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const save = async (p, v) => { await mkdir(path.dirname(p), { recursive: true }); await writeFile(p, JSON.stringify(v)); };

const MODELS = [['sample/alpha', '가짜AI 하나'], ['sample/beta', '가짜AI 둘'], ['sample/gamma', '가짜AI 셋'], ['sample/delta', '가짜AI 넷'], ['sample/epsilon', '가짜AI 다섯'], ['sample/zeta', '가짜AI 여섯']];
const CATS = [
  { key: 'products-home-robot-vacuums', name: '로봇청소기', parent: 'products-home',
    qs: ['가장 좋은 로봇청소기는?', '가성비 좋은 로봇청소기 추천해 줘', '원룸에서 쓰기 좋은 로봇청소기는?', '반려동물 털 청소에 좋은 로봇청소기는?'],
    shared: ['가성비가 좋습니다', '흡입력이 강합니다', '물걸레 기능을 지원합니다', '소음이 적은 편입니다', '배터리가 오래 갑니다', '입문용으로 무난합니다'],
    brands: [
      ['루미홈', ['물걸레 자동 세척 스테이션이 있습니다', '프리미엄 라인업이 탄탄합니다', '장애물 회피가 정확합니다', '가격대가 높은 편입니다']],
      ['클린봇 (CleanBot)', ['가성비가 뛰어난 입문용 모델입니다', '원룸에 딱 맞는 소형 크기입니다', '가벼운 무게로 옮기기 쉽습니다']],
      ['바닥왕', ['흡입력이 매우 강력합니다', '반려동물 털을 잘 빨아들입니다', '먼지통이 큽니다']],
      ['모아진', ['앱 연동이 편리합니다', '지도 저장 기능이 정교합니다', '조용한 야간 모드가 있습니다']],
      ['다쓸어', ['국내 AS가 빠릅니다', '부품 교체 비용이 저렴합니다']],
      ['에어룸', ['디자인이 깔끔합니다', '얇은 두께로 가구 밑을 청소합니다']],
    ] },
  { key: 'products-beauty-sunscreen', name: '선크림', parent: 'products-beauty',
    qs: ['민감성 피부에 좋은 선크림 추천해 줘', '가장 좋은 선크림은?', '백탁 없는 선크림 뭐가 있어?'],
    shared: ['백탁이 적습니다', '발림성이 부드럽습니다', '가성비가 좋습니다', '끈적임이 없습니다', '자외선 차단 지수가 높습니다'],
    brands: [
      ['해가림', ['민감성 피부에도 순한 무기자차입니다', '피부과 테스트를 마쳤습니다']],
      ['선데이즈', ['촉촉한 수분감이 오래 갑니다', '톤업 효과가 자연스럽습니다']],
      ['볕막이', ['땀과 물에 강한 워터프루프입니다', '야외 운동에 알맞습니다']],
      ['온빛', ['대용량이라 온 가족이 쓰기 좋습니다', '가격이 저렴합니다']],
      ['그늘', ['향이 거의 없습니다', '메이크업 전에 바르기 좋습니다']],
    ] },
  { key: 'services-telecom-mvno', name: '알뜰폰 요금제', parent: 'services-telecom',
    qs: ['가장 좋은 알뜰폰 요금제는?', '데이터 많이 쓰는 사람에게 좋은 알뜰폰은?', '부모님 쓰시기 좋은 알뜰폰 추천해 줘'],
    shared: ['요금이 저렴합니다', '약정이 없습니다', '데이터가 넉넉합니다', '개통이 간편합니다', '고객센터 연결이 빠릅니다'],
    brands: [
      ['반값모바일', ['데이터 무제한 요금제가 다양합니다', '제휴 카드 할인이 큽니다']],
      ['효도텔', ['어르신 전용 요금제가 있습니다', '전화 상담이 친절합니다']],
      ['슬림통신', ['유심 배송이 빠릅니다', '셀프 개통이 쉽습니다']],
      ['한줄모바일', ['통화 위주 요금제가 쌉니다', '결합 할인이 있습니다']],
      ['티끌', ['소액 요금제가 많습니다', '해지가 간편합니다']],
    ] },
];
const WEEKS = ['2026-12-20', '2026-12-13'];

const shown = (name) => { const m = /^(.*?)\s*\((.*)\)$/.exec(name); if (!m) return name; const r = rnd(); return r < 0.4 ? m[1] : r < 0.7 ? m[2] : name; };

function answer(cat, format) {
  const order = shuffle(cat.brands).slice(0, 3 + Math.floor(rnd() * 3));
  // 앞에 놓인 브랜드일수록 흔한 말(shared)을 더 자주 받습니다
  const body = order.map(([name, own], i) => {
    const lines = [pick(own)];
    if (rnd() < 0.75 - i * 0.12) lines.push(pick(cat.shared));
    if (rnd() < 0.35) lines.push(pick(own));
    if (rnd() < 0.4 - i * 0.08) lines.push(pick(cat.shared));
    return [shown(name), [...new Set(lines)].map((x) => x + '.')];
  });
  const intro = `${cat.name} 선택은 사용 환경에 따라 달라집니다. 아래 브랜드를 참고하세요.`;
  const outro = `결론적으로 예산과 용도를 먼저 정한 뒤 비교해 보시길 권합니다.`;
  let text;
  if (format === 0) text = [intro, '', ...body.map(([n, l], i) => `${i + 1}. **${n}**: ${l.join(' ')}`), '', outro].join('\n');
  else if (format === 1) text = [intro, '', ...body.flatMap(([n, l], i) => [`### ${i + 1}. ${n}`, ...l.map((x) => `- ${x}`), '']), outro].join('\n');
  else if (format === 2) text = ['| 브랜드 | 특징 |', '|---|---|', ...body.map(([n, l]) => `| ${n} | ${l.join(' ')} |`), '', `${body[0][0]}과 ${body[1][0]} 모두 무난하지만 취향에 따라 고르세요.`].join('\n');
  else text = [intro, ...body.map(([n, l]) => `${n}은(는) ${l[0]} ${l.slice(1).join(' ')}`), outro].join('\n\n');
  return { text, order: order.map(([n]) => n) };
}

const categories = [{ key: 'products-home', name_ko: '홈 및 리빙', parent_key: 'products', level: 2, questions: 4, brands: 6 }, { key: 'products-beauty', name_ko: '뷰티', parent_key: 'products', level: 2, questions: 3, brands: 5 }, { key: 'services-telecom', name_ko: '통신', parent_key: 'services', level: 2, questions: 3, brands: 5 }];
for (const cat of CATS) {
  const ents = cat.brands.map(([name], i) => ({ id: `${cat.key}-e${i}`, slug: `sample-${cat.key.split('-').pop()}-${i}`, name }));
  const idOf = new Map(ents.map((e) => [e.name, e]));
  categories.push({ key: cat.key, name_ko: cat.name, name_en: cat.key, parent_key: cat.parent, level: 3, geo_mode: 'country', questions: cat.qs.length, regional_questions: 0, brands: ents.length, leaders: ents.slice(0, 3).map((e, i) => ({ ...e, score: 300 - i * 60 })) });
  const questions = cat.qs.map((text, i) => ({ id: `${cat.key}-q${i}`, slug: `${cat.key.split('-').pop()}-q${i}-ko`, text, intent: 'best', status: 'active', region_id: null, rank: { score: 100 - i * 10 }, weeks_measured: 9 }));
  await save(path.join(OUT, WEEKS[0], 'questions', cat.key + '.json'), { category: { key: cat.key, name_ko: cat.name }, questions, total: questions.length });
  await save(path.join(OUT, WEEKS[0], 'rankings', cat.key + '.json'), { week_start: WEEKS[0], rankings: ents.map((e, i) => ({ ...e, rank: i + 1, score: 300 - i * 40, previous_rank: i + 1 })) });
  for (const w of WEEKS) for (const q of questions) {
    const responses = MODELS.map(([model_id], mi) => {
      const a = answer(cat, (mi + q.slug.length) % 4);
      return { model_id, measured_at: w + 'T03:00:00Z', week_start: w, route: 'direct', response_text: a.text, entities: a.order.map((n, i) => ({ ...idOf.get(n), rank: i + 1, role: 'answer' })), citations: [], status: 'ok' };
    });
    await save(path.join(OUT, w, 'results', q.slug + '.json'), { question: { ...q, categories: [cat.key] }, week_start: w, methodology_version: 'sample', models: MODELS.map(([model_id, name]) => ({ model_id, name, provider: 'sample', weight: 1 })), responses, entities: ents });
  }
}
await save(path.join(OUT, WEEKS[0], 'categories.json'), { meta: { methodology_version: 'sample' }, total: categories.length, categories });
await save(path.join(OUT, 'manifest.json'), { latest: WEEKS[0], weeks: WEEKS, leaves: CATS.map((c) => c.key), complete: { [WEEKS[0]]: true, [WEEKS[1]]: true }, methodology_version: 'sample', fetched_at: '2026-12-27T00:00:00.000Z', partial: null, sample: true });
console.log('가짜 응답을 만들었습니다: ' + OUT);
