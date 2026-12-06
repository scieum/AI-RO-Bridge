import { classOf, type Assessment, type BankItem, type Criterion, type Data, type Mock, type MockGrades, type Prescription, type SavedCriterion, type Student, type Target } from './types';
import { assessmentClasses } from './unitDiagnosis';

/** 샘플 학급 3-1. 샘플 학생은 실제 학생이 아니다. 목표 대학·기준은 U:NAVI 참고자료의 실제 2028학년도 수시 기준이다. */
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
// U:NAVI 수능최저 참고자료(public/data/minimum-references, 2028학년도 수시)에 있는 실제 대학·모집단위·기준.
// [학생 번호, 대학, 모집단위, 전형, 기준, 패키지 ID, 규칙 ID, 근거 URL, 쪽, 확인일]
type Ref = [number, string, string, string, Criterion, string, string, string, number[], string];
const HANYANG = 'https://go.hanyang.ac.kr/file/download.do?menu=boardfile&file_no=3471';
const SSU = 'https://admission.ssu.ac.kr/upload/2028_plan.pdf';
const KOREATECH = 'https://www.adiga.kr/cmm/com/file/fileDown.do?fileId=00000000000000252285&fileSn=1';
const TARGETS: Ref[] = [
  [1, '한양대학교', '수학교육과', '학업형', crit(3, 7, '수학'), 'plan-0000203', 'plan-0000203:minimum_rules:90', HANYANG, [14], '2026-11-23'],
  [1, '숭실대학교', '경영학부', '교과우수자전형', crit(2, 6), 'plan-0000143', 'plan-0000143:minimum_rules:5', SSU, [19], '2026-11-22'],
  [2, '숭실대학교', '사회복지학부', '교과우수자전형', crit(2, 6), 'plan-0000143', 'plan-0000143:minimum_rules:5', SSU, [19], '2026-11-22'],
  [4, '한국기술교육대학교', '컴퓨터공학전공', '일반전형', crit(2, 8, '수학'), 'plan-0000189', 'plan-0000189:minimum_rules:8', KOREATECH, [10], '2026-11-20'],
  [5, '세종대학교', '경영학부', '지역균형 전형', crit(2, 5), 'plan-0000138', 'plan-0000138:minimum_rules:0', 'https://ipsi.sejong.ac.kr/ipsi/assistant/notice.do?mode=download&articleNo=2641&attachNo=2650', [11], '2026-11-22'],
  [6, '한양대학교', '영어교육과', '학업형', crit(3, 7), 'plan-0000203', 'plan-0000203:minimum_rules:89', HANYANG, [14], '2026-11-23'],
  [7, '광운대학교', '자율전공학부(인문)', '지역균형전형', crit(2, 6), 'plan-0000074', 'plan-0000074:minimum_rules:4', 'https://iphak.jcoresystem.kr/upload_data/mojib/20261010113554_52.pdf', [16], '2026-11-22'],
  [10, '한양대학교', '행정학과', '학업형', crit(3, 7), 'plan-0000203', 'plan-0000203:minimum_rules:82', HANYANG, [14], '2026-11-23'],
  [11, '한국기술교육대학교', '화학생명공학전공', '일반전형', crit(2, 8, '수학'), 'plan-0000189', 'plan-0000189:minimum_rules:8', KOREATECH, [10], '2026-11-20'],
];

const KEYS = ['국어', '수학', '영어', '한국사', '탐구1', '탐구2'] as const;
// 6월·9월은 10월보다 조금씩 낮게. 3-1-9의 9월 탐구2는 빈칸(선 끊김 샘플).
const EARLIER: [string, (g: number, k: number, i: number) => number | undefined][] = [
  ['2026년 6월 모평', (g, k, i) => Math.min(9, g + (k + i) % 2)],
  ['2026년 9월 모평', (g, k, i) => i === 8 && k === 5 ? undefined : Math.min(9, g + ((k + i) % 3 === 0 ? 1 : 0))],
];

const SAMPLE_STORES = ['students', 'assessments', 'mocks', 'targets', 'prescriptions', 'bank', 'criteria'] as const;

