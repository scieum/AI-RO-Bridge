import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { examsByRecent } from '../domain/minimum';
import { criterionText, delta, latestMock, rxChanges, targetRows, type Change } from '../domain/student';
import { classOf, type Data } from '../domain/types';
import { unitRates } from '../domain/signals';
import { useData } from '../store/session';
import { AiroTag, Chip, MaskTag, Name, Unchecked } from '../ui';
import { schoolYearStart } from './Home';

/** 학생 화면(F3·F6~F10) — runs/2026-12-04-학생화면/plan/02-spec.md, 승인 안2(시간 중심, 위에서 아래로). 보기만 하고 고치지 않는다. */

const BACK: Record<string, [string, (sid: string) => string]> = {
  students: ['← 학생 목록', () => '/students'],
  diag: ['← 진단', () => '/diagnosis'], std: ['← 단원·난이도 진단', () => '/standards'], min: ['← 수능최저 차이', sid => `/minimum?s=${sid}`],
};
const GRADE_KEYS = ['국어', '수학', '영어', '한국사', '탐구1', '탐구2'] as const;
const PAD_T = 22, PAD_B = 8; // 점 위 숫자 자리, 아래 여백

/** 실제 값만 잇는 꺾은선. 빈칸이면 선을 끊고, 마지막 실제 점에서 끝난다(N1: 앞으로의 값은 그리지 않음). */
function Plot({ values, labels, top, bottom, height, fmt, ticks }: { values: (number | null)[]; labels: string[]; top: number; bottom: number; height: number; fmt: (v: number) => string; ticks?: number[] }) {
  const n = values.length, x = (i: number) => n === 1 ? 50 : 8 + i * 84 / (n - 1), f = (v: number) => (v - top) / (bottom - top);
  const runs: [number, number][][] = [];
  values.forEach((v, i) => { if (v === null) return; if (i === 0 || values[i - 1] === null) runs.push([]); runs.at(-1)!.push([x(i), f(v) * 100]); });
  const last = values.reduce<number>((m, v, i) => v === null ? m : i, -1);
  const y = (fr: number) => `calc(${PAD_T}px + ${fr} * (100% - ${PAD_T + PAD_B}px))`;
  const wide = n > 8;
  return (
    <div style={{ overflowX: wide ? 'auto' : undefined }}>
      <div style={{ minWidth: wide ? n * 72 : undefined, display: 'flex' }}>
        {ticks && <div className="spark ticks" style={{ height, width: 24 }}>{ticks.map(t => <span key={t} className="caption muted" style={{ top: y(f(t)) }}>{t}</span>)}</div>}
        <div className="grow">
          <div className="spark" style={{ height }}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ top: PAD_T, height: `calc(100% - ${PAD_T + PAD_B}px)` }} aria-hidden="true">
              {runs.filter(r => r.length > 1).map((r, i) => <polyline key={i} points={r.map(p => p.join(',')).join(' ')} fill="none" stroke="var(--ink)" strokeWidth="2" vectorEffect="non-scaling-stroke" />)}
            </svg>
            {values.map((v, i) => v === null
              ? <span key={i} className="dot-n caption muted" style={{ left: `${x(i)}%`, top: '50%' }}>–</span>
              : <span key={i}><span className="dot" style={{ left: `${x(i)}%`, top: y(f(v)) }} /><span className="dot-n" style={{ left: `${x(i)}%`, top: y(f(v)) }}>{fmt(v)}</span></span>)}
          </div>
          <div className="xlabels">{labels.map((l, i) => <span key={i} style={{ left: `${x(i)}%` }}>{l}{i === last && <><br />최근</>}</span>)}</div>
        </div>
      </div>
      {wide && <p className="caption muted">옆으로 밀어 더 보기</p>}
    </div>
  );
}

