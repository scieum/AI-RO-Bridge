import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { classStats, isAbsent, latestRound, LOW_RATE, signalsOf } from '../domain/signals';
import { assessmentClasses, assessmentsForClass } from '../domain/unitDiagnosis';
import { byStudentId, classOf, type AssessmentRow } from '../domain/types';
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
  // PRD 성공 지표 '상담 후 처방 기록 비율'. 상담 자체는 기록하지 않아 먼저 볼 학생을 상담 대상으로 센다.
  const rxStudents = new Set(rx.map(p => p.studentId));
  const rxDone = flagged.filter(f => rxStudents.has(f.row.studentId)).length;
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
            <div className="focus-head"><div><h2>먼저 볼 학생 <strong>{flagged.length}명</strong></h2>
              {flagged.length > 0 && <small className="muted">이 중 올해 처방 기록 {rxDone}/{flagged.length}명 · {Math.round(rxDone / flagged.length * 100)}%</small>}</div>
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
          {current && <ClassCharts rows={current.rows} flagged={flagged.filter(f => !f.reasons.includes('미응시')).length} avg={stats?.avgRate} />}
        </div>
        {rx.some(p => !p.recheckAssessmentId) && <Section>
          <div className="row between" style={{ gap: 24 }}>
            <div>
              <h2 className="h3">다음 평가 뒤 재진단</h2>
              <p className="desc body-sm">{rx.length ? '처방한 단원은 다음 강원아이로 평가 결과를 넣으면 진단에서 다시 봐요' : '상담에서 처방을 남기면 여기서 다음 평가와 이어져요'}</p>
            </div>
            <p className="row" style={{ alignItems: 'baseline' }}><span className="h3">{rx.filter(p => !p.recheckAssessmentId).length}건</span><span className="body-sm">재진단 전 처방</span></p>
            <button className="btn" style={{ width: 200 }} onClick={() => nav('/input')}>다음 평가 결과 넣기 →</button>
          </div>
        </Section>}
      </>}
    </main>
  );
}

/** 학급 한눈에: 사람 수만 센다(N1). 색만으로 뜻을 전하지 않게 범례·막대 위에 수를 함께 쓴다. */
function ClassCharts({ rows, flagged, avg }: { rows: AssessmentRow[]; flagged: number; avg?: number }) {
  const absent = rows.filter(r => isAbsent(r)).length, taken = rows.length - absent;
  const parts = [
    { label: '신호 없음', n: taken - flagged, color: '#215d9b' },
    { label: '신호 있음', n: flagged, color: '#f8dce5' },
    { label: '미응시', n: absent, color: '#adadad' },
  ];
  const R = 52, C = 2 * Math.PI * R, total = rows.length || 1;
  let at = 0;
  const bands = [0, 20, 40, 60, 80].map(lo => ({ lo, hi: lo === 80 ? 100 : lo + 19,
    n: rows.filter(r => !isAbsent(r) && r.rate != null && r.rate >= lo && (lo === 80 ? r.rate <= 100 : r.rate < lo + 20)).length }));
  const max = Math.max(1, ...bands.map(b => b.n));
  return <section className="home-charts" aria-label="학급 한눈에">
    <h2>학급 한눈에</h2>
    <div className="chart-block">
      <h3>응시·신호 <small>결과 있는 학생 {rows.length}명</small></h3>
      <div className="donut-row">
        <svg viewBox="0 0 140 140" width="140" height="140" role="img" aria-label={parts.map(p => `${p.label} ${p.n}명`).join(', ')}>
          <circle cx="70" cy="70" r={R} fill="none" stroke="var(--hairline-soft)" strokeWidth="18" />
          {parts.map(p => { const len = p.n / total * C, gap = p.n && p.n < total ? 2 : 0;
            const el = p.n ? <circle key={p.label} cx="70" cy="70" r={R} fill="none" stroke={p.color} strokeWidth="18"
              strokeDasharray={`${Math.max(0, len - gap)} ${C}`} strokeDashoffset={-at} transform="rotate(-90 70 70)"><title>{`${p.label} ${p.n}명`}</title></circle> : null;
            at += len; return el; })}
          <text x="70" y="68" textAnchor="middle" className="donut-num">{taken}</text>
          <text x="70" y="88" textAnchor="middle" className="donut-cap">응시</text>
        </svg>
        <ul className="chart-legend">{parts.map(p => <li key={p.label}><i style={{ background: p.color }} />{p.label}<b>{p.n}명</b></li>)}</ul>
      </div>
    </div>
    <div className="chart-block">
      <h3>정답률 분포 <small>{avg != null && !Number.isNaN(avg) ? `평균 ${Math.round(avg)}%` : ''}</small></h3>
      <div className="bars" role="img" aria-label={bands.map(b => `${b.lo}~${b.hi}% ${b.n}명`).join(', ')}>
        {bands.map(b => <div key={b.lo} className="bar-col" title={`${b.lo}~${b.hi}% · ${b.n}명`}>
          <span className="bar-n">{b.n}</span>
          <span className="bar" data-low={b.lo < LOW_RATE || undefined} style={{ height: `${b.n / max * 100}%` }} />
          <span className="bar-x">{b.lo}%~</span>
        </div>)}
      </div>
      <p className="chart-note"><i className="low" />{LOW_RATE}% 미만 구간 · 막대 위 숫자는 학생 수</p>
    </div>
  </section>;
}
