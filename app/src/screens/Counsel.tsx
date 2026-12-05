import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { SYMBOL } from '../domain/minimum';
import { latestMock, targetRows, type TargetRow as Row } from '../domain/student';
import { weakUnits, type WeakUnit } from '../domain/signals';
import { type BankItem, type Mock, type Prescription, type Student } from '../domain/types';
import { useData, useSession, useSetting } from '../store/session';
import { maskName } from '../domain/backup';
import { cardHwpx, type CardDoc } from '../hwpx';
import { AiroTag, Chip, MaskTag, Name, Unchecked, useMask } from '../ui';

/** 상담카드(F6) — runs/2026-12-04-상담카드/plan/02-spec.md, 승인 안2(서식표형 처방전). A4 안에는 강조색을 쓰지 않는다. */

// 학생 화면에서 왔으면 학생 화면이 처음 들어온 화면(back)을 되돌려 준다(학생화면 설계서 영역 2).
const BACK: Record<string, [string, (sid: string, back: string | null) => string]> = {
  min: ['← 수능최저 차이', sid => `/minimum?s=${sid}`], student: ['← 학생 화면', (sid, back) => `/student/${sid}${back ? `?from=${back}` : ''}`], std: ['← 단원·난이도 진단', () => '/standards'],
};
type Paper = 'white' | 'pink' | 'green' | 'sky';
const PAPERS: [Paper, string][] = [['white', '흰색'], ['pink', '핑크'], ['green', '그린'], ['sky', '스카이블루']];
const SHEET_SIZE = 4; // 학습지 기본 4문항, A4 1장(상담카드 확인 필요 B 기본값)
const today = () => new Date().toLocaleDateString('sv-SE');
const BARS = [3, 1, 2, 1, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1, 1, 3, 1, 2, 1, 1, 2, 3, 1, 1, 2, 1, 3, 2, 1, 2];

interface View { student: Student; weak: WeakUnit[]; mock: Mock | undefined; rows: Row[]; units: string[]; memo: string; nextDate: string; items: BankItem[] }

/** 처방 단원마다 검토 끝난 은행 문항을 나눠 담는다. 맞추는 기준은 단원 이름(확인 필요 F의 둘째 기준). */
function pickItems(bank: BankItem[], units: string[]): BankItem[] {
  if (!units.length) return [];
  const per = Math.ceil(SHEET_SIZE / units.length);
  return units.flatMap(u => bank.filter(b => b.status === '끝남' && b.unit === u).slice(0, per)).slice(0, SHEET_SIZE);
}

