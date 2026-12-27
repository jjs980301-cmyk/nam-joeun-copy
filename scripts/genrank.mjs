// GenRank.com API v2 읽기 전용 클라이언트.
// 키는 환경 변수 GENRANK_API_KEY 로만 받고, 로그에도 파일에도 적지 않습니다.
// 한도(분·일·월)는 응답 헤더를 읽어 스스로 지킵니다. 문서: https://www.genrank.com/api/v2/docs.md

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class QuotaError extends Error {}
export class ApiError extends Error {
  constructor(status, code, message) { super(`${status} ${code}: ${message}`); this.status = status; this.code = code; }
}

export class GenRank {
  constructor({ key, base = 'https://www.genrank.com/api/v2', language = 'ko', reserve = 20, log = console.log, fetchImpl = fetch }) {
    if (!key) throw new Error('GENRANK_API_KEY 가 없습니다.');
    Object.assign(this, { base, language, reserve, log, fetchImpl });
    this.#key = key;
    this.calls = 0;
    this.minuteRemaining = null; this.minuteReset = 0;
    this.dayRemaining = null; this.monthRemaining = null;
  }
  #key;

  /** 하루 한도에서 cost 건을 더 써도 되는지. 헤더를 아직 못 읽었으면 된다고 봅니다. */
  canSpend(cost = 1) {
    const left = Math.min(this.dayRemaining ?? Infinity, this.monthRemaining ?? Infinity);
    return left - cost >= this.reserve;
  }

  async get(path, params = {}, { cost = 1 } = {}) {
    if (!this.canSpend(cost)) throw new QuotaError(`오늘 남은 한도가 ${this.dayRemaining}건이라 ${cost}건짜리 요청을 미룹니다.`);
    const url = new URL(this.base + path);
    url.searchParams.set('language', this.language);
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    for (let attempt = 0; attempt < 4; attempt++) {
      if (this.minuteRemaining !== null && this.minuteRemaining <= 1) {
        const wait = Math.max(0, this.minuteReset * 1000 - Date.now()) + 1500;
        this.log(`  분당 한도에 닿아 ${Math.ceil(wait / 1000)}초 쉽니다.`);
        await sleep(Math.min(wait, 70000));
      }
      let res;
      try {
        res = await this.fetchImpl(url, { headers: { Authorization: `Bearer ${this.#key}`, Accept: 'application/json' }, signal: AbortSignal.timeout(45000) });
      } catch (e) {
        this.log(`  응답이 없어 다시 시도합니다 (${e.name}).`);
        await sleep(4000 * (attempt + 1));
        continue;
      }
      this.calls++;
      const h = (n) => res.headers.get(n);
      const num = (n) => (h(n) === null || h(n) === '' ? null : Number(h(n)));
      this.minuteRemaining = num('X-RateLimit-Remaining'); this.minuteReset = num('X-RateLimit-Reset') ?? 0;
      if (num('X-Quota-Remaining') !== null) this.dayRemaining = num('X-Quota-Remaining');
      if (num('X-Quota-Month-Remaining') !== null) this.monthRemaining = num('X-Quota-Month-Remaining');
      let body = null;
      try { body = await res.json(); } catch { /* 본문이 JSON이 아님 */ }
      if (res.ok) return { body, stale: h('X-GenRank-Stale') };
      const code = body?.code || 'HTTP_' + res.status;
      if (res.status === 429 && code === 'QUOTA_EXCEEDED') throw new QuotaError(body?.error || '한도를 다 썼습니다.');
      if (res.status === 429 || res.status === 503) {
        const wait = Math.min(Number(h('Retry-After') || body?.retry_after_seconds || 20), 75) * 1000 + 1000;
        this.log(`  ${res.status} ${code}: ${Math.ceil(wait / 1000)}초 뒤 다시 시도합니다.`);
        await sleep(wait);
        continue;
      }
      throw new ApiError(res.status, code, body?.error || res.statusText);
    }
    throw new ApiError(0, 'NO_ANSWER', `${path} 에서 네 번 답을 받지 못했습니다.`);
  }
}
