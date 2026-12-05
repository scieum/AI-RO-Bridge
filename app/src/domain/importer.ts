import type { Area, Assessment, Mock, MockGrades, Student } from './types';

/**
 * 자료 넣기(F1·F5) — 붙여넣은 표를 머리글 이름으로 읽는다(강원아이로 화면 양식이 바뀌어도 칸 순서에 묶이지 않게, PRD 위험 표).
 * shortcut: 머리글 별칭은 v0.1·설계서 예시 기준. 실제 강원아이로 양식 샘플을 받으면 ALIASES만 늘린다(확인 필요 B·C).
 */
export type Kind = 'airo-student' | 'airo-summary' | 'airo-detail' | 'mock';
export const KINDS: { kind: Kind; label: string; airo: boolean; ready: boolean }[] = [
  { kind: 'airo-student', label: '강원아이로 학생별 결과', airo: true, ready: true },
  { kind: 'airo-summary', label: '강원아이로 종합 결과', airo: true, ready: false },
  { kind: 'airo-detail', label: '강원아이로 학생 상세', airo: true, ready: false },
  { kind: 'mock', label: '모의고사 등급표', airo: false, ready: true },
];
export type ReadyKind = 'airo-student' | 'mock';
export const GRADE_FIELDS = ['국어', '수학', '영어', '한국사', '탐구1', '탐구2'] as const;
type Field = { key: string; label: string; aliases: string[] };
export const FIELDS: Record<ReadyKind, Field[]> = {
  'airo-student': [
    { key: 'id', label: '번호', aliases: ['번호', '학번'] },
    { key: 'name', label: '이름', aliases: ['이름', '성명', '학생명'] },
    { key: 'rate', label: '정답률', aliases: ['정답률', '정답율', '점수'] },
    { key: 'level', label: '학습수준', aliases: ['학습수준', '성취수준', '수준'] },
    { key: 'time', label: '풀이시간', aliases: ['풀이시간', '소요시간'] },
    { key: 'taken', label: '응시 여부', aliases: ['응시여부', '응시'] },
  ],
  mock: [
    { key: 'id', label: '번호', aliases: ['번호', '학번'] },
    { key: 'name', label: '이름', aliases: ['이름', '성명', '학생명'] },
    ...GRADE_FIELDS.map(g => ({ key: g, label: g, aliases: g.startsWith('탐구') ? [g, `탐${g.at(-1)}`] : [g] })),
  ],
};
/** 비어 있으면 확인 필요가 되는 칸. */
const REQUIRED: Record<ReadyKind, string[]> = { 'airo-student': ['rate'], mock: [] };

export type Cells = Record<string, string>;
export interface Info { name: string; subject: string; classId: string }
export type Parsed = { ok: false } | { ok: true; headers: string[]; map: Record<string, string | null>; info: Partial<Info>; rows: Cells[] };

const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase();
function matchHeaders(cells: string[], fields: Field[]): Record<string, number> {
  const used = new Set<number>(), out: Record<string, number> = {};
  for (const exact of [true, false]) for (const f of fields) {
    if (f.key in out) continue;
    const i = cells.findIndex((c, j) => !used.has(j) && f.aliases.some(a => exact ? norm(c) === norm(a) : norm(c).includes(norm(a))));
    if (i >= 0) { out[f.key] = i; used.add(i); }
  }
  return out;
}
const isHeader = (m: Record<string, number>) => Object.keys(m).length >= 2 && ('id' in m || 'name' in m);

function readPreamble(lines: string[]): Partial<Info> {
  const info: Partial<Info> = {};
  for (const l of lines) {
    const m = l.match(/^\s*(평가\s*(?:명|이름)|과목|대상)\s*[:：\t]\s*(.+?)\s*$/);
    if (!m) continue;
    const v = m[2].replace(/\t+/g, ' ');
    if (m[1].startsWith('평가')) info.name = v;
    else if (m[1] === '과목') info.subject = v;
    else { const c = v.match(/(\d)\s*학년\s*(\d{1,2})\s*반/) ?? v.match(/^(\d)-(\d{1,2})$/); info.classId = c ? `${c[1]}-${Number(c[2])}` : v; }
  }
  return info;
}

