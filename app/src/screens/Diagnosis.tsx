import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { classStats, isAbsent, LOW_GAP, LOW_RATE, RUSH_RATIO, signalsOf } from '../domain/signals';
import { byStudentId, classOf, type Assessment } from '../domain/types';
import { useData, useSetting } from '../store/session';
import { AiroTag, MaskTag, Name } from '../ui';

/** 진단(U1) — runs/2026-12-04-진단화면/plan/02-spec.md, 승인 안2(먼저 볼 학생을 위로). 신호는 판정이 아니다. */

type Sig = '낮음' | '서두름 의심' | '미응시';
type Filter = '전체' | Sig;
const fmtSec = (s: number) => { const r = Math.round(s), m = Math.floor(r / 60); return m ? `${m}분 ${String(r % 60).padStart(2, '0')}초` : `${r}초`; };
const pct = (n: number) => `${Math.round(n)}%`;
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '-' : '±'}${Math.abs(Math.round(n))}%p`;

/** 한 평가에 차수가 여럿이면 가장 최근 차수만 본다(결정 ②). */
const lastRound = (a: Assessment): Assessment => { const r = Math.max(1, ...a.rows.map(x => x.round)); return { ...a, rows: a.rows.filter(x => x.round === r) }; };

function Distribution({ a, avg }: { a: Assessment; avg: number }) {
  const taken = a.rows.filter(r => !isAbsent(r)), absent = a.rows.length - taken.length;
  const bins = Array.from({ length: 10 }, (_, i) => taken.filter(r => r.rate !== null && Math.min(9, Math.floor(r.rate / 10)) === i).length);
  const max = Math.max(1, ...bins);
  const levels = [...new Set(taken.map(r => r.level).filter((l): l is string => !!l))].sort().reverse();
  const lv = levels.map(l => [l, taken.filter(r => r.level === l).length] as const), lvMax = Math.max(1, ...lv.map(x => x[1]));
  const close = Math.abs(avg - LOW_RATE) < 8;
  return (
    <div className="card">
      <p className="eyebrow">03 DISTRIBUTION</p>
      <h3 className="h3">학급 분포</h3>
      <p className="desc">구간마다 몇 명인지 글자로 적었어요</p>
      {!taken.length ? <div style={{ textAlign: 'center', padding: '32px 0' }}><p className="body-sm">응시한 학생이 없어 분포를 그리지 않았어요</p><p className="caption muted">미응시 {absent}명</p></div> : <>
        <div className="hist" aria-label="정답률 구간별 인원">
          <span className="hist-line dashed" style={{ left: `${LOW_RATE}%` }}><span className="caption" style={{ top: 0 }}>취약 기준 {LOW_RATE}%</span></span>
          {!Number.isNaN(avg) && <span className="hist-line" style={{ left: `${avg}%` }}><span className="caption" style={{ top: close ? 16 : 0 }}>학급 평균 {pct(avg)}</span></span>}
          {bins.map((n, i) => (
            <div key={i} className="hist-col">
              <span className="label">{n}</span>
              <i style={{ height: `${(n / max) * 100}%` }} />
            </div>
          ))}
        </div>
        <div className="hist-x">{bins.map((_, i) => <span key={i} className="caption muted">{i * 10}</span>)}</div>
        <p className="caption muted" style={{ marginTop: 4 }}>정답률(%) 구간{absent ? ` · 미응시 ${absent}명은 막대에 넣지 않았어요` : ''}</p>
      </>}
      <div style={{ marginTop: 20 }}>
        <p className="row"><span className="title">학습수준</span><span className="tag">양식 확인 중</span></p>
        {!lv.length ? <p className="body-sm" style={{ marginTop: 8 }}>이 평가 결과에는 학습수준이 없어요</p> : <div className="stack" style={{ marginTop: 8 }}>
          {lv.map(([l, n]) => <div key={l} className="bar"><span className="body-sm" style={{ width: 72 }}>{l}</span><span className="track"><span className="fill" style={{ width: `${(n / lvMax) * 100}%`, background: 'var(--overlay)' }} /></span><span className="title" style={{ width: 40, textAlign: 'right' }}>{n}명</span></div>)}
          {absent > 0 && <p className="body-sm">미응시 {absent}명</p>}
        </div>}
      </div>
      <p className="caption muted" style={{ marginTop: 16 }}>강원아이로 학생별 결과 · 평가일 {a.date} 기준{a.area === '기타' ? ' · 연결 수능 영역이 없어 최저 차이 화면에는 나오지 않아요' : ''}</p>
    </div>
  );
}

export function Diagnosis() {
  const data = useData(), nav = useNavigate(), [params, setParams] = useSearchParams();
  const [lastClass, setLastClass] = useSetting<string | null>('lastClass', null);
  const [filter, setFilter] = useState<Filter>('전체');
  const from = params.get('from');
  const [backLabel, backTo] = from === 'input' ? ['← 자료 넣기', '/input'] : ['← 처음 화면', '/'];

  const classes = [...new Set([...data.students.map(s => classOf(s.id)), ...data.assessments.map(a => a.classId)])].sort((a, b) => byStudentId(`${a}-0`, `${b}-0`));
  const want = params.get('class') ?? lastClass;
  const cls = want && classes.includes(want) ? want : classes[0];
  const moved = want && cls && want !== cls ? want : null;
  const list = data.assessments.filter(a => a.classId === cls).sort((a, b) => b.date.localeCompare(a.date));
  const picked = list.find(a => a.id === params.get('assessment')) ?? list[0];
  const rounds = picked ? new Set(picked.rows.map(r => r.round)) : new Set();
  const students = data.students.filter(s => classOf(s.id) === cls);
  const go = (next: Record<string, string>) => setParams({ ...Object.fromEntries(params), ...next }, { replace: true });

  const head = (
    <section className="band tint"><div className="wrap">
      <p className="eyebrow">01 DIAGNOSIS</p>
      <button className="link" style={{ paddingLeft: 0 }} onClick={() => nav(backTo)}>{backLabel}</button>
      <h1 className="h1">진단</h1>
      <p className="desc">학급 분포와 먼저 볼 학생을 봐요</p>
      <p className="row" style={{ marginTop: 12 }}>
        {picked && <><AiroTag /><span className="caption">학생별 결과에서 가져옴 · 평가일 {picked.date}</span></>}
        <span style={{ marginLeft: 'auto' }}><MaskTag /></span>
      </p>
    </div></section>
  );
  const filters = (
    <div className="band rule"><div className="wrap">
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <label className="sr-only" htmlFor="d-class">학년-반</label>
        <select id="d-class" className="input" style={{ width: 120 }} value={cls ?? ''} disabled={!classes.length} onChange={e => { setLastClass(e.target.value); go({ class: e.target.value, assessment: '' }); setFilter('전체'); }}>
          {classes.length ? classes.map(c => <option key={c}>{c}</option>) : <option value="">반 없음</option>}
        </select>
        <div className="grow" style={{ maxWidth: 360 }}>
          <label className="sr-only" htmlFor="d-assessment">평가</label>
          <select id="d-assessment" className="input" value={picked?.id ?? ''} disabled={!list.length} onChange={e => { go({ assessment: e.target.value }); setFilter('전체'); }}>
            {list.length ? list.map(a => <option key={a.id} value={a.id}>평가 · {a.name}</option>) : <option value="">평가 없음</option>}
          </select>
          {rounds.size > 1 && <p className="caption muted">{Math.max(...(rounds as Set<number>))}차 결과예요{'\n'}1차와 나란히 보기는 성취기준별로 보기에서</p>}
        </div>
      </div>
      {moved && <p className="caption muted" style={{ marginTop: 4 }}>마지막으로 본 {moved} 자료가 없어 {cls}을 열었어요</p>}
    </div></div>
  );
  if (!picked) return (
    <main>{head}{filters}
      <section className="band panel"><div className="wrap"><div className="card stack" style={{ maxWidth: 560 }}>
        <h2 className="h3">{cls && !students.length && !list.length ? '이 반의 학생 자료가 없어요' : '진단할 평가가 없어요'}</h2>
        <p className="desc">강원아이로 학생별 결과 표를 복사해 붙여넣으면 분포와 먼저 볼 학생이 보여요</p>
        <div><button className="btn" onClick={() => nav('/input')}>자료 넣기</button></div>
      </div></div></section>
    </main>
  );

  const a = lastRound(picked), st = classStats(a);
  const hasTime = a.rows.some(r => r.seconds !== null), perQ = a.questions > 0;
  const timeLabel = perQ ? '문제당 풀이시간' : '풀이시간';
  const taken = a.rows.filter(r => !isAbsent(r)).length, absent = a.rows.length - taken, total = Math.max(students.length, a.rows.length);
  const flagged = a.rows.map(r => {
    const g = signalsOf(a, r, st), sigs: Sig[] = [];
    if (g.low) sigs.push('낮음'); if (g.rushed) sigs.push('서두름 의심'); if (g.absent) sigs.push('미응시');
    return { r, sigs, student: data.students.find(s => s.id === r.studentId) ?? { id: r.studentId, name: '' } };
  }).filter(x => x.sigs.length).sort((x, y) => byStudentId(x.r.studentId, y.r.studentId));
  const n = (s: Sig) => flagged.filter(x => x.sigs.includes(s)).length;
  const shown = flagged.filter(x => filter === '전체' || x.sigs.includes(filter));
  const q = (sec: number | null) => sec === null ? '–' : fmtSec(sec / Math.max(1, a.questions));
  const median = hasTime && !Number.isNaN(st.medianPerQ) ? fmtSec(st.medianPerQ) : '–';
  const open = (sid: string) => nav(`/student/${sid}?from=diag`);
  const empty = filter === '서두름 의심' && !hasTime ? '풀이시간이 없어 서두름 의심은 세지 못했어요'
    : !flagged.length ? '이 기준에 걸린 학생이 없어요' : !shown.length ? `${filter}에 걸린 학생이 없어요` : null;

  return (
    <main>
      {head}{filters}
      <section className="band panel"><div className="wrap diag-grid">
        <div className="card">
          <p className="eyebrow">04 FIRST LOOK</p>
          <h3 className="h3">먼저 볼 학생</h3>
          <p className="desc">판정이 아니라 먼저 살펴볼 학생을 고르는 신호예요</p>
          <div className="seg sig-seg" style={{ marginTop: 12 }}>
            {(['전체', '낮음', '서두름 의심', '미응시'] as Filter[]).map(f => (
              <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f} {f === '전체' ? flagged.length : f === '서두름 의심' && !hasTime ? '–' : n(f)}</button>
            ))}
          </div>
          <p className="caption muted" style={{ marginTop: 4 }}>한 학생이 두 신호에 걸리면 둘 다 세요{'\n'}전체는 사람 수예요</p>
          {empty ? <p className="body-sm" style={{ marginTop: 16 }}>{empty}</p> : <>
            <table className="first desktop-only body-sm">
              <thead><tr><th>이름</th><th>신호</th><th>정답률</th><th>평균과의 차</th><th>{timeLabel}</th><th>학습수준</th></tr></thead>
              <tbody>{shown.map(({ r, sigs, student }) => (
                <tr key={r.studentId}>
                  <td><button className="link name-btn" onClick={() => open(r.studentId)}><Name student={student} /> <span className="caption muted">›</span></button><p className="caption muted">{r.studentId}</p></td>
                  <td><span className="row">{sigs.map(s => <span key={s} className="tag sig" data-sig={s}>{s}</span>)}</span></td>
                  <td>{r.rate === null ? '–' : pct(r.rate)}</td>
                  <td style={{ fontWeight: 600 }}>{r.rate === null || Number.isNaN(st.avgRate) ? '–' : signed(r.rate - st.avgRate)}</td>
                  <td>{q(r.seconds)}{sigs.includes('서두름 의심') && <p className="caption muted">중앙값 {median}</p>}</td>
                  <td>{r.absent ? '미응시' : r.level ?? '–'}{sigs.includes('미응시') && !r.absent && <p className="caption muted">정답률·풀이시간 빈칸</p>}</td>
                </tr>
              ))}</tbody>
            </table>
            <div className="mobile-only first-list">
              {shown.map(({ r, sigs, student }) => (
                <div key={r.studentId} className="first-row">
                  <p className="row"><button className="link name-btn" onClick={() => open(r.studentId)}><Name student={student} /> <span className="caption muted">›</span></button><span className="caption muted">{r.studentId}</span>{sigs.map(s => <span key={s} className="tag sig" data-sig={s}>{s}</span>)}</p>
                  <p className="body-sm">{sigs.map(s => <span key={s} style={{ fontWeight: 600, marginRight: 8 }}>
                    {s === '낮음' ? `${pct(r.rate!)} · ${signed(r.rate! - st.avgRate)}` : s === '서두름 의심' ? `${q(r.seconds)} · 중앙값 ${median}` : r.absent ? '학습수준 미응시' : '정답률·풀이시간 빈칸'}
                  </span>)}<span className="muted">{r.level ?? ''}</span></p>
                </div>
              ))}
            </div>
          </>}
          <div className="body-sm stack" style={{ marginTop: 16 }}>
            <p><b>낮음</b> · 정답률 {LOW_RATE}% 미만, 또는 학급 평균보다 {LOW_GAP}%p 이상 낮음</p>
            <p><b>서두름 의심</b> · {timeLabel}이 학급 중앙값의 {RUSH_RATIO * 100}%보다 짧고, 정답률이 평균보다 낮음</p>
            <p><b>미응시</b> · 학습수준·종합결과에 미응시, 또는 정답률·풀이시간이 모두 빈칸</p>
            <p className="caption muted">이 평가에 적용한 값 · 학급 평균 {Number.isNaN(st.avgRate) ? '–' : pct(st.avgRate)} · {timeLabel} 중앙값 {median}</p>
          </div>
          <button className="link" style={{ paddingLeft: 0, marginTop: 8 }} onClick={() => nav(`/standards?class=${cls}&assessment=${picked.id}&from=diag`)}>성취기준별로 보기 ›</button>
        </div>

        <div className="stack">
          <div>
            <p className="eyebrow">02 SUMMARY</p>
            <div className="summary3">
              <div className="value-box"><p className="label">응시 인원</p><p className="h3">{taken}명</p><p className="caption muted">미응시 {absent}명 · 전체 {total}명</p></div>
              <div className="value-box"><p className="label">학급 평균 정답률</p><p className="h3">{Number.isNaN(st.avgRate) ? '–' : pct(st.avgRate)}</p><p className="caption muted">응시 {taken}명 기준</p></div>
              <div className="value-box"><p className="label">{timeLabel} 중앙값</p><p className="h3">{median}</p><p className="caption muted">{hasTime ? '풀이시간 형식 확인 중' : '풀이시간이 없어요'}</p></div>
            </div>
          </div>
          <Distribution a={a} avg={st.avgRate} />
        </div>
      </div></section>
    </main>
  );
}
