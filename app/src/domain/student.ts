import { examsByRecent, judgeMinimum, minimumGap, type Gap, type Judged } from './minimum';
import { latestRows, weakUnits, type WeakUnit } from './signals';
import { byStudentId, CORE, type Assessment, type Core, type Criterion, type Data, type Mock, type Prescription, type Student, type Target } from './types';

/** 학생 한 명을 여러 화면(수능최저 차이·학생 화면·상담카드)이 같은 규칙으로 보게 하는 계산. */

export const latestMock = (data: Data, sid: string): Mock | undefined => {
  const mine = data.mocks.filter(m => m.studentId === sid);
  return mine.find(m => m.exam === examsByRecent(mine.map(x => x.exam))[0]);
};
export const weakAreasOf = (weak: WeakUnit[]): Core[] => weak.map(w => w.area).filter((a): a is Core => (CORE as readonly string[]).includes(a));

/** '수학 포함 3개 합 9' */
export const criterionText = (c: Criterion) => `${c.required ? `${[c.required, c.also].filter(Boolean).join('·')} 포함 ` : ''}${c.count}개 합 ${c.sum}`;

export interface TargetRow { target: Target; judged: Judged; gap: Gap | null }
/** 목표 전형을 순위대로, 최근 시험 1회로 판정한다(결정 ⑥). */
export function targetRows(data: Data, sid: string, mock = latestMock(data, sid), weak = weakUnits(data, sid)): TargetRow[] {
  const areas = weakAreasOf(weak);
  return data.targets.filter(t => t.studentId === sid).sort((a, b) => a.rank - b.rank)
    .map(target => ({ target, judged: judgeMinimum(mock?.grades, target.criterion), gap: minimumGap(mock?.grades, target.criterion, areas) }));
}

export interface Entry { student: Student; rows: TargetRow[]; judged: Judged; gap: Gap | null }
/** 수능최저 차이 카드 묶음: 1순위 목표로 판정, 모자란 등급 적은 순 → 번호 순. 목표가 없으면 판정 불가. */
export function minimumList(data: Data): Entry[] {
  return data.students.map(student => {
    const rows = targetRows(data, student.id);
    const judged = rows[0]?.judged ?? { verdict: '판정 불가' as const, reason: '목표 전형이 없어요' };
    return { student, rows, judged, gap: rows[0]?.gap ?? null };
  }).sort((a, b) => (a.gap?.short ?? Infinity) - (b.gap?.short ?? Infinity) || byStudentId(a.student.id, b.student.id));
}

// ── 처방 뒤 변화(학생 화면 영역 6) ──
export interface Seen { rate: number; name: string | null; date: string | null }
export type After = { kind: 'none' } | { kind: 'missing'; name: string } | { kind: 'ok'; rate: number; name: string; date: string; days: number };
export interface Change { unit: string; pre: Seen | null; post: After }

const rateIn = (a: Assessment, sid: string) => latestRows(a).find(r => r.studentId === sid)?.rate ?? null;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

/**
 * 처방 전 = 처방일 직전(같은 날 포함) 그 단원 평가의 정답률(결정 ⑤). 없으면 상담카드에 남긴 값.
 * 재진단 = 처방에 적힌 재진단 평가, 없으면 처방일 뒤 그 단원의 첫 평가.
 * shortcut: 평가 하나 = 단원 하나로 보고 평가 정답률을 그대로 쓴다. 문항별 정오가 오면 단원만 다시 계산(확인 필요 B).
 */
export function rxChanges(data: Data, rx: Prescription): Change[] {
  return rx.units.map(unit => {
    const same = data.assessments.filter(a => a.unit === unit).sort((a, b) => a.date.localeCompare(b.date));
    const before = same.filter(a => a.date <= rx.date && rateIn(a, rx.studentId) !== null).at(-1);
    const pre: Seen | null = before ? { rate: rateIn(before, rx.studentId)!, name: before.name, date: before.date }
      : rx.preRates[unit] !== undefined ? { rate: rx.preRates[unit], name: null, date: null } : null;
    const named = same.find(a => a.id === rx.recheckAssessmentId);
    const re = named ?? same.find(a => a.date > rx.date);
    if (!re) return { unit, pre, post: { kind: 'none' } };
    const rate = rateIn(re, rx.studentId);
    return { unit, pre, post: rate === null ? { kind: 'missing', name: re.name } : { kind: 'ok', rate, name: re.name, date: re.date, days: daysBetween(rx.date, re.date) } };
  });
}
export const delta = (pre: number, post: number) => { const d = post - pre; return `${d > 0 ? '+' : d < 0 ? '-' : '±'}${Math.abs(d)}%p`; };