function RxCard({ v, paper }: { v: View; paper: Paper }) {
  const Line = ({ left, right }: { left: ReactNode; right: ReactNode }) => <div className="rx-line"><span>{left}</span><span className="dots" /><span className="mono">{right}</span></div>;
  return (
    <div className={`paper ${paper === 'white' ? '' : paper}`}>
      <h2 className="rx-title">처방전</h2>
      <hr className="rx-rule" />
      <table className="rx-table">
        <tbody>
          <tr><th>DATE</th><td className="mono">{today()}</td></tr>
          <tr><th>STUDENT</th><td><Name student={v.student} /> <span className="mono">{v.student.id}</span></td></tr>
          <tr><th>DIAGNOSIS</th><td>
            <div style={{ fontWeight: 600 }}>진단 · 취약 단원</div>
            {v.weak.length ? v.weak.slice(0, 3).map((w, i) => <Line key={w.assessmentId} left={<><span className="mono">{String(i + 1).padStart(2, '0')}</span> {w.unit}</>} right={`${w.rate}%`} />)
              : <div>강원아이로 평가 결과 없음</div>}
          </td></tr>
          <tr><th>MOCK</th><td>{v.mock ? <>
            {(['국어', '수학', '영어', '한국사', '탐구1', '탐구2'] as const).map(k => <span key={k} style={{ marginRight: '1.6cqw' }}>{k === '탐구1' || k === '탐구2' ? '탐' : k[0]}<span className="mono">{v.mock!.grades[k] ?? '-'}</span></span>)}
            <div style={{ fontSize: '1.8cqw' }}>{v.mock.exam}</div>
          </> : '등급표 없음'}</td></tr>
          <tr><th>GAP</th><td>
            <div style={{ fontWeight: 600 }}>수능최저 차이</div>
            {v.rows.length ? v.rows.slice(0, 2).map(r => (
              <div key={r.target.id}>
                <Line left={`${r.target.university} · ${r.target.unit}`} right={`${SYMBOL[r.judged.verdict]} ${r.judged.verdict}`} />
                {r.gap && <div style={{ textAlign: 'right' }}>모자란 등급 <span className="mono">{r.gap.short}</span></div>}
              </div>
            )) : <><div>목표 전형 기준 없음</div><Line left="판정" right="– 자료 부족" /></>}
            <div style={{ fontSize: '1.8cqw' }}>교사 입력·미검수</div>
          </td></tr>
          <tr><th>Rx</th><td>
            <div style={{ fontWeight: 600 }}><span className="mono">Rx</span> 처방</div>
            {v.units.length ? v.units.map(u => <Line key={u} left={u} right={`학습지 ${v.items.filter(i => i.unit === u).length}문항`} />)
              : <><div className="rx-blank" /><div className="rx-blank" /></>}
          </td></tr>
          <tr><th>MEMO</th><td style={{ whiteSpace: 'pre-wrap' }}>{v.memo.split('\n').slice(0, 3).join('\n') || <div className="rx-blank" />}</td></tr>
          <tr><th>TOTAL</th><td style={{ fontWeight: 700 }}>합계 · 처방 단원 <span className="mono">{v.units.length}</span> · 학습지 <span className="mono">{v.items.length}</span>문항</td></tr>
        </tbody>
      </table>
      <p className="rx-stars" aria-hidden="true">{'*'.repeat(48)}</p>
      <div className="barcode" aria-hidden="true">{BARS.map((w, i) => <i key={i} style={{ width: `${w * 0.25}cqw` }} />)}</div>
      <p className="rx-end">다음 상담 <span className="mono">{v.nextDate || '____-__-__'}</span></p>
    </div>
  );
}

/** 상담카드를 HWPX 서식표 글자로(F12). 화면의 처방전과 같은 항목·같은 순서, 이름은 이름 가리기 설정을 따른다. */
function cardDoc(v: View, name: string): CardDoc {
  const m = v.mock;
  return {
    title: '상담 카드',
    rows: [
      ['상담일', [today()]],
      ['학생', [`${name} ${v.student.id}`]],
      ['취약 단원', v.weak.length ? v.weak.slice(0, 3).map((w, i) => `${String(i + 1).padStart(2, '0')} ${w.unit} ${w.rate}%`) : ['강원아이로 평가 결과 없음']],
      ['모의고사', m ? [(['국어', '수학', '영어', '한국사', '탐구1', '탐구2'] as const).map(k => `${k} ${m.grades[k] ?? '-'}`).join(' · '), m.exam] : ['등급표 없음']],
      ['수능최저 차이', v.rows.length ? v.rows.slice(0, 2).map(r => `${r.target.university} · ${r.target.unit} — ${SYMBOL[r.judged.verdict]} ${r.judged.verdict}${r.gap ? ` · 모자란 등급 ${r.gap.short}` : ''}`) : ['목표 전형 기준 없음 — 자료 부족']],
      ['처방 단원', v.units.map(u => `${u} · 학습지 ${v.items.filter(i => i.unit === u).length}문항`)],
      // 메모가 없으면 빈 줄 4개로 손글씨 칸을 남긴다(인쇄해 상담 중 적기)
      ['메모', v.memo.trim() ? v.memo.split('\n').filter(l => l.trim()) : ['', '', '', '']],
      ['다음 상담', [v.nextDate]],
    ],
    foot: '수능최저 기준은 교사 입력·미검수예요 · 교내 상담용으로만 써요',
  };
}

