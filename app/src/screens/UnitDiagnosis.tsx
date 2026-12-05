import { Link, useSearchParams } from 'react-router-dom';
import { byStudentId, DIFFICULTIES, type AssessmentRow, type Student } from '../domain/types';
import { assessmentClasses, roundMean, unitResults, validRate } from '../domain/unitDiagnosis';
import { useData, useSetting } from '../store/session';
import { AiroTag, MaskTag, Name } from '../ui';

type Result = ReturnType<typeof unitResults>[number];

function rateText(value: number | null | undefined) {
  if (value == null) return '미확인';
  return validRate(value) ? value + '%' : '확인 필요';
}

function studentRate(row?: AssessmentRow) {
  if (!row) return '기록 없음';
  return row.absent ? '미응시' : rateText(row.rate);
}

function Difficulty({ result, rounds, students }: { result: Result; rounds: number[]; students: Map<string, Student> }) {
  const records = result.difficulty.filter(row => rounds.includes(row.round));
  const targets = new Map(records.map(({ target }) => [target.kind + '/' + target.id, target]));
  return <section className="card stack">
    <p className="eyebrow">RESULT / DIFFICULTY</p><h2 className="h3">난이도별 정답률</h2>
    <p className="caption muted">{result.assessment.name} · {rounds.map(n => n + '차').join(' · ')}</p>
    {!records.length && <div><p>아직 난이도별 결과가 없어요</p><p className="caption muted">강원아이로 문제 유형별 분석의 복사 양식을 확인하고 있어요</p></div>}
    {[...targets].map(([key, target]) => <div key={key} className="unit-scroll"><table className="first">
      <caption>{target.kind === 'class' ? target.id + ' 학급' : <><Name student={students.get(target.id)} /> {target.id}</>} · 문제 유형별 분석</caption>
      <thead><tr><th>난이도</th>{rounds.map(n => <th key={n}>{n}차</th>)}</tr></thead>
      <tbody>{DIFFICULTIES.map(level => <tr key={level}><th scope="row">{level}</th>{rounds.map(n => {
        const record = records.find(r => r.round === n && r.target.id === target.id && r.target.kind === target.kind);
        return <td key={n}>{record ? rateText(record.rates[level]) : '기록 없음'}</td>;
      })}</tr>)}</tbody>
    </table></div>)}
  </section>;
}