export function sampleData(now = new Date(), cls = '3-1'): Pick<Data, typeof SAMPLE_STORES[number]> {
  const students: Student[] = NAMES.map((name, i) => ({ id: `${cls}-${i + 1}`, name }));
  const units: [string, string, Assessment['area'], string, number][] = [
    ['s-수열', '수열', '수학', '2026-11-28', 10], ['s-극한', '함수의 극한', '수학', '2026-11-14', 12],
    ['s-지수', '지수함수와 로그함수', '수학', '2026-10-24', 10], ['s-독서', '독서 · 사실적 읽기', '국어', '2026-10-17', 8],
  ];
  const assessments: Assessment[] = units.map(([id, unit, area, date, questions], u) => ({
    id: `demo-${cls}-${id}`, unit, area, date, questions, classId: cls, subject: area === '수학' ? '수학Ⅰ' : '국어',
    name: `2학기 단원평가 · ${unit} (샘플)`,
    rows: students.map((s, i) => {
      const rate = RATES[i][u];
      return { studentId: s.id, round: 1, rate, seconds: rate === null ? null : Math.round(SECONDS[i] * questions / 10), level: null, absent: rate === null };
    }),
  }));
  const series = assessments[0];
  series.rows.push(...series.rows.filter(r => !r.absent).map(r => ({
    ...r, round: 2, rate: Math.min(100, r.rate! + 6),
  })));
  series.difficulty = [
    { round: 1, target: { kind: 'class', id: cls }, rates: { 개념: 82, 응용: 67, 심화: 49 } },
    { round: 2, target: { kind: 'class', id: cls }, rates: { 개념: 89, 응용: 73, 심화: 57 } },
  ];
  const recheckId = `demo-${cls}-재평가`;
  assessments.push({ ...assessments[2], id: recheckId, date: '2026-11-21', name: '2학기 재평가 · 지수함수와 로그함수 (샘플)',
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
  const label = (unit: string, program: string) => `${unit} · ${program}(수시)`;
  const targets: Target[] = TARGETS.map(([n, university, unit, program, criterion]) => {
    rank.set(n, (rank.get(n) ?? 0) + 1);
    return { id: `demo-${cls}-target-${n}-${rank.get(n)}`, studentId: students[n - 1].id, rank: rank.get(n)!, university, unit: label(unit, program), criterion, updatedAt };
  });
  const prescriptions: Prescription[] = [
    { id: `demo-${cls}-rx-1`, studentId: students[1].id, units: ['지수함수와 로그함수'], preRates: { '지수함수와 로그함수': 55 }, memo: '로그 성질 문제를 소리 내어 풀어 보기로 함', date: '2026-11-01', nextDate: '2026-11-21', itemIds: [], recheckAssessmentId: recheckId },
    { id: `demo-${cls}-rx-2`, studentId: students[1].id, units: ['수열'], preRates: { 수열: 54 }, memo: '등차수열의 합을 복습한다.', date: '2026-11-30', nextDate: null, itemIds: [`demo-${cls}-q-1`], recheckAssessmentId: null },
  ];
  const bank: BankItem[] = [
    ['수열', '첫째항이 3이고 공차가 2인 등차수열의 첫 10개 항의 합을 구하시오.', '120'],
    ['지수함수와 로그함수', '2의 x제곱이 32일 때 x의 값을 구하시오.', '5'],
    ['수열', '수열 4, 7, 10, …의 여덟째 항을 구하시오.', '25'],
  ].map(([unit, text, answer], i) => ({
    id: `demo-${cls}-q-${i + 1}`, unit, text, answer, standard: null, no: i + 1, page: 1,
    file: '수학 연습 문항 (샘플)', source: '앱 체험용 예시', status: i === 2 ? '검토 필요' : '끝남',
  }));
  const criteria: SavedCriterion[] = TARGETS.slice(0, 2).map(([, university, unit, program, criterion, packageId, ruleId, url, pages, checkedAt], i) => ({
    id: `demo-${cls}-criterion-${i + 1}`, university, unit: label(unit, program), criterion,
    source: { kind: 'unavi', packageId, university, campus: '본교', year: 2028, program, unit, round: '수시', ruleId, url, pages, checkedAt }, savedAt: updatedAt,
  }));
  return { students, assessments, mocks, targets, prescriptions, bank, criteria };
}

/** 샘플은 더하기만 한다: 같은 ID가 이미 있으면 그 자료를 덮지 않는다(자료 잃음 방지, 자료 관리 확인 필요 B 기본값). */
export function addSample(data: Data, now = new Date()): Data {
  const sampleStudent = data.students.find(s => s.sample);
  const existing = data.assessments.find(a => a.sample)?.classId ?? (sampleStudent && classOf(sampleStudent.id));
  const occupied = new Set(assessmentClasses(data));
  for (const row of [...data.mocks, ...data.targets, ...data.prescriptions]) occupied.add(classOf(row.studentId));
  const free = Array.from({ length: 99 }, (_, i) => '3-' + (i + 1)).find(id => !occupied.has(id));
  const cls = existing ?? free;
  if (!cls) throw new Error('샘플을 넣을 빈 반이 없어요');
  const s = sampleData(now, cls), out = { ...data };
  for (const k of SAMPLE_STORES) {
    const have = new Set(data[k].map(r => r.id));
    out[k] = [...data[k], ...s[k].filter(r => !have.has(r.id)).map(r => ({ ...r, sample: true }))] as never;
  }
  return out;
}

/**
 * v0.2 샘플은 sample 표시 없이 저장됐다(ID 's-수열'·'sample-rx-1' 등, 반 3-1 고정).
 * 이 기기에 남은 그 샘플도 지울 수 있게 표시를 붙인다. 학생·모의고사는 v0.2 샘플 평가가 있을 때만 이름까지 맞으면 붙인다.
 */
const LEGACY_ASSESSMENTS = new Set(['s-수열', 's-극한', 's-지수', 's-독서', 's-지수-재평가']);
export function markLegacySample(data: Data): Data {
  const legacy = (a: Data['assessments'][number]) => LEGACY_ASSESSMENTS.has(a.id) && a.name.endsWith('(샘플)');
  if (!data.assessments.some(a => !a.sample && legacy(a))) return data;
  const s = sampleData(new Date(), '3-1');
  const names = new Map(s.students.map(x => [x.id, x.name]));
  const students = new Set(data.students.filter(x => names.get(x.id) === x.name).map(x => x.id));
  const mocks = new Set(s.mocks.map(m => m.id));
  const mark = <T extends { sample?: true }>(rows: T[], is: (r: T) => boolean) => rows.map(r => !r.sample && is(r) ? { ...r, sample: true as const } : r);
  return { ...data,
    assessments: mark(data.assessments, legacy),
    students: mark(data.students, x => students.has(x.id)),
    mocks: mark(data.mocks, m => students.has(m.studentId) && mocks.has(m.id)),
    targets: mark(data.targets, t => /^sample-\d+-\d+$/.test(t.id)),
    prescriptions: mark(data.prescriptions, p => p.id === 'sample-rx-1' || p.id === 'sample-rx-2'),
  };
}

export const hasSample = (data: Data) => { const d = markLegacySample(data); return SAMPLE_STORES.some(k => d[k].some(r => r.sample)); };

export function removeSample(input: Data): Data {
  const data = markLegacySample(input), out = { ...data };
  for (const k of SAMPLE_STORES) out[k] = data[k].filter(row => !row.sample) as never;
  // Keep linked records that a teacher used in a separate assessment or prescription.
  const keepStudents = new Set([...out.mocks, ...out.targets, ...out.prescriptions].map(r => r.studentId));
  const keepItems = new Set(out.prescriptions.flatMap(p => p.itemIds));
  const keepAssessments = new Set(out.prescriptions.map(p => p.recheckAssessmentId));
  out.assessments = data.assessments.filter(a => !a.sample || keepAssessments.has(a.id)).map(a =>
    a.sample ? { ...a, sample: undefined } : a);
  for (const a of out.assessments) {
    for (const row of a.rows) keepStudents.add(row.studentId);
    for (const row of a.difficulty ?? []) if (row.target.kind === 'student') keepStudents.add(row.target.id);
  }
  out.students = data.students.filter(s => !s.sample || keepStudents.has(s.id)).map(s =>
    s.sample ? { ...s, sample: undefined } : s);
  out.bank = data.bank.filter(q => !q.sample || keepItems.has(q.id)).map(q =>
    q.sample ? { ...q, sample: undefined } : q);
  return out;
}
