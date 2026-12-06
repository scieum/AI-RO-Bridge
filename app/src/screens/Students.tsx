import { Link } from 'react-router-dom';
import { byStudentId, classOf } from '../domain/types';
import { maskName } from '../domain/backup';
import { assessmentClasses } from '../domain/unitDiagnosis';
import { useData, useSetting } from '../store/session';
import { MaskTag, useMask } from '../ui';

const DESC = '반을 고르고 상담할 학생 이름을 눌러요';

export function Students() {
  const data = useData(), [mask] = useMask();
  // 반 목록: 강원아이로 평가나 모의고사(등급표를 넣으면 students에 들어감)가 있는 반
  const classes = assessmentClasses(data);
  const [lastClass, setLastClass] = useSetting<string | null>('lastClass', null);
  const cls = lastClass && classes.includes(lastClass) ? lastClass : classes[0];
  const students = data.students.filter(s => classOf(s.id) === cls).sort((a,b) => byStudentId(a.id,b.id));
  const gapLink = cls && <Link className="link blue" to={'/minimum?class=' + encodeURIComponent(cls)}>학급 수능최저 차이 보기 →</Link>;
  return <main className="band panel students-band"><div className="wrap students-layout">
    <aside className="students-side">
      <p className="eyebrow">01 Students</p>
      <h1 className="h1">학생 상담</h1>
      <p className="desc muted desktop-only">{DESC}</p>
      <div className="students-filter">
        <label>학년·반<select className="input" disabled={!classes.length} value={cls ?? ''} onChange={e => setLastClass(e.target.value)}>
          {!classes.length && <option value="">학급 없음</option>}
          {classes.map(c => <option value={c} key={c}>{c.replace('-', '학년 ')}반</option>)}
        </select></label>
        <p className="caption muted desktop-only">강원아이로 평가나 모의고사 자료가 있는 반이 보여요</p>
        <div className="row"><MaskTag /><span className="caption muted desktop-only">{mask ? '학생 이름은 가린 형식으로 보여요' : '학생 이름이 그대로 보여요'}</span></div>
      </div>
      {gapLink && <p className="desktop-only students-link">{gapLink}</p>}
    </aside>
    <section className="students-card">
      <p className="eyebrow">02 Roster</p>
      <div className="row between"><h2 className="h3">학생 목록 · {students.length}명</h2><span className="caption muted desktop-only">학번 순</span></div>
      <p className="desc muted mobile-only">{DESC}</p>
      {students.length ? <ul className="counsel-roster">{students.map(s => <li key={s.id}>
        <Link to={'/student/' + encodeURIComponent(s.id) + '?from=students'}><span>{s.id}</span><strong>{mask ? maskName(s.name) : s.name}</strong><span aria-hidden="true">›</span></Link>
      </li>)}</ul> : <p className="students-empty">학급 자료를 넣으면 상담할 학생이 여기에 표시돼요. <Link to="/input">자료 넣기</Link></p>}
      {gapLink && <p className="mobile-only">{gapLink}</p>}
    </section>
  </div></main>;
}
