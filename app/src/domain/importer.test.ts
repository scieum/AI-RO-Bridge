import { describe, expect, it } from 'vitest';
import { checkRow, mergeStudents, parseId, parseRate, parseTable, parseTime, toAssessment, toMocks } from './importer';

const TAB = [
  '평가명: 수학Ⅰ 단원평가 (예시)',
  '대상: 3학년 1반',
  '과목: 수학',
  '',
  '번호\t이름\t정답률\t학습수준\t풀이 시간\t응시 여부',
  '1\t김하나\t72%\t보통\t8분 20초\t응시',
  '2\t이둘\t\t미흡\t9분\t응시',
  '3\t박셋\t\t\t\t미응시',
  '3-1-4\t최넷\t81\t우수\t??\t응시',
  '가\t정다섯\t50\t미흡\t600\t응시',
].join('\n');

describe('붙여넣기 읽기', () => {
  it('탭 표: 머리말에서 평가 이름·대상·과목, 머리글 이름으로 칸을 찾는다', () => {
    const p = parseTable(TAB, 'airo-student');
    if (!p.ok) throw new Error('표를 못 읽음');
    expect(p.info).toEqual({ name: '수학Ⅰ 단원평가 (예시)', classId: '3-1', subject: '수학' });
    expect(p.map.time).toBe('풀이 시간');
    expect(p.rows).toHaveLength(5);
    expect(p.rows[0]).toEqual({ id: '1', name: '김하나', rate: '72%', level: '보통', time: '8분 20초', taken: '응시' });
  });
  it('칸마다 줄이 바뀐 표도 읽는다', () => {
    const p = parseTable(['번호', '이름', '국어', '수학', '30101', '김하나', '3', '4', '30102', '이둘', '', '2'].join('\n'), 'mock');
    if (!p.ok) throw new Error('표를 못 읽음');
    expect(p.rows.map(r => [r.id, r.국어, r.수학])).toEqual([['30101', '3', '4'], ['30102', '', '2']]);
    expect(p.map.영어).toBeNull();
  });
  it('표가 없으면 실패', () => expect(parseTable('안녕하세요\n그냥 글', 'airo-student')).toEqual({ ok: false }));

  it('줄 상태: 번호 못 읽음 = 오류, 칸 못 읽음 = 확인 필요, 미응시는 정상', () => {
    const p = parseTable(TAB, 'airo-student');
    if (!p.ok) throw new Error();
    const s = p.rows.map(r => checkRow('airo-student', r, '3-1'));
    expect(s.map(x => x.status)).toEqual(['정상', '확인 필요', '정상', '확인 필요', '오류']);
    expect(s[1].issues).toEqual({ rate: '정답률 칸을 읽지 못했어요' });
    expect(s[3].issues).toEqual({ time: '풀이시간 형식을 읽지 못했어요' });
  });

  it('값 형식', () => {
    expect([parseId('30105'), parseId('3-01-05'), parseId('5', '3-1'), parseId('5'), parseId('가')]).toEqual(['3-1-5', '3-1-5', '3-1-5', null, null]);
    expect([parseRate('72%'), parseRate('72.5'), parseRate('120'), parseRate('')]).toEqual([72, 72.5, null, null]);
    expect([parseTime('8분 20초'), parseTime('1시간 2분'), parseTime('08:20'), parseTime('500'), parseTime('??')]).toEqual([500, 3720, 500, 500, null]);
  });
});

describe('반영', () => {
  it('오류 줄은 빼고, 같은 학생·차수는 새 줄로 바꾼다', () => {
    const p = parseTable(TAB, 'airo-student');
    if (!p.ok) throw new Error();
    const info = { name: 'x', subject: '수학', classId: '3-1', unit: '수열', area: '수학' as const, date: '2026-12-01', round: 1 };
    const a = toAssessment('a1', info, p.rows, '3-1');
    expect(a.rows.map(r => r.studentId)).toEqual(['3-1-1', '3-1-2', '3-1-3', '3-1-4']);
    expect(a.rows[2].absent).toBe(true);
    const again = toAssessment('a1', info, [{ id: '1', rate: '90' }], '3-1', a);
    expect(again.rows.find(r => r.studentId === '3-1-1')!.rate).toBe(90);
    expect(again.rows).toHaveLength(4);
  });
  it('모의고사: 빈 등급은 넣지 않는다, 가린 이름은 있던 이름을 덮지 않는다', () => {
    expect(toMocks('2026년 10월 학평', [{ id: '30101', 국어: '3', 수학: '' }], '')).toEqual([{ id: '3-1-1|2026년 10월 학평', studentId: '3-1-1', exam: '2026년 10월 학평', grades: { 국어: 3 } }]);
    expect(mergeStudents([{ id: '3-1-1', name: '김하나' }], [{ id: '30101', name: '김*나' }, { id: '30102', name: '이둘' }], '')).toEqual([{ id: '3-1-1', name: '김하나' }, { id: '3-1-2', name: '이둘' }]);
  });
});