function Trend({ data, sid, onPaste }: { data: Data; sid: string; onPaste: () => void }) {
  const [view, setView] = useState<'mock' | 'rate'>('mock');
  const start = schoolYearStart(), startKey = Number(start.slice(0, 4)) * 100 + 3;
  const key = (e: string) => { const m = e.match(/(\d{4})년 (\d{1,2})월/); return m ? Number(m[1]) * 100 + Number(m[2]) : 0; };
  const mocks = data.mocks.filter(m => m.studentId === sid);
  const exams = examsByRecent(mocks.map(m => m.exam)).filter(e => key(e) === 0 || key(e) >= startKey).reverse(); // 이번 학년도(결정 ②)
  const month = (e: string) => e.match(/(\d{1,2})월/)?.[0] ?? e.slice(0, 4);
  const points = data.assessments.filter(a => a.date >= start).sort((a, b) => a.date.localeCompare(b.date))
    .flatMap(a => { const rows = a.rows.filter(r => r.studentId === sid).sort((p, q) => p.round - q.round); return rows.map(r => ({ a, r, many: rows.length > 1 })); });
  const count = view === 'mock' ? exams.length : points.length;
  return (
    <div className="card">
      <p className="eyebrow">03 TREND</p>
      <h3 className="h3">지나온 등급과 정답률</h3>
      <p className="desc">이번 학년도에 실제로 본 시험·평가만 이어요</p>
      <div className="seg" style={{ marginTop: 12 }}>
        <button aria-pressed={view === 'mock'} onClick={() => setView('mock')}>모의고사 등급</button>
        <button aria-pressed={view === 'rate'} onClick={() => setView('rate')}>강원아이로 정답률</button>
      </div>
      <div style={{ marginTop: 16 }}>
        {view === 'mock' ? (!exams.length
          ? <div className="stack"><p className="body-sm">모의고사 등급표가 없어요</p><button className="btn" onClick={() => onPaste()}>등급표 붙여넣기</button></div>
          : <div className="mini-grid">
            {GRADE_KEYS.map((k, i) => (
              <div key={k}>
                <p className="label">{k}</p>
                <Plot values={exams.map(e => mocks.find(m => m.exam === e)?.grades[k] ?? null)} labels={exams.map(month)} top={1} bottom={9} height={88} fmt={String} ticks={i === 0 ? [1, 5, 9] : undefined} />
              </div>
            ))}
          </div>)
          : !points.length ? <p className="body-sm">강원아이로 평가 결과가 없어요</p>
          : <Plot values={points.map(p => p.r.rate)} labels={points.map(p => `${p.a.unit.length > 8 ? `${p.a.unit.slice(0, 8)}…` : p.a.unit}${p.many ? ` ${p.r.round}차` : ''}`)} top={100} bottom={0} height={160} fmt={v => `${v}%`} ticks={[0, 50, 100]} />}
      </div>
      <p className="caption muted" style={{ marginTop: 8 }}>{count === 1 ? '2회 이상이면 선으로 이어져요' : '점과 숫자는 실제 결과예요\n앞으로의 값은 그리지 않아요'}</p>
    </div>
  );
}

function GapCells({ data, sid }: { data: Data; sid: string }) {
  const nav = useNavigate();
  const mock = latestMock(data, sid), rows = targetRows(data, sid, mock);
  return (
    <div className="card">
      <p className="eyebrow">04 GAP</p>
      <div className="row between"><h3 className="h3">목표 전형까지</h3>{rows.length > 0 && <Unchecked />}</div>
      <p className="desc">최근 시험 등급으로 본 수능최저 차이예요</p>
      <div style={{ marginTop: 16 }}>
        {!mock ? <div className="stack"><p className="body-sm">모의고사 등급표가 없어요</p><button className="btn" onClick={() => nav('/input?kind=mock')}>등급표 붙여넣기</button></div>
          : !rows.length ? <div className="stack"><p className="body-sm">목표 전형 기준이 없어요</p><button className="btn block" onClick={() => nav('/criteria?from=student')}>기준 입력</button></div>
          : <>
            {rows.length > 3 && <p className="caption muted">목표 전형 {rows.length}개 중 3개만 보여요</p>}
            <div className="cells">
              {rows.slice(0, 3).map(({ target: t, judged, gap }) => (
                <div key={t.id} className="cell">
                  <p className="title">{t.university}</p>
                  <p className="caption muted">{t.unit}</p>
                  <p style={{ marginTop: 8 }}><Chip verdict={judged.verdict} /></p>
                  <p className="body-sm" style={{ marginTop: 8 }}>모자란 등급 <span className="h3">{gap ? gap.short : '–'}</span></p>
                  {!gap && <p className="caption muted">{judged.reason}</p>}
                  <p className="body-sm">기준 {t.criterion ? criterionText(t.criterion) : '–'}</p>
                  <p className="body-sm">{t.criterion?.history_max != null ? `한국사 ${t.criterion.history_max}등급 이내 · 현재 ${mock.grades.한국사 ?? '–'}` : '한국사 –'}</p>
                </div>
              ))}
            </div>
          </>}
      </div>
      <button className="link" style={{ paddingLeft: 0, marginTop: 8 }} onClick={() => nav(`/minimum?s=${sid}`)}>수능최저 차이에서 자세히 ›</button>
    </div>
  );
}