/** 탭으로 나뉜 표, 칸마다 줄이 바뀐 표 둘 다 읽는다(v0.1 되는 것). 표를 찾지 못하면 ok: false. */
export function parseTable(text: string, kind: ReadyKind): Parsed {
  const fields = FIELDS[kind], lines = text.replace(/\r/g, '').split('\n');
  let headers: string[] = [], body: string[][] = [], pre: string[] = [], map: Record<string, number> = {};
  if (lines.some(l => l.includes('\t'))) {
    const rows = lines.map(l => l.split('\t').map(c => c.trim()));
    const h = rows.findIndex(r => isHeader(matchHeaders(r, fields)));
    if (h < 0) return { ok: false };
    headers = rows[h]; map = matchHeaders(headers, fields); pre = lines.slice(0, h);
    body = rows.slice(h + 1).filter(r => r.some(c => c));
  } else {
    const t = lines.map(l => l.trim());
    const start = t.findIndex(l => l && Object.keys(matchHeaders([l], fields)).length);
    if (start < 0) return { ok: false };
    let end = start;
    while (end < t.length && t[end] && Object.keys(matchHeaders([t[end]], fields)).length) end++;
    headers = t.slice(start, end); map = matchHeaders(headers, fields);
    if (!isHeader(map)) return { ok: false };
    pre = lines.slice(0, start);
    const rest = t.slice(end);
    while (rest.length && !rest.at(-1)) rest.pop();
    while (rest.length && !rest[0]) rest.shift();
    for (let i = 0; i < rest.length; i += headers.length) body.push(rest.slice(i, i + headers.length));
  }
  if (!body.length) return { ok: false };
  const rows = body.map(r => Object.fromEntries(fields.map(f => [f.key, f.key in map ? r[map[f.key]] ?? '' : ''])));
  return { ok: true, headers, map: Object.fromEntries(fields.map(f => [f.key, f.key in map ? headers[map[f.key]] : null])), info: readPreamble(pre), rows };
}

