import type { Assessment, Criterion, Data, Mock, MockGrades, Prescription, Student, Target } from './types';

/** 샘플 학급 3-1. 샘플 학생은 실제 학생이 아니다. 대학 이름도 지어낸 이름이다. */
const NAMES = ['김민찬', '이서연', '박도윤', '최하은', '정시우', '강지아', '조예준', '윤수아', '장하준', '임서윤', '한지호', '오채원'];
// [수열, 함수의 극한, 지수함수, 독서] 정답률(null = 미응시), 풀이시간(초)
const RATES: (number | null)[][] = [
  [82, 74, 88, 70], [48, 42, 55, 66], [91, 88, 93, 85], [64, 51, 70, 58], [35, 40, 62, 72], [77, 69, 81, 90],
  [58, 62, 49, 61], [88, 80, 84, 77], [null, 55, 60, 68], [72, 66, 75, 52], [52, 38, 45, 64], [69, 73, 71, 81],
];
// 지수함수와 로그함수 재평가(처방 뒤 재진단 샘플)
const RECHECK = [90, 63, 95, 74, 66, 85, 57, 88, 64, 78, 52, 75];
const SECONDS = [900, 1020, 840, 960, 300, 880, 1100, 870, 0, 950, 420, 910];
const GRADES = [[3, 4, 2, 2, 4, 5], [4, 5, 3, 3, 5, 5], [1, 2, 1, 1, 2, 3], [3, 3, 3, 2, 4, 4], [5, 6, 4, 4, 6, 6], [2, 3, 2, 1, 3, 3],
  [4, 4, 3, 3, 4, 5], [2, 2, 2, 2, 3, 2], [5, 5, 4, 3, 5, 6], [3, 4, 3, 3, 3, 4], [4, 5, 4, 3, 5, 5], [3, 3, 2, 2, 3, 4]];

const crit = (count: number, sum: number, required: Criterion['required'] = null, history_max: number | null = null): Criterion =>
  ({ areas: ['국어', '수학', '영어', '탐구'], count, sum, required, history_max, tamgu: 'best' });
const TARGETS: [number, string, string, Criterion][] = [
  [1, '한빛대', '수학교육과 · 학생부교과', crit(3, 9, '수학')], [1, '푸른숲대', '경영학과 · 학생부종합', crit(2, 6)],
  [2, '한빛대', '간호학과 · 학생부교과', crit(3, 10, null, 4)], [4, '새솔대', '컴퓨터공학과 · 학생부교과', crit(2, 7, '수학')],
  [5, '바다별대', '사회복지학과 · 학생부교과', crit(2, 8)], [6, '한빛대', '영어교육과 · 학생부교과', crit(3, 8)],
  [7, '새솔대', '기계공학과 · 학생부교과', crit(2, 7)], [10, '푸른숲대', '행정학과 · 학생부교과', crit(2, 6)],
  [11, '바다별대', '화학과 · 학생부교과', crit(2, 8, '수학')],
];

const KEYS = ['국어', '수학', '영어', '한국사', '탐구1', '탐구2'] as const;
// 6월·9월은 10월보다 조금씩 낮게. 3-1-9의 9월 탐구2는 빈칸(선 끊김 샘플).
const EARLIER: [string, (g: number, k: number, i: number) => number | undefined][] = [
  ['2026년 6월 모평', (g, k, i) => Math.min(9, g + (k + i) % 2)],
  ['2026년 9월 모평', (g, k, i) => i === 8 && k === 5 ? undefined : Math.min(9, g + ((k + i) % 3 === 0 ? 1 : 0))],
];

export function sampleData(now = new Date()): Pick<Data, 'students' | 'assessments' | 'mocks' | 'targets' | 'prescriptions'> {
  const students: Student[] = NAMES.map((name, i) => ({ id: `3-1-${i + 1}`, name }));
  const units: [string, string, Assessment['area'], string, number][] = [
    ['s-수열', '수열', '수학', '2026-11-28', 10], ['s-극한', '함수의 극한', '수학', '2026-11-14', 12],
    ['s-지수', '지수함수와 로그함수', '수학', '2026-10-24', 10], ['s-독서', '독서 · 사실적 읽기', '국어', '2026-10-17', 8],
  ];
  const assessments: Assessment[] = units.map(([id, unit, area, date, questions], u) => ({
    id, unit, area, date, questions, classId: '3-1', subject: area === '수학' ? '수학Ⅰ' : '국어',
    name: `2학기 단원평가 · ${unit} (샘플)`,
    rows: students.map((s, i) => {
      const rate = RATES[i][u];
      return { studentId: s.id, round: 1, rate, seconds: rate === null ? null : Math.round(SECONDS[i] * questions / 10), level: null, absent: rate === null };
    }),
  }));
  assessments.push({ ...assessments[2], id: 's-지수-재평가', date: '2026-11-21', name: '2학기 재평가 · 지수함수와 로그함수 (샘플)',
    rows: students.map((s, i) => ({ studentId: s.id, round: 1, rate: RECHECK[i], seconds: SECONDS[i] || 900, level: null, absent: false })) });
  const mocks: Mock[] = students.map((s, i) => {
    const [국어, 수학, 영어, 한국사, 탐구1, 탐구2] = GRADES[i];
    return { id: `${s.id}|2026년 10월 학평`, studentId: s.id, exam: '2026년 10월 학평', grades: { 국어, 수학, 영어, 한국사, 탐구1, 탐구2 } };
  });
  for (const [exam, f] of EARLIER) students.forEach((s, i) => {
    const grades: MockGrades = {};
    KEYS.forEach((k, j) => { const g = f(GRADES[i][j], j, i); if (g !== undefined) grades[k] = g; });
    mocks.push({ id: `${s.id}|${exam}`, studentId: s.id, exam, grades });
  });
  const updatedAt = now.toISOString();
  const rank = new Map<number, number>();
  const targets: Target[] = TARGETS.map(([n, university, unit, criterion]) => {
    rank.set(n, (rank.get(n) ?? 0) + 1);
    return { id: `sample-${n}-${rank.get(n)}`, studentId: `3-1-${n}`, rank: rank.get(n)!, university, unit, criterion, updatedAt };
  });
  const prescriptions: Prescription[] = [
    { id: 'sample-rx-1', studentId: '3-1-2', units: ['지수함수와 로그함수'], preRates: { '지수함수와 로그함수': 55 }, memo: '로그 성질 문제를 소리 내어 풀어 보기로 함', date: '2026-11-01', nextDate: '2026-11-21', itemIds: [], recheckAssessmentId: 's-지수-재평가' },
    { id: 'sample-rx-2', studentId: '3-1-2', units: ['수열'], preRates: { 수열: 48 }, memo: '', date: '2026-11-30', nextDate: null, itemIds: [], recheckAssessmentId: null },
  ];
  return { students, assessments, mocks, targets, prescriptions };
}

/** 샘플은 더하기만 한다: 같은 ID가 이미 있으면 그 자료를 덮지 않는다(자료 잃음 방지, 자료 관리 확인 필요 B 기본값). */
export function addSample(data: Data, now = new Date()): Data {
  const s = sampleData(now), out = { ...data };
  for (const k of ['students', 'assessments', 'mocks', 'targets', 'prescriptions'] as const) {
    const have = new Set(data[k].map(r => r.id));
    out[k] = [...data[k], ...(s[k] as { id: string }[]).filter(r => !have.has(r.id))] as never;
  }
  return out;
}
