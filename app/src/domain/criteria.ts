import type { Core, Criterion, CriterionSource, Data, SavedCriterion, Target } from './types';

const SHORT: Record<Core, string> = { 국어: '국', 수학: '수', 영어: '영', 탐구: '탐' };
/** 줄 목록·'저장될 기준' 요약 문장. 예: '국·수·영·탐 중 3개 합 7 · 수학 포함 · 한국사 4 이내 · 탐구 상위 1과목' */
export function summary(c: Criterion) {
  const must = [c.required, c.also].filter(Boolean).join('·');
  return [
    `${c.areas.map(a => SHORT[a]).join('·')} 중 ${c.count}개 합 ${c.sum}`,
    must && `${must} 포함`,
    c.history_max !== null && `한국사 ${c.history_max} 이내`,
    c.areas.includes('탐구') && (c.tamgu === 'best' ? '탐구 상위 1과목' : '탐구 2과목 평균'),
  ].filter(Boolean).join(' · ');
}
export const sourceText = (s: CriterionSource) => s.kind === 'unavi'
  ? `U:NAVI · ${s.university} ${s.campus} ${s.year} · 규칙 ${s.ruleId} · PDF ${s.pages.join(', ')}쪽 · 수집일 ${s.checkedAt}`
  : s.text.trim() || '출처 없음';

export interface Draft { university: string; unit: string; areas: Core[]; count: string; sum: string; must: Core[]; tamgu: 'best' | 'avg'; history: string }
const int = (v: string) => /^\d+$/.test(v.trim()) ? Number(v) : null;
/** 저장에 필요한 칸이 다 차면 기준, 아니면 null. 숫자 범위는 PRD에 없어 정하지 않는다(확인 필요 ⑤). */
export function toCriterion(d: Draft): Criterion | null {
  const count = int(d.count), sum = int(d.sum), history = d.history.trim() ? int(d.history) : null;
  if (!d.university.trim() || !d.unit.trim() || !d.areas.length || count === null || sum === null) return null;
  if (d.history.trim() && history === null) return null;
  const must = d.must.filter(a => d.areas.includes(a));
  return { areas: d.areas, count, sum, required: must[0] ?? null, ...(must[1] ? { also: must[1] } : {}), history_max: history, tamgu: d.tamgu };
}

/** 학생 목표에 기준을 넣는다: 같은 대학·모집단위 목표가 있으면 기준만 바꾸고, 없으면 다음 순위로 붙인다(최대 3개).
 * shortcut: 넣는 순위는 PRD에 없음(확인 필요 ③) — 정해지면 순위 고르기를 더한다. */
export function applyTo(data: Data, c: SavedCriterion, ids: string[], date: string): { targets: Target[]; added: number; full: string[] } {
  const targets = [...data.targets], full: string[] = [];
  let added = 0;
  for (const sid of ids) {
    const mine = targets.filter(t => t.studentId === sid);
    const same = mine.find(t => t.university === c.university && t.unit === c.unit);
    if (same) { targets[targets.indexOf(same)] = { ...same, criterion: c.criterion, updatedAt: date }; added++; continue; }
    if (mine.length >= 3) { full.push(sid); continue; }
    const rank = Math.max(0, ...mine.map(t => t.rank)) + 1;
    targets.push({ id: `${sid}|${c.id}`, studentId: sid, rank, university: c.university, unit: c.unit, criterion: c.criterion, updatedAt: date });
    added++;
  }
  return { targets, added, full };
}

// U:NAVI 참고자료(draft, executable:false). 화면에 보여 주기만 하고 판정에 쓰지 않는다.
export interface RefEvidence { url: string; pages: number[]; checked_at: string }
export interface RefRule { id: string; applicability: 'required' | 'not_required' | 'conditional' | 'unspecified'; sentences: string[]; evidence: RefEvidence }
export interface RefRow { program_id: string; program: string; round: string; unit_id: string; unit: string; scope_status: 'classified' | 'explicit_pending' | 'unclassified'; rule_ids: string[]; pending: { reason: string }[] }
export interface RefEntry { package_id: string; university: string; campus: string; admission_year: number; file: string; rules: number; rows: number }
export interface RefIndex { prepared_at: string; entries: RefEntry[] }
export interface RefPackage { package_id: string; university: string; campus: string; admission_year: number; rules: RefRule[]; rows: RefRow[] }
export type Link = '분류됨' | '명시적 보류' | '연결 없음' | '미적용';
export function linkOf(row: RefRow, rules: RefRule[]): Link {
  if (row.scope_status === 'explicit_pending') return '명시적 보류';
  if (row.scope_status === 'unclassified') return '연결 없음';
  const mine = rules.filter(r => row.rule_ids.includes(r.id));
  return mine.length && mine.every(r => r.applicability === 'not_required') ? '미적용' : '분류됨';
}
