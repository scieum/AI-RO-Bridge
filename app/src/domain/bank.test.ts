import { describe, expect, it } from 'vitest';
import { dragBox, findBoxes, mergeBoxes, sourceFromFile, splitBox, suggestUnit, type TextPiece } from './bank';
import type { BankItem } from './types';

const t = (str: string, x: number, y: number, w = 0.3): TextPiece => ({ str, x, y, w, h: 0.015 });

describe('문항 경계 찾기', () => {
  it('2단 쪽에서 단마다 문항 머리를 찾아 위→아래, 왼단→오른단 순으로 자른다', () => {
    const page = [
      t('3학년 문제모음', 0.1, 0.03, 0.8),               // 머리글: 문항 아님
      t('1. 다음 중 옳은 것은?', 0.08, 0.1), t('① 가 ② 나', 0.1, 0.15),
      t('2. 그림을 보고 답하시오', 0.08, 0.45), t('1) 각주처럼 보이는 줄', 0.08, 0.5),
      t('3. 오른쪽 단 첫 문항', 0.55, 0.1), t('본문', 0.57, 0.3),
      t('4) 넷째', 0.55, 0.6), t('끝 줄', 0.57, 0.9),
      t('2', 0.49, 0.96, 0.01),                          // 쪽 번호: 상자 밖
    ];
    const qs = findBoxes(page);
    expect(qs.map(q => q.no)).toEqual([1, 2, 3, 4]);
    const [q1, q2, q3, q4] = qs.map(q => q.box);
    expect(q1[1]).toBeLessThan(0.1); expect(q1[1] + q1[3]).toBeLessThan(0.45);   // 1번은 2번 머리 앞에서 끝난다
    expect(q2[1] + q2[3]).toBeGreaterThan(0.5);                                   // 각주 '1)'은 2번 안에 남는다
    expect(q2[1] + q2[3]).toBeLessThan(0.96);                                     // 쪽 번호까지 늘어나지 않는다
    expect(q3[0]).toBeGreaterThanOrEqual(0.5); expect(q4[1] + q4[3]).toBeGreaterThan(0.9);
    expect(q1[1]).toBeGreaterThan(0.03 + 0.015);                                  // 머리글은 상자 밖
    expect(q1[0] + q1[2]).toBeLessThan(0.5);                                      // 가운데 세로줄은 왼단 상자 밖
    expect(q1[0] + q1[2]).toBeCloseTo(0.4 + 0.008);                               // 오른쪽 끝은 본문 끝(머리글 폭 무시)
  });
  it('글자가 없는 쪽(스캔본)은 빈 목록', () => expect(findBoxes([])).toEqual([]));
});

describe('상자 고치기', () => {
  it('나누기·합치기·끌기', () => {
    expect(splitBox([0, 0.1, 0.5, 0.4], 0.3)).toEqual([[0, 0.1, 0.5, expect.closeTo(0.2)], [0, 0.3, 0.5, expect.closeTo(0.2)]]);
    expect(splitBox([0, 0.1, 0.5, 0.4], 0.6)).toBeNull();
    expect(mergeBoxes([0, 0.1, 0.5, 0.2], [0, 0.3, 0.5, 0.2])).toEqual([0, 0.1, 0.5, expect.closeTo(0.4)]);
    const d = dragBox([0.1, 0.1, 0.4, 0.4], 'rb', 0.1, -0.5);
    expect(d[2]).toBeCloseTo(0.5); expect(d[3]).toBeCloseTo(0.02);                 // 뒤집히지 않고 최소 높이에서 멈춘다
  });
  it('단원 제안은 같은 파일의 바로 앞 문항 단원', () => {
    const q = (id: string, page: number, no: number, unit = '', file = 'a.pdf'): BankItem => ({ id, unit, standard: null, status: '검토 필요', source: 's', no, file, page });
    const bank = [q('1', 1, 1, '수열'), q('2', 1, 2, '함수의 극한'), q('3', 2, 3), q('x', 1, 9, '미분', 'b.pdf')];
    expect(suggestUnit(bank, bank[2])).toBe('함수의 극한');
    expect(suggestUnit(bank, bank[0])).toBeNull();
  });
  it('파일 이름에서 출처', () => expect(sourceFromFile('3학년_문제모음_예시.PDF')).toBe('3학년 문제모음 예시'));
});
