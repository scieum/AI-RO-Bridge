import { Link } from 'react-router-dom';
import { byStudentId, classOf } from '../domain/types';
import { maskName } from '../domain/backup';
import { assessmentClasses } from '../domain/unitDiagnosis';
import { useData, useSetting } from '../store/session';
import { MaskTag, useMask } from '../ui';

export function Students() {
  const data = useData(), [mask] = useMask();
  const classes = assessmentClasses(data);
  const [lastClass, setLastClass] = useSetting<string | null>('lastClass', null);
  const cls = lastClass && classes.includes(lastClass) ? lastClass : classes[0];
  const students = data.students.filter(s => classOf(s.id) === cls).sort((a,b) => byStudentId(a.id,b.id));
  return <main>
    <header className="home-head"><div className="wrap">
      <h1 className="h1">학생 상담</h1>
      <div className="home-filters">
        <label>학년·반<select className="input" disabled={!classes.length} value={cls ?? ''} onChange={e => setLastClass(e.target.value)}>
          {!classes.length && <option value="">학급 없음</option>}
          {classes.map(c => <option value={c} key={c}>{c.replace('-', '학년 ')}반</option>)}
        </select></label>
        <MaskTag />
      </div>
    </div></header>
    <section className="band"><div className="wrap">
      <div className="row"><h2 className="h3">학생 목록 · {students.length}명</h2>
        {cls && <Link className="link blue" to={'/minimum?class=' + encodeURIComponent(cls)}>학급 수능최저 차이 보기 →</Link>}
      </div>
      {students.length ? <ul className="counsel-roster">{students.map(s => <li key={s.id}>
        <Link to={'/student/' + encodeURIComponent(s.id) + '?from=students'}><span>{s.id}</span><strong>{mask ? maskName(s.name) : s.name}</strong><span aria-hidden="true">›</span></Link>
      </li>)}</ul> : <p>학급 자료를 넣으면 상담할 학생이 여기에 표시돼요. <Link to="/input">자료 넣기</Link></p>}
    </div></section>
  </main>;
}