function Bar({ label, rate, tone }: { label: string; rate: number; tone: string }) {
  return <div className="bar"><span className="caption" style={{ width: 40 }}>{label}</span><span className="track"><span className="fill" style={{ width: `${rate}%`, background: tone }} /></span><span className="body-sm" style={{ width: 40, textAlign: 'right', fontWeight: 600 }}>{rate}%</span></div>;
}
function ChangeView({ c }: { c: Change }) {
  const { pre, post } = c;
  return (
    <div className="stack" style={{ marginTop: 12 }}>
      <p className="title">{c.unit}</p>
      {post.kind === 'ok' ? <p className="row body-sm">처방 전 {pre ? `${pre.rate}%` : '–'} → 재진단 {post.rate}%{pre && <span className="tag">{delta(pre.rate, post.rate)}</span>}</p>
        : post.kind === 'none' ? <p className="row body-sm"><span className="tag">다음 평가 전</span><span className="caption">처방 전 {pre ? `${pre.rate}%` : '–'}</span></p>
        : <><p className="body-sm">처방 전 {pre ? `${pre.rate}%` : '–'}</p><p className="caption muted">재진단 평가에 이 단원 결과가 없어요</p></>}
      {pre && <Bar label="처방 전" rate={pre.rate} tone="var(--overlay)" />}
      {post.kind === 'ok' && <Bar label="재진단" rate={post.rate} tone="var(--ink)" />}
      <div>
        {pre?.name && <p className="caption muted">처방 전 · {pre.name} · {pre.date}</p>}
        {post.kind === 'ok' && <p className="caption muted">재진단 · {post.name} · {post.date} · 처방 {post.days}일 뒤</p>}
      </div>
    </div>
  );
}

function StudentUnits({ data, sid }: { data: Data; sid: string }) {
  const units = unitRates(data, sid);
  return units.length ? <ul>{units.map(u => <li key={u.assessmentId}>{u.unit || '단원 미입력'} · {u.rate}%</li>)}</ul>
    : <p className="body-sm">이 학생의 단원별 정답률이 없어요</p>;
}