function Sheet({ v }: { v: View }) {
  return (
    <div className="paper">
      <div style={{ position: 'relative' }}>
        <h2 className="sheet-title">처방 학습지</h2>
        <span style={{ position: 'absolute', right: 0, top: 0, border: '1px solid var(--ink)', padding: '0.4cqw 1.6cqw', fontWeight: 600, fontSize: '2.2cqw' }}>{v.student.id.split('-').slice(0, 2).join('-')}</span>
      </div>
      <div className="sheet-rules" />
      <div className="sheet-meta">
        <span>성명</span><span className="box2"><Name student={v.student} /></span>
        <span>번호</span><span className="box2">{v.student.id.split('-')[2]}</span>
        <span>날짜</span><span className="box2">{today()}</span>
      </div>
      <p style={{ fontSize: '2.2cqw', fontWeight: 600, marginTop: '1.6cqw' }}>처방 단원 · {v.units.join(', ') || '–'} <span style={{ fontWeight: 400, float: 'right' }}>{v.items.length}문항</span></p>
      {v.items.length ? (
        <div style={{ columns: 2, columnRule: '1px solid var(--ink)', columnGap: '4cqw', marginTop: '2cqw', fontSize: '2.2cqw' }}>
          {v.items.map((it, i) => (
            <div key={it.id} style={{ breakInside: 'avoid', marginBottom: '5cqw' }}>
              <p><b>{i + 1}.</b> {it.text ?? ''} {it.points && <span style={{ float: 'right', fontWeight: 600 }}>[{it.points}점]</span>}</p>
              {/* 쪽 폭의 절반(2단 한 단)을 학습지 한 칸 폭으로: 좁게 자른 문항이 확대되지 않고 모두 같은 배율로 나온다 */}
              {it.image && <img src={it.image} alt={`${i + 1}번 문항`} style={{ width: it.box ? `${Math.min(100, it.box[2] * 200)}%` : '100%', filter: 'grayscale(1)' }} />}
              <p style={{ marginTop: '1cqw', fontSize: '1.8cqw' }}><span className="tag" style={{ fontSize: 'inherit' }}>단원 · {it.unit}</span> <span className="muted">출처 · {it.source} {it.no}번</span></p>
            </div>
          ))}
        </div>
      ) : <p className="sheet-empty">{v.units.length ? '담을 문항이 없어요' : '처방 단원을 고르면 문항이 담겨요'}</p>}
    </div>
  );
}

