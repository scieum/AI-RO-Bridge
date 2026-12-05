import { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { examsByRecent, SYMBOL, type Verdict } from '../domain/minimum';
import { unitRates } from '../domain/signals';
import { criterionText, latestMock, minimumList, type Entry } from '../domain/student';
import type { Data } from '../domain/types';
import { useData } from '../store/session';
import { AiroTag, Chip, Name, Unchecked } from '../ui';

/** 수능최저 차이(U3) — runs/2026-12-04-최저차이/plan/02-spec.md. 판정은 1순위 목표, 기준 시험은 학생마다 최근 시험 1회. */

const VERDICTS: Verdict[] = ['충족', '근접', '미충족', '자료 부족', '판정 불가'];
const narrow = () => window.matchMedia('(max-width: 899px)').matches;

function Detail({ e, data }: { e: Entry; data: Data }) {
  const nav = useNavigate();
  const [ti, setTi] = useState(0), [pi, setPi] = useState(0);
  const row = e.rows[ti], sid = e.student.id;
  const verdict = row?.judged.verdict ?? e.judged.verdict, gap = row?.gap;
  const path = gap?.paths[Math.min(pi, gap.paths.length - 1)] ?? [];
  const areas = [...path.map(r => r.area), ...(gap?.history ? ['한국사'] : [])];
  const open = (verdict === '근접' || verdict === '미충족') && gap && gap.short > 0;
  const rates = unitRates(data, sid), history = latestMock(data, sid)?.grades.한국사;

  return (
    <div className="stack">
      <div className="card">
        <p className="eyebrow">03 GAP</p>
        <div className="row">
          <button className="link" style={{ paddingLeft: 0 }} onClick={() => nav(`/student/${sid}?from=min`)}>
            <span className="h3"><Name student={e.student} /></span> <span className="caption muted">›</span>
          </button>
          <span className="caption">{sid}</span><Chip verdict={verdict} />
        </div>
        {e.rows.length > 1 && (
          <div className="seg" style={{ marginTop: 8 }}>
            {e.rows.map((r, i) => <button key={r.target.id} aria-pressed={i === ti} onClick={() => { setTi(i); setPi(0); }}>{r.target.rank}순위 목표</button>)}
          </div>
        )}
        <div style={{ marginTop: 16 }}>
          {!row ? <><h2 className="h2">목표 전형 기준이 없어요</h2><p className="desc">모집요강을 보고 기준을 입력해요</p></>
            : verdict === '충족' ? <h2 className="h2">기준을 채웠어요</h2>
            : verdict === '자료 부족' ? <><p>빠진 등급을 넣으면 모자란 등급이 보여요</p><p className="caption muted">{row.judged.reason}</p></>
            : verdict === '판정 불가' ? <p>{row.judged.reason}</p>
            : open ? <h2 className="h2">{areas.join('·')}에서 {gap.short}등급 모자라요</h2> : <p>{row.judged.reason}</p>}
          {row && <p className="desc">{row.target.university} · {row.target.unit}{row.target.criterion && ` · 기준 ${criterionText(row.target.criterion)}`}</p>}
        </div>
        {open && <>
          <p className="caption muted" style={{ marginTop: 16 }}>모자란 등급</p>
          <p className="display">{gap.short}</p>
          {gap.paths.length > 1 && <>
            <div className="seg" style={{ marginTop: 12 }}>
              {gap.paths.map((_, i) => <button key={i} aria-pressed={i === pi} onClick={() => setPi(i)}>길 {i + 1}</button>)}
            </div>
            <p className="caption muted" style={{ marginTop: 4 }}>한 영역에 몰리지 않는 길부터 보여요</p>
          </>}
          <div style={{ marginTop: 16 }}>
            {path.map(r => (
              <div key={r.area} className="area-row">
                <span className="title" style={{ width: 56 }}>{r.area}</span>
                <span className="body-sm muted grow">현재 {r.from} → 목표 {r.to}</span>
                <span className="value-box title">{r.from - r.to}등급</span>
              </div>
            ))}
            {row.target.criterion?.history_max != null && (
              <div className="area-row">
                <span className="title" style={{ width: 56 }}>한국사</span>
                <span className="body-sm muted grow">한국사 기준 {row.target.criterion.history_max}등급 이내 · 현재 {history ?? '–'}등급</span>
                <span className="value-box title">{gap.history ? `${gap.history}등급` : '–'}</span>
              </div>
            )}
          </div>
        </>}
      </div>

      {open && path.length > 0 && (
        <div className="card">
          <p className="eyebrow">04 AI-RO UNITS</p>
          <h3 className="h3">먼저 볼 강원아이로 단원</h3>
          <p className="desc">강원아이로 평가 결과에서 가져온 정답률이에요</p>
          {!data.assessments.length ? (
            <div className="stack" style={{ marginTop: 16 }}>
              <p className="row"><AiroTag /> 강원아이로 평가 결과가 없어 취약 단원을 비워 뒀어요</p>
              <button className="btn" onClick={() => nav('/input')}>강원아이로 학생별 결과 붙여넣기</button>
            </div>
          ) : path.map(r => {
            const units = rates.filter(u => u.area === r.area).slice(0, 2); // 영역당 2개(설계서 확인 필요 ⑤ 기본값)
            return (
              <div key={r.area} style={{ marginTop: 16 }}>
                <p className="title">{r.area}</p>
                {units.length ? <div className="stack" style={{ marginTop: 8 }}>
                  {units.map(u => (
                    <div key={u.assessmentId} className="row unit-card">
                      <AiroTag />
                      <div className="grow"><p className="title">{u.unit}</p><p className="body-sm muted">수능 {u.area}</p></div>
                      <span className="value-box title">{u.rate}%</span>
                    </div>
                  ))}
                </div> : <p className="caption muted">이 영역에 연결된 강원아이로 평가가 없어요</p>}
              </div>
            );
          })}
        </div>
      )}

      <button className="btn primary block" onClick={() => nav(`/counsel/${sid}?from=min`)}>상담카드 만들기</button>
    </div>
  );
}

export function Minimum() {
  const data = useData(), nav = useNavigate(), [params, setParams] = useSearchParams();
  const list = useMemo(() => minimumList(data), [data]);
  const detail = useRef<HTMLDivElement>(null);
  const exam = examsByRecent(data.mocks.map(m => m.exam))[0];
  const want = params.get('s');
  const verdict = (VERDICTS as string[]).includes(params.get('v') ?? '') ? params.get('v') as Verdict
    : list.find(e => e.student.id === want)?.judged.verdict ?? '근접';
  const shown = list.filter(e => e.judged.verdict === verdict);
  const picked = shown.find(e => e.student.id === want) ?? shown[0];
  const pick = (v: Verdict, s?: string) => setParams(s ? { v, s } : { v }, { replace: true });

  const head = (
    <section className="band tint"><div className="wrap">
      <p className="eyebrow">01 OVERVIEW</p>
      <h1 className="h1">수능최저 차이</h1>
      <p className="desc">근접 학생부터 보고, 모자란 영역의 강원아이로 단원을 확인해요</p>
      <div className="row between" style={{ marginTop: 12, alignItems: 'flex-end' }}>
        <div>
          {exam && <p className="caption muted">등급: {exam}</p>}
          <p className="caption muted">취약 단원: {data.assessments.length ? '강원아이로 평가 결과에서 가져옴' : '강원아이로 평가 결과 없음'}</p>
        </div>
        <Unchecked />
      </div>
    </div></section>
  );
  const emptyCard = (title: string, desc: string, label: string, to: string) => (
    <main>{head}
      <section className="band panel"><div className="wrap"><div className="card stack">
        <h2 className="h3">{title}</h2><p className="desc">{desc}</p>
        <div><button className="btn" onClick={() => nav(to)}>{label}</button></div>
      </div></div></section>
    </main>
  );
  if (!data.mocks.length) return emptyCard('모의고사 등급표가 없어요', '학급 성적표에서 복사해 붙여넣으면 판정이 보여요', '등급표 붙여넣기', '/input?kind=mock');
  if (!data.targets.length) return emptyCard('목표 전형 기준이 없어요', '모집요강을 보고 기준을 입력해요', '기준 입력', '/criteria?from=min');

  return (
    <main>
      {head}
      <section className="band panel"><div className="wrap min-grid">
        <div>
          <p className="eyebrow">02 CHECK</p>
          <h2 className="h2">{verdict} 학생</h2>
          <p className="desc">모자란 등급이 적은 학생부터 보여요</p>
          <div className="chips" style={{ marginTop: 16 }}>
            {VERDICTS.map(v => <button key={v} aria-pressed={v === verdict} onClick={() => pick(v)}>{SYMBOL[v]} {v}</button>)}
          </div>
          <div className="stack" style={{ marginTop: 16 }}>
            {shown.length ? shown.map((e, i) => {
              const top = e.rows[0]?.target, on = e === picked;
              return (
                <button key={e.student.id} className="pick" aria-pressed={on} onClick={() => { pick(verdict, e.student.id); if (narrow()) requestAnimationFrame(() => detail.current?.scrollIntoView({ behavior: 'smooth' })); }}>
                  <span className="grow">
                    <span className="title"><span className="muted">{String(i + 1).padStart(2, '0')}</span> <Name student={e.student} /></span>
                    <span className="body-sm muted" style={{ display: 'block' }}>{e.student.id}{top && ` · ${top.university} · ${top.unit}`}</span>
                  </span>
                  <span className="right">{e.gap && e.gap.short > 0 ? `모자란 등급 ${e.gap.short}` : verdict === '충족' ? '기준 충족' : e.judged.reason}</span>
                </button>
              );
            }) : <div className="card body-sm" style={{ whiteSpace: 'pre-line' }}>{verdict} 학생이 없어요{'\n'}다른 판정을 골라 보세요</div>}
          </div>
        </div>
        <div ref={detail}>{picked && <Detail key={picked.student.id} e={picked} data={data} />}</div>
      </div></section>
    </main>
  );
}
