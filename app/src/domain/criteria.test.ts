import { describe, expect, it } from 'vitest';
import { applyTo, linkOf, summary, toCriterion, type Draft } from './criteria';
import { emptyData, type SavedCriterion } from './types';

const D: Draft = { university: '가나대학교', unit: '학생부교과 · 지역인재', areas: ['국어', '수학', '영어', '탐구'], count: '3', sum: '7', must: ['수학'], tamgu: 'best', history: '4' };

describe('기준 라이브러리', () => {
  it('빈 칸이 있으면 저장할 기준이 없다, 다 차면 요약 문장', () => {
    expect(toCriterion({ ...D, sum: '' })).toBeNull();
    const c = toCriterion(D)!;
    expect(c).toEqual({ areas: D.areas, count: 3, sum: 7, required: '수학', history_max: 4, tamgu: 'best' });
    expect(summary(c)).toBe('국·수·영·탐 중 3개 합 7 · 수학 포함 · 한국사 4 이내 · 탐구 상위 1과목');
    expect(summary(toCriterion({ ...D, areas: ['국어', '수학'], must: ['수학', '탐구'], history: '' })!)).toBe('국·수 중 3개 합 7 · 수학 포함');
  });
  it('학생에게 넣기: 같은 목표는 기준만 바꾸고, 없으면 다음 순위, 3개면 건너뛴다', () => {
    const c: SavedCriterion = { id: 'c1', university: '가나대학교', unit: 'u', criterion: toCriterion(D)!, source: { kind: 'teacher', text: '' }, savedAt: '2026-12-05' };
    const data = emptyData();
    const t = (sid: string, rank: number, university = 'x') => ({ id: `${sid}${rank}`, studentId: sid, rank, university, unit: 'u', criterion: null, updatedAt: '' });
    data.targets = [t('3-1-1', 1, '가나대학교'), t('3-1-2', 1), t('3-1-3', 1), t('3-1-3', 2), t('3-1-3', 3)];
    const r = applyTo(data, c, ['3-1-1', '3-1-2', '3-1-3', '3-1-4'], '2026-12-05');
    expect([r.added, r.full]).toEqual([3, ['3-1-3']]);
    expect(r.targets.find(x => x.id === '3-1-11')!.criterion).toEqual(c.criterion);
    expect(r.targets.filter(x => x.university === '가나대학교').map(x => [x.studentId, x.rank])).toEqual([['3-1-1', 1], ['3-1-2', 2], ['3-1-4', 1]]);
  });
  it('U:NAVI 연결 상태는 글자 4종', () => {
    const row = { program_id: 'p', program: 'p', round: '수시', unit_id: 'u', unit: 'u', scope_status: 'classified' as const, rule_ids: ['r'], pending: [] };
    const rule = (a: 'required' | 'not_required') => [{ id: 'r', applicability: a, sentences: [], evidence: { url: '', pages: [1], checked_at: '' } }];
    expect([linkOf(row, rule('required')), linkOf(row, rule('not_required')), linkOf({ ...row, scope_status: 'unclassified', rule_ids: [] }, []), linkOf({ ...row, scope_status: 'explicit_pending' }, [])])
      .toEqual(['분류됨', '미적용', '연결 없음', '명시적 보류']);
  });
});