export function Student() {
  const { sid = '' } = useParams(), [params] = useSearchParams(), nav = useNavigate(), data = useData();
  const from = params.get('from') ?? '';
  const [back, backTo] = BACK[from] ?? ['← 처음 화면', () => '/home'];
  const student = data.students.find(s => s.id === sid);
  const unitUrl = '/standards?' + (params.get('selection') ?? new URLSearchParams({ class: classOf(sid) }));
  const backBtn = <button className="link" style={{ paddingLeft: 0 }} onClick={() => nav(from === 'std' ? unitUrl : backTo(sid))}>{back}</button>;
  if (!student) return (
    <main>
      <section className="band tint"><div className="wrap"><p className="eyebrow">01 STUDENT</p>{backBtn}<h1 className="h1">학생 화면</h1></div></section>
      <section className="band panel"><div className="wrap"><div className="card stack" style={{ maxWidth: 560 }}>
        <h2 className="h3">볼 학생을 골라요</h2>
        <p className="desc">단원·난이도 진단이나 수능최저 차이 화면에서 학생 이름을 눌러요</p>
        <div><button className="btn" onClick={() => nav('/minimum')}>수능최저 차이로 가기</button></div>
      </div></div></section>
    </main>
  );

  const exam = latestMock(data, sid)?.exam, hasAiro = data.assessments.length > 0;
  const rxs = data.prescriptions.filter(p => p.studentId === sid).sort((a, b) => b.date.localeCompare(a.date));
  const counsel = () => nav(`/counsel/${sid}?from=student${from ? `&back=${from}` : ''}`);

  return (
    <main>
      <section className="band tint"><div className="wrap row between" style={{ alignItems: 'flex-end' }}>
        <div>
          <p className="eyebrow">01 STUDENT</p>
          {backBtn}
          <p className="row"><span className="h1"><Name student={student} /></span><span className="title muted">{sid}</span><MaskTag /></p>
          <p className="desc">진단부터 처방 뒤 변화까지 이 학생 자료를 한곳에서 봐요</p>
          <p className="row caption" style={{ marginTop: 8 }}>
            {hasAiro ? <><AiroTag /> 평가 결과에서 가져옴</> : '강원아이로 평가 결과 없음'}{exam && ` · 등급: ${exam}`}
          </p>
        </div>
        <button className="btn primary desktop-only" style={{ width: 200 }} onClick={counsel}>상담카드 만들기</button>
      </div></section>

      <section className="band panel"><div className="wrap"><div className="card">
        <p className="eyebrow">02 DIAGNOSIS</p>
        <h3 className="h3">단원별 정답률</h3>
        <p className="desc">단원마다 이 학생의 최근 평가 결과를 정답률 낮은 순으로 봐요</p>
        <div className="stack" style={{ marginTop: 16 }}>
          {hasAiro ? <StudentUnits data={data} sid={sid} />
            : <><p className="body-sm">강원아이로 평가 결과가 없어요</p><div><button className="btn" onClick={() => nav('/input')}>강원아이로 학생별 결과 붙여넣기</button></div></>}
        </div>
        <button className="link" style={{ paddingLeft: 0, marginTop: 8 }} onClick={() => nav(unitUrl)}>단원·난이도 진단에서 모두 보기 ›</button>
      </div></div></section>

      <section className="band panel" style={{ paddingTop: 0 }}><div className="wrap counsel-grid">
        <Trend data={data} sid={sid} onPaste={() => nav('/input?kind=mock')} />
        <GapCells data={data} sid={sid} />
      </div></section>

      <section className="band panel" style={{ paddingTop: 0 }}><div className="wrap">
        <p className="eyebrow" style={{ textTransform: 'none' }}>05 Rx</p>
        <h3 className="h3">처방과 그 뒤 변화</h3>
        <p className="desc">처방한 단원의 정답률이 다음 평가에서 얼마나 변했는지 보여요</p>
        <div style={{ marginTop: 16, maxWidth: 656 }}>
          {rxs.length ? <ol className="timeline">
            {rxs.map(rx => (
              <li key={rx.id}>
                <p className="title">{rx.date} 처방</p>
                <div className="card" style={{ padding: 16, marginTop: 8 }}>
                  {rxChanges(data, rx).map(c => <ChangeView key={c.unit} c={c} />)}
                  {rx.memo && <p className="body-sm clamp2" style={{ marginTop: 12 }}>{rx.memo}</p>}
                </div>
              </li>
            ))}
          </ol> : <div className="card stack"><p className="body-sm">아직 남긴 처방이 없어요</p><p className="caption muted">상담카드에서 처방 단원을 남기면 다음 평가 뒤 변화가 여기 보여요</p></div>}
          <p className="caption muted" style={{ marginTop: 12 }}>처방은 상담카드에서 남겨요{'\n'}이 기기에만 저장돼요</p>
        </div>
      </div></section>

      <div className="mobile-bar"><button className="btn primary" onClick={counsel}>상담카드 만들기</button></div>
    </main>
  );
}
