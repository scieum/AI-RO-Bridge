import { useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { examsByRecent } from '../domain/minimum';
import { firstLook } from '../domain/signals';
import { byStudentId, classOf } from '../domain/types';
import { useData, useSetting } from '../store/session';
import { AiroTag, MaskTag, Section, Unchecked, useMask } from '../ui';
import { maskName } from '../domain/backup';

/** 처음 화면 — runs/2026-12-04-처음화면/plan/02-spec.md. 카드 숫자는 사람 수·건수·문항 수 같은 사실만(N1). */

/** 이번 학년도: 3월 1일부터(처음 화면 확인 필요 G 기본값). */
export const schoolYearStart = (now = new Date()) => `${now.getMonth() >= 2 ? now.getFullYear() : now.getFullYear() - 1}-03-01`;

function Card({ step, title, when, does, children, action }: { step: string; title: string; when: string; does: string; children: ReactNode; action: ReactNode }) {
  return (
    <div className="card">
      <p className="row" style={{ gap: 8 }}><span className="step">{step}</span><span className="h3">{title}</span></p>
      <p className="caption muted">{when}</p>
      <p className="body-sm">{does}</p>
      {children}
      <div className="push">{action}</div>
    </div>
  );
}
const Fact = ({ n, unit }: { n: number | string; unit: string }) => <p className="row" style={{ gap: 6, alignItems: 'baseline' }}><span className="h2">{n}</span><span className="body-sm">{unit}</span></p>;

export function Home({ onData }: { onData: () => void }) {
  const data = useData(), nav = useNavigate();
  const [mask] = useMask();
  const [lastClass, setLastClass] = useSetting<string | null>('lastClass', null);
  const [pickedAssessment, setPickedAssessment] = useState<string | null>(null);
  const [studentId, setStudentId] = useState('');
  const studentSelect = useRef<HTMLSelectElement>(null);

  const classes = [...new Set([...data.students.map(s => classOf(s.id)), ...data.assessments.map(a => a.classId)])].sort((a, b) => byStudentId(`${a}-0`, `${b}-0`));
  const empty = !data.students.length && !data.assessments.length && !data.mocks.length;
  const cls = lastClass && classes.includes(lastClass) ? lastClass : classes[0];
  const moved = lastClass && cls && lastClass !== cls ? lastClass : null;
  const assessments = data.assessments.filter(a => a.classId === cls).sort((a, b) => b.date.localeCompare(a.date));
  const assessment = assessments.find(a => a.id === pickedAssessment) ?? assessments[0];
  const students = data.students.filter(s => classOf(s.id) === cls).sort((a, b) => byStudentId(a.id, b.id));
  const inClass = new Set(students.map(s => s.id));
  const latest = data.assessments.reduce((m, a) => a.date > m ? a.date : m, '');

  const look = assessment && firstLook(assessment);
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
    <main>
      <Section tone="tint" eyebrow="01 HOME">
        <div className="row between">
          <div>
            <h1 className="h1">오늘 할 일</h1>
            <p className="desc">반과 평가를 고르고, 해야 할 일로 바로 들어가요</p>
          </div>
          {!empty && <button className="btn" style={{ width: 160 }} onClick={() => nav('/input')}>자료 넣기</button>}
        </div>
        <div className="row" style={{ marginTop: 16 }}>
          {latest && <><AiroTag /><span className="caption">평가 결과에서 가져옴 · 최근 평가일 {latest}</span></>}
          <span style={{ marginLeft: 'auto' }}><MaskTag /></span>
        </div>
      </Section>

      {empty ? (
        <Section tone="panel" eyebrow="02 START">
          <div className="card stack" style={{ maxWidth: 560 }}>
            <h2 className="h3">아직 넣은 자료가 없어요</h2>
            <p className="desc">강원아이로 학생별 결과나 모의고사 등급표를 붙여넣으면 시작할 수 있어요</p>
            <button className="btn primary block" onClick={() => nav('/input')}>자료 넣기</button>
            <button className="link" onClick={onData}>샘플 자료로 둘러보기</button>
            <p className="body-sm muted">01 진단 · 02 수능최저 차이 · 03 상담 · 04 학습지</p>
          </div>
        </Section>
      ) : <>
        <div className="band rule">
          <div className="wrap row" style={{ alignItems: 'flex-start' }}>
            <label className="sr-only" htmlFor="pick-class">학년-반</label>
            <select id="pick-class" className="input" style={{ width: 120 }} value={cls} onChange={e => { setLastClass(e.target.value); setPickedAssessment(null); setStudentId(''); }}>
              {classes.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <div className="grow" style={{ maxWidth: 360 }}>
              <label className="sr-only" htmlFor="pick-assessment">평가</label>
              <select id="pick-assessment" className="input" value={assessment?.id ?? ''} disabled={!assessments.length} onChange={e => setPickedAssessment(e.target.value)}>
                {assessments.length ? assessments.map(a => <option key={a.id} value={a.id}>평가 · {a.name}</option>) : <option value="">평가 없음</option>}
              </select>
              <p className="caption muted" style={{ marginTop: 4 }}>평가는 진단에만 적용돼요</p>
            </div>
          </div>
          {moved && <p className="wrap caption" style={{ marginTop: 4 }}>마지막으로 본 {moved} 자료가 없어 {cls}을 열었어요</p>}
        </div>

        <Section tone="panel" eyebrow="02 TODO" title="어디부터 할까요" desc="진단 → 분석 → 상담 → 콘텐츠 순서로 한 바퀴를 돌아요">
          <div className="todo">
            <Card step="01" title="진단" when="평가 직후" does="학급 분포와 먼저 볼 학생을 봐요"
              action={assessment ? <>
                <button className="btn block" onClick={() => nav(`/diagnosis${q(`&assessment=${assessment.id}`)}`)}>진단 보기</button>
                <button className="link" onClick={() => nav(`/standards${q(`&assessment=${assessment.id}`)}`)}>성취기준별로 보기</button>
              </> : <button className="btn block" onClick={() => nav('/input')}>자료 넣기</button>}>
              {look ? <>
                <Fact n={`${look.people}명`} unit="먼저 볼 학생" />
                <p className="body-sm">낮음 {look.low} · 서두름 의심 {look.rushed} · 미응시 {look.absent}</p>
                <p className="row"><AiroTag /><span className="caption">기준값은 진단 화면에 함께 보여요</span></p>
              </> : <p className="body-sm">이 반의 강원아이로 평가 결과가 없어요</p>}
            </Card>
            <Card step="02" title="수능최저 차이" when="모의고사 발표 후" does="근접 학생부터 모자란 등급을 봐요"
              action={exam ? <button className="btn block" onClick={() => nav(`/minimum${q()}`)}>수능최저 차이 보기</button>
                : <button className="btn block" onClick={() => nav('/input')}>자료 넣기</button>}>
              {exam ? <>
                <Fact n={`${targeted}명`} unit="목표 전형을 넣은 학생" />
                <p className="body-sm">등급표 · {exam} {mocks.filter(m => m.exam === exam).length}명</p>
                {!targeted && <p className="caption">목표 전형 기준을 넣으면 차이를 볼 수 있어요</p>}
              </> : <p className="body-sm">모의고사 등급표가 없어요</p>}
              <p><Unchecked /></p>
            </Card>
            <Card step="03" title="상담" when="상담 주간" does="학생 한 명의 자료를 모아 상담카드를 인쇄해요"
              action={students.length ? <button className="btn block" onClick={openStudent}>학생 화면 열기</button>
                : <button className="btn block" onClick={() => nav('/input')}>자료 넣기</button>}>
              <Fact n={`${rx.length}건`} unit="처방 기록" />
              <p className="caption">{cls} · 이번 학년도</p>
              <label className="sr-only" htmlFor="pick-student">학생</label>
              <select id="pick-student" ref={studentSelect} className="input" value={studentId} disabled={!students.length} onChange={e => setStudentId(e.target.value)}>
                <option value="">{students.length ? '학생 고르기' : '학생 없음'}</option>
                {students.map(s => <option key={s.id} value={s.id}>{mask ? maskName(s.name) : s.name} · {s.id}</option>)}
              </select>
            </Card>
            <Card step="04" title="학습지" when="처방 뒤" does="처방 단원 문항으로 A4 학습지를 만들어요"
              action={data.bank.length ? <button className="btn block" onClick={() => nav('/bank')}>문항 은행 열기</button>
                : <button className="btn block" onClick={() => nav('/bank')}>문항 파일 올리기</button>}>
              <Fact n={`${data.bank.length}문항`} unit="문항 은행" />
              {data.bank.length ? <p className="body-sm">검토 필요 {reviewNeeded}</p> : <p className="caption">가진 문항 파일을 올려 문항으로 나눠요</p>}
              <p className="caption muted">모든 반 공통 · 학습지 인쇄는 상담카드 화면에서 해요</p>
            </Card>
          </div>
        </Section>

        <Section eyebrow="03 RE-CHECK">
          <div className="row between" style={{ gap: 24 }}>
            <div>
              <h2 className="h3">다음 평가 뒤 재진단</h2>
              <p className="desc body-sm">{rx.length ? '처방한 단원은 다음 강원아이로 평가 결과를 넣으면 진단에서 다시 봐요' : '상담에서 처방을 남기면 여기서 다음 평가와 이어져요'}</p>
            </div>
            <p className="row" style={{ alignItems: 'baseline' }}><span className="h3">{rx.filter(p => !p.recheckAssessmentId).length}건</span><span className="body-sm">재진단 전 처방</span></p>
            <button className="btn" style={{ width: 200 }} onClick={() => nav('/input')}>다음 평가 결과 넣기</button>
          </div>
        </Section>
      </>}
    </main>
  );
}
