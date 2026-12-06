import { describe, expect, it } from 'vitest';
import { judgeMinimum, minimumGap } from './minimum';
import { firstLook, weakUnits } from './signals';
import { backupAge, maskName, parseBackup, toBackup } from './backup';
import { emptyData, type Assessment, type Criterion } from './types';

const all: Criterion = { areas: ['국어', '수학', '영어', '탐구'], count: 2, sum: 5, required: null, history_max: null, tamgu: 'best' };

describe('수능최저 판정(U:NAVI 규칙)', () => {
  it('판정 5종', () => {
    expect(judgeMinimum({ 국어: 2, 수학: 3 }, all).verdict).toBe('충족');
    expect(judgeMinimum({ 국어: 3, 수학: 3 }, all).verdict).toBe('근접');
    expect(judgeMinimum({ 국어: 5, 수학: 5, 영어: 5, 탐구1: 5 }, all).verdict).toBe('미충족');
    expect(judgeMinimum({ 국어: 5, 수학: 5 }, all).verdict).toBe('자료 부족'); // 빠진 영역으로 채울 수도 있다
    expect(judgeMinimum(undefined, all).verdict).toBe('자료 부족');
    expect(judgeMinimum({ 국어: 1 }, null).verdict).toBe('판정 불가');
  });
  it('탐구 평균 방식에서 한 과목이 빠지면 계산하지 않는다', () => {
    expect(judgeMinimum({ 탐구1: 1 }, { ...all, areas: ['탐구'], count: 1, sum: 2, tamgu: 'avg' }).verdict).toBe('자료 부족');
  });
});

describe('최저 차이(PRD 계산 규칙 예시)', () => {
  it('국6 수7 영5 탐8, 2개 합 5 → 모자란 등급 6, 고르게 올리는 길 먼저', () => {
    const gap = minimumGap({ 국어: 6, 수학: 7, 영어: 5, 탐구1: 8 }, all)!;
    expect(gap.short).toBe(6);
    expect(gap.paths.length).toBeLessThanOrEqual(4);
    const first = gap.paths[0].map(r => `${r.area}${r.from}→${r.to}`).sort();
    expect(first).toEqual(['국어6→3', '영어5→2']);
  });
  it('이미 충족이면 0, 한국사 미달분은 따로 더한다', () => {
    expect(minimumGap({ 국어: 2, 수학: 3 }, all)!.short).toBe(0);
    const gap = minimumGap({ 국어: 2, 수학: 3, 한국사: 6 }, { ...all, history_max: 4 })!;
    expect(gap.short).toBe(2);
    expect(gap.history).toBe(2);
  });
  it('같은 폭이면 강원아이로 취약 영역을 고치는 길 먼저', () => {
    const gap = minimumGap({ 국어: 3, 수학: 3 }, all, ['수학'])!;
    expect(gap.short).toBe(1);
    expect(gap.paths[0][0].area).toBe('수학');
  });
});

const assessment = (rows: [string, number | null, number | null, boolean?][]): Assessment => ({
  id: 'a1', name: '평가', subject: '수학', classId: '3-1', area: '수학', unit: '수열', date: '2026-11-28', questions: 10,
  rows: rows.map(([studentId, rate, seconds, absent]) => ({ studentId, round: 1, rate, seconds, level: null, absent: !!absent })),
});

describe('진단 신호', () => {
  const a = assessment([['3-1-1', 90, 600], ['3-1-2', 85, 600], ['3-1-3', 50, 600], ['3-1-4', 70, 100], ['3-1-5', null, null]]);
  it('낮음·서두름·미응시를 세고, 사람 수는 겹치지 않게 센다', () => {
    expect(firstLook(a)).toEqual({ people: 3, low: 1, rushed: 1, absent: 1 });
  });
  it('취약 단원은 낮음 신호만, 정답률 낮은 순', () => {
    expect(weakUnits({ ...emptyData(), assessments: [a] }, '3-1-3')).toEqual([{ assessmentId: 'a1', unit: '수열', area: '수학', rate: 50 }]);
    expect(weakUnits({ ...emptyData(), assessments: [a] }, '3-1-1')).toEqual([]);
  });
});

describe('백업·이름 가리기', () => {
  it('내보낸 백업을 그대로 읽는다', () => {
    const data = { ...emptyData(), students: [{ id: '3-1-1', name: '김하나' }] };
    expect(parseBackup(toBackup(data))).toEqual({ ok: true, data });
  });
  it('다른 형식·새 버전은 읽지 않는다', () => {
    expect(parseBackup('not json')).toEqual({ ok: false, error: 'format' });
    expect(parseBackup(JSON.stringify({ format: 'x', version: 1, stores: {} }))).toEqual({ ok: false, error: 'format' });
    expect(parseBackup(JSON.stringify({ format: 'airo-bridge-backup', version: 99, stores: {} }))).toEqual({ ok: false, error: 'version' });
  });
  it('마지막 백업이 없거나 7일이 지나면 알린다', () => {
    const now = new Date(2026, 11, 6, 15);
    expect(backupAge(null, now).stale).toBe(true);
    expect(backupAge('2026-12-06', now)).toEqual({ text: '마지막 백업 2026-12-06 · 오늘', stale: false });
    expect(backupAge('2026-12-01', now)).toEqual({ text: '마지막 백업 2026-12-01 · 5일 전', stale: false });
    expect(backupAge('2026-11-29', now).stale).toBe(true);
  });
  it('김*찬 형식', () => {
    expect(maskName('김민찬')).toBe('김*찬');
    expect(maskName('이서')).toBe('이*');
    expect(maskName('남궁민수')).toBe('남**수');
  });
});
