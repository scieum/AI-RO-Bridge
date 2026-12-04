import { describe, expect, it } from 'vitest';
import { addSample } from './sample';
import { minimumList, rxChanges, delta, latestMock } from './student';
import { emptyData } from './types';

const data = addSample(emptyData(), new Date('2026-12-05'));

describe('학생 한 명 계산', () => {
  it('최근 시험은 학평 10월', () => expect(latestMock(data, '3-1-2')?.exam).toBe('2026년 10월 학평'));
  it('카드 묶음은 모자란 등급 적은 순, 같으면 번호 순, 목표가 없으면 판정 불가', () => {
    const list = minimumList(data);
    const shorts = list.filter(e => e.gap).map(e => e.gap!.short);
    expect(shorts).toEqual([...shorts].sort((a, b) => a - b));
    expect(list.find(e => e.student.id === '3-1-3')!.judged.verdict).toBe('판정 불가');
  });
  it('처방 뒤 변화: 처방 전은 직전 평가, 재진단은 적힌 평가', () => {
    const [rx1, rx2] = data.prescriptions;
    expect(rxChanges(data, rx1)).toEqual([{ unit: '지수함수와 로그함수', pre: { rate: 55, name: '2학기 단원평가 · 지수함수와 로그함수 (샘플)', date: '2026-10-24' },
      post: { kind: 'ok', rate: 63, name: '2학기 재평가 · 지수함수와 로그함수 (샘플)', date: '2026-11-21', days: 20 } }]);
    expect(rxChanges(data, rx2)[0].post).toEqual({ kind: 'none' });
    expect([delta(55, 63), delta(50, 45), delta(40, 40)]).toEqual(['+8%p', '-5%p', '±0%p']);
  });
});