export function Counsel() {
  const { sid = '' } = useParams(), [params] = useSearchParams(), nav = useNavigate();
  const data = useData(), s = useSession();
  const [back, backTo] = BACK[params.get('from') ?? ''] ?? ['← 처음 화면', () => '/home'];
  const student = data.students.find(x => x.id === sid);
  const last = data.prescriptions.filter(p => p.studentId === sid).sort((a, b) => b.date.localeCompare(a.date))[0];
  const [tab, setTab] = useState<'card' | 'sheet'>('card');
  const [paper, setPaper] = useSetting<Paper>('paper', 'white');
  const [units, setUnits] = useState<string[]>(last?.units ?? []);
  const [memo, setMemo] = useState(last?.memo ?? ''), [nextDate, setNextDate] = useState(last?.nextDate ?? '');
  const [saved, setSaved] = useState<string | null>(null);
  const [printing, setPrinting] = useState<null | 'card' | 'sheet' | 'both'>(null);
  const [mask] = useMask(), [hwpxErr, setHwpxErr] = useState(false);

  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(null);
    window.addEventListener('afterprint', done);
    window.print();
    return () => window.removeEventListener('afterprint', done);
  }, [printing]);

  const head = (
    <section className="band tint"><div className="wrap">
      <p className="eyebrow">01 COUNSEL</p>
      <button className="link" style={{ paddingLeft: 0 }} onClick={() => nav(backTo(sid, params.get('back')))}>{back}</button>
      <h1 className="h1">상담카드</h1>
      <p className="desc">{tab === 'card' ? '진단과 처방을 처방전 한 장에 담아 건네요' : '처방 단원 문항을 골라 A4 학습지로 인쇄해요'}</p>
    </div></section>
  );
  if (!student) return (
    <main>{head}
      <section className="band panel"><div className="wrap"><div className="card stack" style={{ maxWidth: 560 }}>
        <h2 className="h3">상담카드를 만들 학생을 골라요</h2>
        <p className="desc">수능최저 차이 화면에서 학생을 고르고 상담카드 만들기를 눌러요</p>
        <button className="btn" onClick={() => nav('/minimum')}>수능최저 차이로 가기</button>
      </div></div></section>
    </main>
  );

  const weak = weakUnits(data, sid);
  const mock = latestMock(data, sid);
  const rows = targetRows(data, sid, mock, weak);
  const items = pickItems(data.bank, units);
  const v: View = { student, weak, mock, rows, units, memo, nextDate, items };
  const top = rows[0];
  const sheetEmpty = !items.length;

  const toggle = (u: string) => { setUnits(x => x.includes(u) ? x.filter(y => y !== u) : [...x, u]); setSaved(null); };
  const save = async () => {
    const rates = Object.fromEntries(weak.filter(w => units.includes(w.unit)).map(w => [w.unit, w.rate]));
    const rx: Prescription = { id: last?.date === today() ? last.id : `rx-${Date.now()}`, studentId: sid, units, preRates: rates, memo, date: today(), nextDate: nextDate || null, itemIds: items.map(i => i.id), recheckAssessmentId: null };
    try { await s.save('prescriptions', [...data.prescriptions.filter(p => p.id !== rx.id), rx]); setSaved(`${today()} 저장됨`); }
    catch { setSaved('이 기기에 저장하지 못했어요\n다시 눌러 주세요'); }
  };
  const exportHwpx = async () => {
    setHwpxErr(false);
    try {
      const bytes = await cardHwpx(cardDoc(v, mask ? maskName(student.name) : student.name));
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/hwp+zip' }));
      a.download = `상담카드_${student.id}_${today()}.hwpx`; // 파일 이름에는 학생 이름을 넣지 않는다
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch { setHwpxErr(true); }
  };
  const printBtns = (cls = '') => <>
    <button className={`btn ${cls}`} disabled={tab === 'sheet' && sheetEmpty} onClick={() => setPrinting(tab)}>인쇄</button>
    <button className={`btn primary ${cls}`} disabled={tab === 'sheet' && sheetEmpty} onClick={() => setPrinting(tab)}>PDF로 저장</button>
  </>;

  return (
    <main>
      {head}
      <section className="band tint" style={{ paddingTop: 0 }}><div className="wrap stack">
        <p className="row"><span className="title"><Name student={student} /></span><span className="caption">{student.id}</span><MaskTag /></p>
        <p className="row body-sm"><AiroTag />{weak.length ? weak.slice(0, 3).map(w => `${w.unit} ${w.rate}%`).join(' · ') : '강원아이로 평가 결과가 없어요'}</p>
        <p className="row body-sm">
          {!mock ? <>모의고사 등급표가 없어요 <Chip verdict="자료 부족" /></>
            : !top ? <>목표 전형 기준이 없어요 <Chip verdict="자료 부족" /></>
            : <>1순위 {top.target.university} · {top.target.unit} <Chip verdict={top.judged.verdict} />{top.gap && <span>모자란 등급 {top.gap.short}</span>}</>}
          <Unchecked />
        </p>
      </div></section>

      <section className="band panel"><div className="wrap counsel-grid">
        <div>
          <p className="eyebrow">02 PREVIEW</p>
          <div className="seg" role="group" aria-label="미리보기">
            <button aria-pressed={tab === 'card'} onClick={() => setTab('card')}>상담카드</button>
            <button aria-pressed={tab === 'sheet'} onClick={() => setTab('sheet')}>학습지</button>
          </div>
          <p className="caption muted" style={{ margin: '12px 0 8px' }}>인쇄되는 모습 그대로예요 · A4 1장</p>
          {tab === 'card' ? <RxCard v={v} paper={paper} /> : <Sheet v={v} />}
        </div>

        <div className="stack">
          <div className="card stack">
            <p className="eyebrow">03 EXPORT</p>
            <h2 className="h3">인쇄·저장</h2>
            <p className="desc body-sm">지금 보고 있는 {tab === 'card' ? '상담카드를' : '학습지를'} A4로 내보내요</p>
            <div className="stack desktop-only">{printBtns('block')}</div>
            {tab === 'sheet' && sheetEmpty && <p className="caption">담긴 문항이 없어요</p>}
            <p className="caption muted">인쇄 창의 대상에서 PDF로 저장을 골라요</p>
            <button className="btn block" disabled={sheetEmpty} onClick={() => setPrinting('both')}>둘 다 인쇄</button>
            <p className="caption muted">{sheetEmpty ? '학습지에 담긴 문항이 없어요' : '상담카드 1쪽 + 학습지 1쪽'}</p>
            <p className="label">종이 색 · 상담카드에만</p>
            <div className="swatches" role="group" aria-label="종이 색">
              {PAPERS.map(([p, name]) => (
                <div key={p} style={{ textAlign: 'center' }}>
                  <button className="swatch" aria-pressed={paper === p} aria-label={name} disabled={tab === 'sheet'} style={{ background: p === 'white' ? 'var(--canvas)' : `var(--paper-${p})` }} onClick={() => setPaper(p)}>{paper === p ? '✓' : ''}</button>
                  <p className="caption">{name}</p>
                </div>
              ))}
            </div>
            <p className="caption muted">{tab === 'sheet' ? '학습지는 흰색으로 고정돼요' : '흑백 프린터에서는 옅은 회색 바탕으로 나와요'}</p>
            <button className="btn block" onClick={() => void exportHwpx()}>HWPX로 내보내기</button>
            <p className="caption muted">{hwpxErr ? '파일을 만들지 못했어요\n다시 눌러 주세요' : '상담카드를 한글 문서(함초롬돋움 서식표)로 받아요'}</p>
            <p className="caption muted">교내 수업용으로만 인쇄해요{'\n'}문항마다 출처가 함께 나가요</p>
          </div>

          <div className="card stack">
            <p className="eyebrow">04 PRESCRIPTION</p>
            <h2 className="h3">처방과 문항</h2>
            <p className="desc body-sm">처방 단원을 고르면 교사 문항 은행에서 검토를 마친 문항이 담겨요</p>
            {weak.length ? weak.map(w => {
              const n = items.filter(i => i.unit === w.unit).length;
              return (
                <div key={w.assessmentId}>
                  <button className="unit-row" aria-pressed={units.includes(w.unit)} onClick={() => toggle(w.unit)}>
                    <span className="check" aria-hidden="true">{units.includes(w.unit) ? '✓' : ''}</span>
                    <span className="grow">{w.unit}</span><span className="caption">담긴 문항 {n}</span>
                  </button>
                  {units.includes(w.unit) && !n && data.bank.length > 0 && <p className="caption muted" style={{ paddingLeft: 38 }}>이 단원 문항이 문항 은행에 없어요</p>}
                </div>
              );
            }) : <p className="caption">고를 취약 단원이 없어요{'\n'}강원아이로 학생별 결과를 붙여넣으면 채워져요</p>}
            {!data.bank.length && (
              <div className="value-box stack">
                <p className="body-sm">문항 은행에 문항이 없어요</p>
                <p className="caption muted">가진 문항 파일을 올려 문항으로 나누면 여기서 담을 수 있어요</p>
                <button className="btn" onClick={() => nav('/bank?from=counsel')}>문항 파일 올리기</button>
              </div>
            )}
            <label className="label" htmlFor="memo">메모</label>
            <textarea id="memo" className="input" value={memo} onChange={e => { setMemo(e.target.value); setSaved(null); }} />
            <p className="caption muted" style={{ textAlign: 'right' }}>{memo.length}자</p>
            <label className="label" htmlFor="next">다음 상담</label>
            <input id="next" className="input" type="date" value={nextDate} onChange={e => { setNextDate(e.target.value); setSaved(null); }} />
            <button className="btn block" onClick={save}>처방 저장</button>
            <p className="caption" role="status">{saved ?? '이 기기에만 저장돼요'}</p>
          </div>
        </div>
      </div></section>

      <div className="mobile-bar">{printBtns()}</div>

      {printing && <PrintPortal>{printing !== 'sheet' && <RxCard v={v} paper={paper} />}{printing !== 'card' && <Sheet v={v} />}</PrintPortal>}
    </main>
  );
}

const PrintPortal = ({ children }: { children: ReactNode }) => createPortal(<div className="print-root">{children}</div>, document.getElementById('root')!);