export function UnitDiagnosis() {
  const data = useData(), [params, setParams] = useSearchParams();
  const [lastClass, setLastClass] = useSetting<string | null>('lastClass', null);
  const classes = assessmentClasses(data);
  const wanted = params.get('class') ?? lastClass;
  const cls = wanted && classes.includes(wanted) ? wanted : classes[0] ?? '';
  const results = unitResults(data.assessments, cls);
  const requested = params.get('assessment');
  const preferred = results.find(r => r.assessment.id === requested) ?? results[0];
  const available = [...new Set(results.flatMap(r => r.rounds))].sort((a, b) => a - b);
  const canCompare = results.some(r => r.rounds.length > 1);
  const roundParam = params.get('round');
  const compare = roundParam === 'all' && canCompare;
  const round = available.includes(Number(roundParam)) ? Number(roundParam) : preferred?.rounds.at(-1) ?? available.at(-1) ?? 1;
  const visible = results.filter(r => compare ? r.rounds.length > 1 : !r.rounds.length || r.rounds.includes(round));
  const picked = visible.find(r => r.assessment.id === requested) ?? visible[0];
  const rounds = compare && picked ? picked.rounds : [round];
  const studentMap = new Map(data.students.map(s => [s.id, s]));
  const rows = picked?.rows.filter(r => rounds.includes(r.round)) ?? [];
  const ids = [...new Set(rows.map(r => r.studentId))].sort(byStudentId);
  const selectedParams = new URLSearchParams(params);
  selectedParams.set('class', cls);
  selectedParams.set('round', compare ? 'all' : String(round));
  if (picked) selectedParams.set('assessment', picked.assessment.id);
  function change(values: Record<string, string>) {
    const next = new URLSearchParams(selectedParams);
    for (const [k, v] of Object.entries(values)) { if (v) next.set(k, v); else next.delete(k); }
    setParams(next, { replace: true });
  }
  const fromDiagnosis = params.get('from') === 'diag';
  const back = new URLSearchParams({ class: cls, assessment: picked?.assessment.id ?? '' });
  return <main className="unit-screen"><section className="band tint"><div className="wrap stack">
    <Link className="link" to={fromDiagnosis ? '/diagnosis?' + back : '/home'}>{fromDiagnosis ? '← 진단' : '← 처음 화면'}</Link>
    <p className="eyebrow">01 DIAGNOSIS</p><h1 className="h1">단원·난이도 진단</h1>
    <p className="desc">단원별 학급 평균을 비교하고 평가를 골라 학생별 결과를 확인해요</p>
    <div className="row"><AiroTag /><MaskTag /></div>
  </div></section>
  {data.assessments.length > 0 && <section className="band rule"><div className="wrap row">
    <label className="row label">학년-반 <select className="input" value={cls} onChange={e => {
      setLastClass(e.target.value); change({ class: e.target.value, assessment: '', round: '' });
    }}>{classes.map(c => <option key={c}>{c}</option>)}</select></label>
    <div className="seg" aria-label="차수" role="group">{available.map(n => <button key={n} aria-pressed={!compare && n === round} onClick={() => change({ round: String(n) })}>{n}차</button>)}
      <button disabled={!canCompare} aria-pressed={compare} onClick={() => change({ round: 'all' })}>나란히</button></div>
  </div></section>}
  <section className="band panel"><div className="wrap">
    {!picked ? <div className="card stack"><h2 className="h3">{data.assessments.length ? '이 조건에 맞는 평가가 없어요' : '진단할 평가가 없어요'}</h2>
      {data.assessments.length ? <p>학년-반이나 차수를 바꿔 보세요</p> : <Link className="btn" to="/input">자료 넣기</Link>}</div> :
      <div className="counsel-grid"><section className="card stack"><p className="eyebrow">02 UNITS</p><h2 className="h3">단원별 학급 평균</h2>
        {requested && !visible.some(r => r.assessment.id === requested) && <p role="status" className="caption">선택한 평가가 없어 이 조건의 다른 평가를 표시해요</p>}
        {visible.map(r => <button className="pick unit-pick" key={r.assessment.id} aria-pressed={r === picked}
          onClick={() => change({ assessment: r.assessment.id })}><span className="row between"><strong>{r.assessment.unit || '단원 미입력'}</strong>{r === picked && <span className="tag">선택됨</span>}</span>
          <span className="caption muted">{r.assessment.name} · {r.assessment.date}</span>
          {(compare ? r.rounds : [round]).map(n => {
            const { count, mean } = roundMean(r.rows, n);
            return <span className="bar" key={n}><span className="caption">{n}차</span><span className="track"><span className="fill" style={{ width: (mean ?? 0) + '%' }} /></span>
              <strong>{mean === null ? '—' : Math.round(mean) + '%'}</strong><span className="caption">정답률 집계 {count}명</span></span>;
          })}</button>)}</section>
        <div className="stack"><Difficulty result={picked} rounds={rounds} students={studentMap} />
          <section className="card stack"><p className="eyebrow">RESULT / STUDENTS</p><h2 className="h3">학생별 단원 정답률</h2><p className="caption muted">{picked.assessment.name} · {cls}</p>
            {ids.length ? <div className="unit-scroll"><table className="first"><thead><tr><th>학생</th>{rounds.map(n => <th key={n}>{n}차</th>)}</tr></thead><tbody>
              {ids.map(id => <tr key={id}><td><Link className="link" to={'/student/' + encodeURIComponent(id) + '?' + new URLSearchParams({ from: 'std', selection: selectedParams.toString() })}>
                {studentMap.get(id)?.name && <Name student={studentMap.get(id)} />} {id} ›</Link></td>
                {rounds.map(n => <td key={n}>{studentRate(rows.find(r => r.studentId === id && r.round === n))}</td>)}</tr>)}
            </tbody></table></div> : <p>이 차수의 학생 기록이 없어요</p>}</section>
        </div></div>}
  </div></section></main>;
}
