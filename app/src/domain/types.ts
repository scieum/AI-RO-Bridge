/** PRD 데이터 모델. 모든 자료는 학년-반-번호(예: 3-1-5)로 묶는다. */
export const STORES = ['students', 'assessments', 'mocks', 'targets', 'items', 'standards', 'prescriptions', 'criteria', 'bank'] as const;
export type StoreName = typeof STORES[number];

export const CORE = ['국어', '수학', '영어', '탐구'] as const;
export type Core = typeof CORE[number];
export type Area = Core | '기타';

interface SampleRecord { sample?: true }
export interface Student extends SampleRecord { id: string; name: string }
export interface AssessmentRow { studentId: string; round: number; seconds: number | null; rate: number | null; level: string | null; absent: boolean }
/** 강원아이로 평가 하나 = 단원 하나. area는 교사가 정한 연결 수능 영역. */
export const DIFFICULTIES = ['개념', '응용', '심화'] as const;
export interface DifficultyResult {
  round: number;
  target: { kind: 'class' | 'student'; id: string };
  rates: Partial<Record<typeof DIFFICULTIES[number], number | null>>;
}
export interface Assessment extends SampleRecord { id: string; name: string; subject: string; classId: string; area: Area; unit: string; date: string; questions: number; rows: AssessmentRow[]; difficulty?: DifficultyResult[] }
export interface MockGrades { 국어?: number; 수학?: number; 영어?: number; 한국사?: number; 탐구1?: number; 탐구2?: number }
export interface Mock extends SampleRecord { id: string; studentId: string; exam: string; grades: MockGrades }
/** also: 두 번째 필수 영역(예: "국·수 포함 3개"). */
export interface Criterion { areas: Core[]; count: number; sum: number; required: Core | null; also?: Core; history_max: number | null; tamgu: 'avg' | 'best' }
/** 학생 번호·순위 칸은 핸드오프 '데이터 모델 빈칸 제안'을 따름(한 학생당 최대 3개). */
export interface Target extends SampleRecord { id: string; studentId: string; rank: number; university: string; unit: string; criterion: Criterion | null; updatedAt: string }
/** preRates·itemIds·nextDate는 핸드오프 제안 칸('향상' 계산에 처방 전 정답률이 필요). */
export interface Prescription extends SampleRecord { id: string; studentId: string; units: string[]; preRates: Record<string, number>; memo: string; date: string; nextDate: string | null; itemIds: string[]; recheckAssessmentId: string | null }
/**
 * 검토 상태는 핸드오프 제안 칸. file·page·box·answer는 F18 화면이 채운다(설계서 확인 필요 4·5의 데이터 모델 보완).
 * 원본 PDF는 저장하지 않는다: 다시 열면 같은 이름의 파일을 올려야 경계를 고칠 수 있다.
 */
export interface FileClassification { grade?: string; semester?: string; subject?: string; unit: string; standard: string[] }
export interface BankItem extends SampleRecord {
  fileClassification?: FileClassification;
  grade?: string; semester?: string; subject?: string;
  id: string; unit: string; standard: string[] | string | null; status: '검토 필요' | '끝남' | '문항 아님'; source: string; no: number; text?: string; image?: string; points?: number;
  file?: string; page?: number; box?: [number, number, number, number]; answer?: string;
}

/** 기준 라이브러리(F10·F17) 출처: U:NAVI 참고자료 근거 또는 교사가 적은 글자(링크로 열지 않음). */
export type CriterionSource =
  | { kind: 'unavi'; packageId: string; university: string; campus: string; year: number; program: string; unit: string; round: string; ruleId: string; url: string; pages: number[]; checkedAt: string }
  | { kind: 'teacher'; text: string };
export interface SavedCriterion extends SampleRecord { id: string; university: string; unit: string; criterion: Criterion; source: CriterionSource; savedAt: string }

export interface Data {
  students: Student[]; assessments: Assessment[]; mocks: Mock[]; targets: Target[];
  items: unknown[]; standards: unknown[]; prescriptions: Prescription[]; criteria: SavedCriterion[]; bank: BankItem[];
}
export const emptyData = (): Data => ({ students: [], assessments: [], mocks: [], targets: [], items: [], standards: [], prescriptions: [], criteria: [], bank: [] });

export const classOf = (studentId: string) => studentId.split('-').slice(0, 2).join('-');
const num = (id: string) => id.split('-').map(Number);
export const byStudentId = (a: string, b: string) => { const x = num(a), y = num(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
