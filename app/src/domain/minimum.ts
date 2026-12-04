import { CORE, type Core, type Criterion, type MockGrades } from './types';

/**
 * 수능최저 판정 — U:NAVI(jinhak_gwe/app/src/domain/minimum.ts)와 같은 규칙. 고칠 때는 두 앱을 함께 고친다.
 * 판정 5종: 충족 / 근접(한 영역만 1등급 오르면 충족) / 미충족 / 자료 부족 / 판정 불가. 합격 가능성은 계산하지 않는다(N1).
 */
export type Verdict = '충족' | '근접' | '미충족' | '자료 부족' | '판정 불가';
export interface Judged { verdict: Verdict; reason: string }
export const SYMBOL: Record<Verdict, string> = { 충족: '●', 근접: '▲', 미충족: '✕', '자료 부족': '–', '판정 불가': '?' };

function coreValues(g: MockGrades, c: Criterion): Partial<Record<Core, number>> {
  const out: Partial<Record<Core, number>> = {};
  for (const a of ['국어', '수학', '영어'] as const) if (typeof g[a] === 'number') out[a] = g[a]!;
  const t = [g.탐구1, g.탐구2].filter((v): v is number => typeof v === 'number');
  if (t.length) out.탐구 = c.tamgu === 'best' ? Math.min(...t) : t.length === 2 ? (t[0] + t[1]) / 2 : NaN;
  if (Number.isNaN(out.탐구)) delete out.탐구; // 평균 방식인데 탐구 한 과목이 빠지면 계산하지 않는다
  return out;
}
const requiredAreas = (c: Criterion): Core[] => [c.required, c.also].filter((a): a is Core => !!a);
/** 필수 영역을 넣고 나머지는 좋은 등급부터 count개. 고를 수 없으면 null. */
function bestSum(v: Partial<Record<Core, number>>, c: Criterion): number | null {
  const avail = c.areas.filter(a => v[a] !== undefined), must = requiredAreas(c);
  if (must.some(a => v[a] === undefined)) return null;
  const rest = avail.filter(a => !must.includes(a)).map(a => v[a]!).sort((a, b) => a - b);
  const picked = [...must.map(a => v[a]!), ...rest].slice(0, c.count);
  return picked.length < c.count ? null : picked.reduce((a, b) => a + b, 0);
}
const fmt = (n: number) => Number.isInteger(n) ? String(n) : n.toFixed(1);

export function judgeMinimum(g: MockGrades | undefined, c: Criterion | null): Judged {
  if (!c) return { verdict: '판정 불가', reason: '대학 기준이 없어요' };
  if (!g) return { verdict: '자료 부족', reason: '모의고사 성적이 없어요' };
  const v = coreValues(g, c), sum = bestSum(v, c), missing = c.areas.filter(a => v[a] === undefined);
  const history = g.한국사, historyOk = c.history_max === null || (typeof history === 'number' && history <= c.history_max);
  if (c.history_max !== null && typeof history !== 'number') return { verdict: '자료 부족', reason: '한국사 성적이 없어요' };
  if (sum !== null && sum <= c.sum && historyOk) return { verdict: '충족', reason: `합 ${fmt(sum)} (기준 ${c.sum})` };
  if (sum === null) return { verdict: '자료 부족', reason: `${missing.join('·')} 성적이 없어요` };
  if (!historyOk) return { verdict: '미충족', reason: `한국사 ${history}등급 (기준 ${c.history_max} 이내)` };
  for (const a of c.areas) {
    if (v[a] === undefined || v[a]! <= 1) continue;
    const s = bestSum({ ...v, [a]: Math.max(1, v[a]! - 1) }, c);
    if (s !== null && s <= c.sum) return { verdict: '근접', reason: `${a} 1등급만 오르면 충족` };
  }
  if (missing.length) return { verdict: '자료 부족', reason: `${missing.join('·')} 성적이 없어요` };
  return { verdict: '미충족', reason: `합 ${fmt(sum)} (기준 ${c.sum})` };
}

// ── 최저 차이(이 앱이 새로 더한 계산, PRD '계산 규칙') ──
export interface Raise { area: Core; from: number; to: number }
export interface Gap { short: number; history: number; paths: Raise[][] }

/**
 * 반영 영역 등급을 1씩 올려 보며 기준을 채우는 조합 중 올린 등급 합이 가장 작은 것들.
 * 같은 합이면 ① 가장 큰 폭이 작은 길 ② 강원아이로 취약 영역을 고치는 길 ③ 손볼 영역이 적은 길 순서로 최대 4개.
 * 판정할 수 없으면(기준·성적 없음) null.
 */
export function minimumGap(g: MockGrades | undefined, c: Criterion | null, weakAreas: Core[] = []): Gap | null {
  if (!g || !c) return null;
  const v = coreValues(g, c);
  if (bestSum(v, c) === null) return null;
  if (c.history_max !== null && typeof g.한국사 !== 'number') return null;
  const history = c.history_max !== null ? Math.max(0, g.한국사! - c.history_max) : 0;
  const areas = CORE.filter(a => c.areas.includes(a) && v[a] !== undefined);
  let best = Infinity, found: Raise[][] = [];
  const walk = (i: number, cur: Partial<Record<Core, number>>, raised: Raise[], d: number) => {
    if (d > best) return;
    if (i === areas.length) {
      const s = bestSum(cur, c);
      if (s === null || s > c.sum) return;
      if (d < best) { best = d; found = []; }
      found.push(raised);
      return;
    }
    const a = areas[i], from = v[a]!;
    for (let k = 0; ; k++) {
      const to = Math.max(1, from - k); // 이미 1등급인 영역은 바꾸지 않는다
      walk(i + 1, { ...cur, [a]: to }, to < from ? [...raised, { area: a, from, to }] : raised, d + (from - to));
      if (to === 1) break;
    }
  };
  walk(0, {}, [], 0);
  if (best === Infinity) return null;
  const widest = (p: Raise[]) => Math.max(0, ...p.map(r => r.from - r.to));
  const fixes = (p: Raise[]) => p.filter(r => weakAreas.includes(r.area)).length;
  const paths = found.sort((a, b) => widest(a) - widest(b) || fixes(b) - fixes(a) || a.length - b.length).slice(0, 4);
  return { short: best + history, history, paths: best === 0 ? [] : paths };
}

/** "2026년 10월 학평" 순서대로(최근이 앞). */
export function examsByRecent(names: Iterable<string>): string[] {
  const key = (n: string) => { const m = n.match(/(\d{4})년 (\d{1,2})월/); return m ? Number(m[1]) * 100 + Number(m[2]) : 0; };
  return [...new Set(names)].sort((a, b) => key(b) - key(a));
}
