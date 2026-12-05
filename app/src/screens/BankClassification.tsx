import { useId, useState } from 'react';
import type { BankItem } from '../domain/types';
import { curriculum, groupForCourse, subjectGroups, type SubjectGroup } from '../domain/curriculum';
import { useData } from '../store/session';

export type Classification = Pick<BankItem, 'grade' | 'semester' | 'subject' | 'unit'>;
// 수업에서 자유롭게 고칠 수 있는 시작 예시. 학교의 학년·학기별 편성은 교사가 지정한다.
const exampleUnits: Record<string, string[]> = {
  국어: ['독서', '문학'], 수학: ['수열', '함수의 극한'], 영어: ['읽기', '쓰기'],
  '물질과 에너지': ['반응 엔탈피', '물질의 상태'],
};

export function BankClassification({ initial, apply, batch = false }: {
  initial?: Classification; apply?: (v: Classification) => Promise<boolean>; batch?: boolean;
}) {
  const data = useData(), id = useId();
  const [grade, setGrade] = useState(initial?.grade ?? ''), [semester, setSemester] = useState(initial?.semester ?? '');
  const [subject, setSubject] = useState(initial?.subject ?? ''), [unit, setUnit] = useState(initial?.unit ?? '');
  const [group, setGroup] = useState<SubjectGroup | '' | '직접 입력'>(() =>
    groupForCourse(initial?.subject) ?? (initial?.subject ? '직접 입력' : ''));
  const [saving, setSaving] = useState(false), [saved, setSaved] = useState(false);
  const matches = (value: string | undefined, selected: string) => !selected || !value || value === selected;
  const bank = data.bank.filter(b => matches(b.grade, grade) && matches(b.semester, semester));
  const assessments = data.assessments.filter(a => matches(a.classId.split('-')[0], grade));
  const options = (names: (string | undefined)[]) => [...new Set(names.filter((s): s is string => !!s))].sort((a, b) => a.localeCompare(b, 'ko'));
  const subjectOptions = options([...bank.map(b => b.subject), ...assessments.map(a => a.subject)]);
  const hasSubject = (record: { subject?: string }) => !subject.trim() || record.subject === subject.trim();
  const unitOptions = options([...(exampleUnits[subject.trim()] ?? []), ...bank.filter(hasSubject).map(b => b.unit),
    ...assessments.filter(hasSubject).map(a => a.unit)]);
  const submit = async () => {
    if (!apply) return;
    setSaving(true);
    try { setSaved(await apply({ grade: grade || undefined, semester: semester || undefined, subject: subject.trim() || undefined, unit: unit.trim() })); }
    finally { setSaving(false); }
  };
  return <fieldset className="bank-classification" disabled={saving} onChange={() => setSaved(false)}>
    <legend>{batch ? '선택한 문항 분류' : '수업 분류'}</legend>
    <div className="bank-term">
      <label>학년<select className="input" name="grade" value={grade} onChange={e => setGrade(e.target.value)}><option value="">학년 선택</option>{['1','2','3'].map(g => <option value={g} key={g}>고등 {g}학년</option>)}</select></label>
      <label>학기<select className="input" name="semester" value={semester} onChange={e => setSemester(e.target.value)}><option value="">학기 선택</option>{['1','2'].map(t => <option value={t} key={t}>{t}학기</option>)}</select></label>
    </div>
    <label>교과군<select className="input" value={group} onChange={e => {
      setGroup(e.target.value as typeof group); setSubject(''); setUnit('');
    }}>
      <option value="">교과군 선택</option>
      {subjectGroups.map(g => <option key={g} value={g}>{g === '사회' ? '사회 (역사·도덕 포함)' : g}</option>)}
      <option>직접 입력</option>
    </select></label>
    {group === '직접 입력' ? <label>과목<input className="input" list={id + '-subjects'} name="subject" value={subject} placeholder="학교 개설 과목명" onChange={e => setSubject(e.target.value)} />
      <datalist id={id + '-subjects'}>{subjectOptions.map(s => <option key={s} value={s} />)}</datalist></label>
      : <label>과목<select className="input" disabled={!group} name="subject" value={subject} onChange={e => { setSubject(e.target.value); setUnit(''); }}>
        <option value="">{group ? '과목 선택' : '교과군을 먼저 선택하세요'}</option>
        {group && Object.entries(curriculum[group]).map(([category, courses]) => <optgroup label={category} key={category}>
          {courses.map(course => <option key={course}>{course}</option>)}
        </optgroup>)}
      </select></label>}
    <label>단원<input className="input" list={id + '-units'} name="unit" value={unit} placeholder="단원 선택 또는 직접 입력" onChange={e => setUnit(e.target.value)} /></label>
    <datalist id={id + '-units'}>{unitOptions.map(u => <option key={u} value={u} />)}</datalist>
    {apply && <div className="row"><button className="btn" disabled={!unit.trim() || (!!group && !subject.trim()) || saving} onClick={() => void submit()}>{batch ? '선택 문항에 적용' : '분류 저장'}</button>{saved && <span className="caption" role="status">저장했어요</span>}</div>}
  </fieldset>;
}