// ── 칸 값 읽기 ──
/** 3-1-5, 30105, 대상(3-1)이 있으면 5 → 3-1-5. */
export function parseId(raw: string, classId = ''): string | null {
  const s = raw.trim();
  let m = s.match(/^(\d)-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${Number(m[2])}-${Number(m[3])}`;
  if ((m = s.match(/^(\d)(\d{2})(\d{2})$/))) return `${m[1]}-${Number(m[2])}-${Number(m[3])}`;
  if (/^\d{1,2}$/.test(s) && /^\d-\d{1,2}$/.test(classId)) return `${classId}-${Number(s)}`;
  return null;
}
export function parseRate(raw: string): number | null {
  const s = raw.trim().replace(/%$/, '').trim();
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return n <= 100 ? Math.round(n * 10) / 10 : null;
}
/** '8분 20초' · '1시간 2분' · '08:20' · '500'(초) → 초. */
export function parseTime(raw: string): number | null {
  const s = raw.trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Math.round(Number(s));
  const colon = s.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  if (colon) return Number(colon[1] ?? 0) * 3600 + Number(colon[2]) * 60 + Number(colon[3]);
  const m = s.match(/^(?:(\d+)\s*시간)?\s*(?:(\d+)\s*분)?\s*(?:(\d+)\s*초)?$/);
  return m && (m[1] || m[2] || m[3]) ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : null;
}
const ABSENT = /미응시|결시|불참|아니|^x$|^n$/i;
const parseGrade = (raw: string) => /^[1-9]$/.test(raw.trim()) ? Number(raw.trim()) : null;

export type Status = '정상' | '확인 필요' | '오류';
export interface Checked { status: Status; sid: string | null; issues: Record<string, string> }
/** 번호를 못 읽으면 오류(학생을 정할 수 없음), 다른 칸을 못 읽으면 확인 필요(설계서 확인 필요 D 기본값). */
export function checkRow(kind: ReadyKind, c: Cells, classId = '', missing: string[] = []): Checked {
  const issues: Record<string, string> = {}, label = (k: string) => FIELDS[kind].find(f => f.key === k)!.label;
  const sid = parseId(c.id ?? '', classId);
  if (!sid) issues.id = '번호를 읽지 못했어요';
  const absent = kind === 'airo-student' && ABSENT.test((c.taken ?? '').trim());
  for (const k of REQUIRED[kind]) if (!absent && !(c[k] ?? '').trim()) issues[k] = missing.includes(k) ? `${label(k)} 칸을 찾지 못했어요` : `${label(k)} 칸을 읽지 못했어요`;
  if (kind === 'airo-student') {
    if ((c.rate ?? '').trim() && parseRate(c.rate) === null) issues.rate = '정답률 형식을 읽지 못했어요';
    if ((c.time ?? '').trim() && parseTime(c.time) === null) issues.time = '풀이시간 형식을 읽지 못했어요';
  } else for (const g of GRADE_FIELDS) if ((c[g] ?? '').trim() && parseGrade(c[g]) === null) issues[g] = '1~9 등급이 아니에요';
  return { status: !sid ? '오류' : Object.keys(issues).length ? '확인 필요' : '정상', sid, issues };
}

// ── 반영 ──
export interface AssessmentInfo extends Info { unit: string; area: Area; date: string; round: number }
/** 확인 필요 줄은 읽은 값만, 오류 줄은 빼고 반영한다. 같은 학생·차수가 이미 있으면 새 줄로 바꾼다. */
export function toAssessment(id: string, info: AssessmentInfo, rows: Cells[], classId: string, base?: Assessment): Assessment {
  const fresh = rows.flatMap(c => {
    const sid = parseId(c.id ?? '', classId);
    if (!sid) return [];
    const rate = parseRate(c.rate ?? ''), seconds = parseTime(c.time ?? '');
    const absent = ABSENT.test((c.taken ?? '').trim()) || (rate === null && seconds === null);
    return [{ studentId: sid, round: info.round, rate, seconds, level: (c.level ?? '').trim() || null, absent }];
  });
  const keep = (base?.rows ?? []).filter(r => !fresh.some(f => f.studentId === r.studentId && f.round === r.round));
  return { ...base, id, name: info.name, subject: info.subject, classId: info.classId, area: info.area, unit: info.unit || info.name, date: info.date, questions: base?.questions ?? 0, rows: [...keep, ...fresh] };
}
export function toMocks(exam: string, rows: Cells[], classId: string): Mock[] {
  return rows.flatMap(c => {
    const sid = parseId(c.id ?? '', classId);
    if (!sid) return [];
    const grades: MockGrades = {};
    for (const g of GRADE_FIELDS) { const v = parseGrade(c[g] ?? ''); if (v !== null) grades[g] = v; }
    return [{ id: `${sid}|${exam}`, studentId: sid, exam, grades }];
  });
}
/** 새 학생은 더하고, 이름이 비었거나 가린 이름(*)이면 있던 이름을 덮지 않는다. */
export function mergeStudents(students: Student[], rows: Cells[], classId: string): Student[] {
  const out = new Map(students.map(s => [s.id, s]));
  for (const c of rows) {
    const sid = parseId(c.id ?? '', classId), name = (c.name ?? '').trim();
    if (!sid) continue;
    const had = out.get(sid);
    if (!had) out.set(sid, { id: sid, name });
    else if (name && !name.includes('*') && name !== had.name) out.set(sid, { ...had, name });
  }
  return [...out.values()];
}

// ── 고치기: 저장한 자료를 검토 표 칸으로 되돌린다 ──
const fmtTime = (s: number | null) => s === null ? '' : `${Math.floor(s / 60)}분 ${s % 60}초`;
export function cellsOfAssessment(a: Assessment, students: Student[]): Cells[] {
  return a.rows.map(r => ({ id: r.studentId, name: students.find(s => s.id === r.studentId)?.name ?? '', rate: r.rate === null ? '' : String(r.rate), level: r.level ?? '', time: fmtTime(r.seconds), taken: r.absent ? '미응시' : '응시' }));
}
export function cellsOfMocks(mocks: Mock[], students: Student[]): Cells[] {
  return mocks.map(m => ({ id: m.studentId, name: students.find(s => s.id === m.studentId)?.name ?? '', ...Object.fromEntries(GRADE_FIELDS.map(g => [g, m.grades[g] === undefined ? '' : String(m.grades[g])])) }));
}
