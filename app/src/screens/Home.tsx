import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { examsByRecent } from '../domain/minimum';
import { classStats, latestRound, signalsOf } from '../domain/signals';
import { assessmentClasses, assessmentsForClass } from '../domain/unitDiagnosis';
import { byStudentId, classOf } from '../domain/types';
import { useData, useSetting } from '../store/session';
import { MaskTag, Section, useMask } from '../ui';
import { maskName } from '../domain/backup';

/** 처음 화면 — runs/2026-12-04-처음화면/plan/02-spec.md. 카드 숫자는 사람 수·건수·문항 수 같은 사실만(N1). */

/** 이번 학년도: 3월 1일부터(처음 화면 확인 필요 G 기본값). */
export const schoolYearStart = (now = new Date()) => `${now.getMonth() >= 2 ? now.getFullYear() : now.getFullYear() - 1}-03-01`;

export function Home({ onData }: { onData: () => void }) {
  const data = useData(), nav = useNavigate();
  const [mask] = useMask();
  const [lastClass, setLastClass] = useSetting<string | null>('lastClass', null);
  const [pickedAssessment, setPickedAssessment] = useState<string | null>(null);
  const [studentId, setStudentId] = useState('');
  const studentSelect = useRef<HTMLSelectElement>(null);

  const classes = assessmentClasses(data);
  const empty = !data.students.length && !data.assessments.length && !data.mocks.length;
  const cls = lastClass && classes.includes(lastClass) ? lastClass : classes[0];
  const moved = lastClass && cls && lastClass !== cls ? lastClass : null;
  const assessments = assessmentsForClass(data.assessments, cls);
  const assessment = assessments.find(a => a.id === pickedAssessment) ?? assessments[0];
  const students = data.students.filter(s => classOf(s.id) === cls).sort((a, b) => byStudentId(a.id, b.id));
  const inClass = new Set(students.map(s => s.id));
  const current = assessment && latestRound(assessment);
  const stats = current && classStats(current);
  const flagged = current ? current.rows.flatMap(row => {
    const signal = signalsOf(current, row, stats);
    const reasons = [signal.low && '낮음', signal.rushed && '서두름 의심', signal.absent && '미응시'].filter(Boolean);
    return reasons.length ? [{ row, reasons }] : [];
  }).sort((a, b) => byStudentId(a.row.studentId, b.row.studentId)) : [];
  const isSample = assessment?.sample || assessment?.name.endsWith('(샘플)');
  const mocks = data.mocks.filter(m => inClass.has(m.studentId));
  const exam = examsByRecent(mocks.map(m => m.exam))[0];
  const targeted = new Set(data.targets.filter(t => inClass.has(t.studentId)).map(t => t.studentId)).size;
  const since = schoolYearStart();
  const rx = data.prescriptions.filter(p => inClass.has(p.studentId) && p.date >= since);
  const reviewNeeded = data.bank.filter(b => b.status === '검토 필요').length;
  const q = (extra = '') => `?class=${cls}${extra}`;

  const openStudent = () => {
    if (studentId) return nav(`/student/${studentId}`);
    const el = studentSelect.current; // 학생을 고르지 않고 누르면 목록을 펼친다(버튼을 흐리게 하지 않음)
    el?.focus(); try { el?.showPicker(); } catch { /* showPicker가 없는 브라우저는 포커스만 */ }
  };

  return (
    <main className="class-home">
      <header className="home-head"><div className="wrap">
        <div className="home-heading"><div><h1>학급 현황</h1>
          <p>{cls ? cls.replace('-', '학년 ') + '반 · 학생 ' + students.length + '명' : '첫 학급 자료를 넣어 시작하세요'}</p></div>
          {!empty && <button className="btn" onClick={() => nav('/input')}>자료 넣기</button>}
        </div>
        {!empty && <div className="home-filters">
          <label htmlFor="pick-class">학년·반<select id="pick-class" className="input" value={cls ?? ''} onChange={e => { setLastClass(e.target.value); setPickedAssessment(null); setStudentId(''); }}>
            {classes.map(c => <option key={c} value={c}>{c.replace('-', '학년 ')}반</option>)}</select></label>
          <label htmlFor="pick-assessment">진단할 평가<select id="pick-assessment" className="input" value={assessment?.id ?? ''} disabled={!assessments.length} onChange={e => setPickedAssessment(e.target.value)}>
            {assessments.length ? assessments.map(a => <option key={a.id} value={a.id}>{a.name}</option>) : <option value="">평가 없음</option>}</select></label>
          <div className="home-meta">{assessment && <><span>{isSample ? '샘플 평가' : '강원아이로 평가'}</span><time dateTime={assessment.date}>{assessment.date}</time></>}<MaskTag /></div>
        </div>}
        {moved && <p className="caption muted">마지막으로 본 {moved} 자료가 없어 {cls}을 열었어요</p>}
      </div></header>
      {empty ? (
        <Section tone="panel">
          <div className="card stack" style={{ maxWidth: 560 }}>
            <h2 className="h3">아직 넣은 자료가 없어요</h2>
            <p className="desc">강원아이로 학생별 결과나 모의고사 등급표를 붙여넣으면 시작할 수 있어요</p>
            <button className="btn primary block" onClick={() => nav('/input')}>자료 넣기</button>
            <button className="link" onClick={onData}>샘플 자료로 둘러보기</button>
          </div>
        </Section>
      ) : <>
        <div className="wrap home-work">
          <section className="home-focus">
            <div className="focus-head"><div><p className="home-kicker">학급 진단</p><h2>먼저 볼 학생 <strong>{flagged.length}명</strong></h2></div>
              {assessment && <button className="btn primary" onClick={() => nav('/diagnosis' + q('&assessment=' + encodeURIComponent(assessment.id)))}>진단 보기 →</button>}
            </div>
            {flagged.length > 0 ? <ul className="home-roster">{flagged.slice(0, 4).map(({ row, reasons }) => {
              const name = students.find(s => s.id === row.studentId)?.name;
              return <li key={row.studentId}><button onClick={() => nav('/student/' + encodeURIComponent(row.studentId))}>
                <span className="roster-person"><b>{name ? (mask ? maskName(name) : name) : row.studentId}</b>{name && <small>{row.studentId}</small>}</span>
                <span className="roster-reasons">{reasons.map(reason => <span key={String(reason)} className="tag sig" data-sig={reason}>{reason}</span>)}</span>
                <span className="roster-rate">{!row.absent && row.rate != null ? row.rate + '%' : '—'}</span><span aria-hidden="true">›</span>
              </button></li>;
            })}</ul> : <p className="home-none">{assessment ? '이 평가에서 진단 신호가 있는 학생이 없어요.' : '평가를 넣으면 먼저 살펴볼 학생을 확인할 수 있어요.'}</p>}
            <div className="home-foot"><small>{flagged.length > 4 ? '학번순 4명 표시 · 전체 ' + flagged.length + '명' : '선택한 평가의 최근 차수 기준'}</small>
              {assessment && <button className="link blue" onClick={() => nav('/standards' + q('&assessment=' + encodeURIComponent(assessment.id)))}>단원·난이도 진단 ›</button>}</div>
          </section>
          <section className="home-actions"><h2>상담 준비</h2>
            <div className="home-task"><div><h3>수능최저 차이</h3><p>{exam ? exam + ' · 목표 전형 입력 ' + targeted + '명' : '모의고사 등급표를 넣어 시작하세요'}</p>
              {targeted > 0 && <small>교사 입력·미검수</small>}</div><button className="btn" onClick={() => nav(exam ? '/minimum' + q() : '/input?kind=mock')}>{exam ? '차이 보기' : '등급표 넣기'}</button></div>
            <div className="home-task"><div><h3>학생 상담</h3><select aria-label="상담할 학생" ref={studentSelect} className="input" value={studentId} disabled={!students.length} onChange={e => setStudentId(e.target.value)}>
              <option value="">{students.length ? '학생 고르기' : '학생 없음'}</option>{students.map(s => <option key={s.id} value={s.id}>{mask ? maskName(s.name) : s.name} · {s.id}</option>)}</select></div>
              <button className="btn" onClick={students.length ? openStudent : () => nav('/input')}>{students.length ? '학생 보기' : '자료 넣기'}</button></div>
            <div className="home-task"><div><h3>처방 학습지</h3><p>{data.bank.length ? '문항 은행 ' + data.bank.length + '문항 · 검토 필요 ' + reviewNeeded + '문항' : 'PDF를 올려 처방 단원에 쓸 문항을 준비해요'}</p></div>
              <button className="btn" onClick={() => nav('/bank')}>{data.bank.length ? '문항 보기' : '파일 올리기'}</button></div>
          </section>
        </div>
        {rx.some(p => !p.recheckAssessmentId) && <Section>
          <div className="row between" style={{ gap: 24 }}>
            <div>
              <h2 className="h3">다음 평가 뒤 재진단</h2>
              <p className="desc body-sm">{rx.length ? '처방한 단원은 다음 강원아이로 평가 결과를 넣으면 진단에서 다시 봐요' : '상담에서 처방을 남기면 여기서 다음 평가와 이어져요'}</p>
            </div>
            <p className="row" style={{ alignItems: 'baseline' }}><span className="h3">{rx.filter(p => !p.recheckAssessmentId).length}건</span><span className="body-sm">재진단 전 처방</span></p>
            <button className="btn" style={{ width: 200 }} onClick={() => nav('/input')}>다음 평가 결과 넣기</button>
          </div>
        </Section>}
      </>}
    </main>
  );
}
