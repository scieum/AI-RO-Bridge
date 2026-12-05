import type { Area, Assessment, AssessmentRow, Data } from './types';

/**
 * 진단 신호(PRD '계산 규칙'). 판정이 아니라 먼저 볼 학생을 고르는 신호다. 기준값은 화면에 함께 보인다.
 */
export const LOW_RATE = 60, LOW_GAP = 15, RUSH_RATIO = 0.5;

const avg = (xs: number[]) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
const median = (xs: number[]) => { if (!xs.length) return NaN; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export const isAbsent = (r: AssessmentRow) => r.absent || (r.rate === null && r.seconds === null);
export function latestRound(assessment: Assessment): Assessment {
  const round = assessment.rows.reduce((latest, row) => Math.max(latest, row.round), 1);
  return { ...assessment, rows: assessment.rows.filter(row => row.round === round) };
}
/** 학생마다 가장 마지막 차수 줄. */
export function latestRows(a: Assessment): AssessmentRow[] {
  const m = new Map<string, AssessmentRow>();
  for (const r of a.rows) if ((m.get(r.studentId)?.round ?? -1) < r.round) m.set(r.studentId, r);
  return [...m.values()];
}

export interface Signals { low: boolean; rushed: boolean; absent: boolean }
export function classStats(a: Assessment) {
  const rows = latestRows(a).filter(r => !isAbsent(r));
  const rates = rows.map(r => r.rate).filter((x): x is number => x !== null);
  const perQ = rows.map(r => r.seconds).filter((x): x is number => x !== null).map(s => s / Math.max(1, a.questions));
  return { avgRate: avg(rates), medianPerQ: median(perQ) };
}
export function signalsOf(a: Assessment, r: AssessmentRow, s = classStats(a)): Signals {
  if (isAbsent(r)) return { low: false, rushed: false, absent: true };
  const low = r.rate !== null && (r.rate < LOW_RATE || r.rate <= s.avgRate - LOW_GAP);
  const rushed = r.seconds !== null && r.rate !== null && r.seconds / Math.max(1, a.questions) < s.medianPerQ * RUSH_RATIO && r.rate < s.avgRate;
  return { low, rushed, absent: false };
}

/** 먼저 볼 학생: 사람 수는 겹치지 않게, 신호별 수는 겹쳐서 센다(진단 화면 토글과 같은 수). */
export function firstLook(a: Assessment) {
  const s = classStats(a);
  let people = 0, low = 0, rushed = 0, absent = 0;
  for (const r of latestRows(a)) {
    const g = signalsOf(a, r, s);
    if (g.low || g.rushed || g.absent) people++;
    low += +g.low; rushed += +g.rushed; absent += +g.absent;
  }
  return { people, low, rushed, absent };
}

export interface WeakUnit { assessmentId: string; unit: string; area: Area; rate: number }
/** 단원마다 가장 최근 평가 하나의 학생 정답률, 낮은 순. 같은 단원을 다시 보면 앞 평가는 지난 값이다. onlyLow면 '낮음' 신호만. */
export function unitRates(data: Data, studentId: string, onlyLow = false): WeakUnit[] {
  const seen = new Set<string>(), out: WeakUnit[] = [];
  for (const a of [...data.assessments].sort((x, y) => y.date.localeCompare(x.date))) {
    if (seen.has(a.unit)) continue;
    const r = latestRows(a).find(x => x.studentId === studentId);
    if (!r) continue;
    seen.add(a.unit);
    if (!isAbsent(r) && r.rate !== null && (!onlyLow || signalsOf(a, r).low)) out.push({ assessmentId: a.id, unit: a.unit, area: a.area, rate: r.rate });
  }
  return out.sort((x, y) => x.rate - y.rate);
}
/** 학생의 강원아이로 취약 단원('낮음' 신호), 정답률 낮은 순. */
export const weakUnits = (data: Data, studentId: string) => unitRates(data, studentId, true);
