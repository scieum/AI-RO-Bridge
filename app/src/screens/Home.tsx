import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
  const since = schoolYearStart();
  const rx = data.prescriptions.filter(p => inClass.has(p.studentId) && p.date >= since);
  const q = (extra = '') => `?class=${cls}${extra}`;

  return (
    <main className="class-home">
      <header className="home-head"><div className="wrap">
        <div className="home-heading"><div><h1>학급 진단</h1>
          <p>{cls ? cls.replace('-', '학년 ') + '반 · 학생 ' + students.length + '명' : '첫 학급 자료를 넣어 시작하세요'}</p></div>
        </div>
        {!empty && <div className="home-filters">
          <label htmlFor="pick-class">학년·반<select id="pick-class" className="input" value={cls ?? ''} onChange={e => { setLastClass(e.target.value); setPickedAssessment(null); }}>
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
            <div className="focus-head"><div><h2>먼저 볼 학생 <strong>{flagged.length}명</strong></h2></div>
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
