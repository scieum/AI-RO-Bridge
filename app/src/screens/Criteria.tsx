import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { applyTo, linkOf, sourceText, summary, toCriterion, type Draft, type Link, type RefEntry, type RefIndex, type RefPackage, type RefRow, type RefRule } from '../domain/criteria';
import { byStudentId, classOf, CORE, type Core, type CriterionSource, type SavedCriterion } from '../domain/types';
import { useData, useSession, useSetting } from '../store/session';
import { Confirm, Name, Unchecked } from '../ui';

/** 기준 라이브러리(F10·F17) — runs/2026-12-04-기준라이브러리/plan/02-spec.md. 이 화면은 판정하지 않는다. */

const BASE = './data/minimum-references/';
const today = () => new Date().toLocaleDateString('sv-SE');
const narrow = () => window.matchMedia('(max-width: 899px)').matches;
const SHORT: Record<Core, string> = { 국어: '국', 수학: '수', 영어: '영', 탐구: '탐' };
const Dash = () => <span className="faint">—</span>;

// 앱에 담긴 U:NAVI 참고자료. 같은 출처(앱 파일)만 읽고 외부로는 요청하지 않는다(결정 ⑥).
let indexP: Promise<RefIndex> | null = null;
const pkgP = new Map<string, Promise<RefPackage>>();
const loadIndex = (): Promise<RefIndex> => (indexP ??= fetch(BASE + 'index.json').then(r => r.json()));
const loadPkg = (e: Pick<RefEntry, 'package_id' | 'file'>): Promise<RefPackage> => {
  if (!pkgP.has(e.package_id)) pkgP.set(e.package_id, fetch(BASE + e.file).then(r => r.json()));
  return pkgP.get(e.package_id)!;
};
const pages = (p: number[]) => `${p.join(', ')}쪽`;

interface Editing { id: string | null; draft: Draft; source: CriterionSource; ruleText?: { link: Link; sentences: string[] } }
const blank = (university = ''): Draft => ({ university, unit: '', areas: [], count: '', sum: '', must: [], tamgu: 'best', history: '' });
const fromSaved = (c: SavedCriterion): Editing => ({
  id: c.id, source: c.source,
  draft: { university: c.university, unit: c.unit, areas: c.criterion.areas, count: String(c.criterion.count), sum: String(c.criterion.sum), must: [c.criterion.required, c.criterion.also].filter((a): a is Core => !!a), tamgu: c.criterion.tamgu, history: c.criterion.history_max === null ? '' : String(c.criterion.history_max) },
});

export function Criteria() {
  const data = useData(), s = useSession(), nav = useNavigate(), [params] = useSearchParams();
  const [edit, setEdit] = useState<Editing | null>(null);
  const [panel, setPanel] = useState<'find' | 'apply' | null>(null);
  const [savedOn, setSavedOn] = useState<string | null>(null);
  const list = useMemo(() => [...data.criteria].sort((a, b) => b.savedAt.localeCompare(a.savedAt) || b.id.localeCompare(a.id)), [data.criteria]);
  const chosen = edit?.id ? list.find(c => c.id === edit.id) ?? null : null;
  const back = params.get('from');

  const open = (e: Editing | null) => { setEdit(e); setSavedOn(null); if (panel === 'apply' && !e?.id) setPanel(null); };
  const startNew = (source: CriterionSource = { kind: 'teacher', text: '' }, draft = blank(), ruleText?: Editing['ruleText']) => { open({ id: null, draft, source, ruleText }); setPanel(null); };
  const save = async (e: Editing) => {
    const criterion = toCriterion(e.draft);
    if (!criterion) return;
    const id = e.id ?? `c-${Date.now().toString(36)}`;
    const item: SavedCriterion = { id, university: e.draft.university.trim(), unit: e.draft.unit.trim(), criterion, source: e.source, savedAt: today() };
    await s.replaceAll({ ...data, criteria: [...data.criteria.filter(c => c.id !== id), item] });
    setEdit({ ...e, id }); setSavedOn(item.savedAt);
  };
  const remove = async (id: string) => { await s.replaceAll({ ...data, criteria: data.criteria.filter(c => c.id !== id) }); setEdit(null); if (panel === 'apply') setPanel(null); };

  const editor = edit && <Editor key={edit.id ?? 'new'} e={edit} savedOn={savedOn} onChange={setEdit} onSave={save} onRemove={remove} onClose={() => open(null)} onFind={() => setPanel('find')} />;
  const mobileEdit = edit && narrow();

  return (
    <main>
      <section className="band tint">
        <div className="wrap">
          {back === 'min' && <button className="link" style={{ paddingLeft: 0 }} onClick={() => nav('/minimum')}>← 수능최저 차이</button>}
          {back === 'student' && <button className="link" style={{ paddingLeft: 0 }} onClick={() => nav(-1)}>← 학생</button>}
          <p className="eyebrow">01 LIBRARY</p>
          <h1 className="h1">수능최저 기준</h1>
          <p className="desc">목표 전형 기준을 저장해 두고 여러 학생에게 한 번에 넣어요</p>
          <div className="row" style={{ marginTop: 8 }}>
            <span className="caption muted">기준 값은 교사가 모집요강을 보고 입력해요{'\n'}U:NAVI 참고자료로 원문 쪽수를 찾을 수 있어요</span>
            <Unchecked />
          </div>
        </div>
      </section>

      <section className="band panel">
        <div className="wrap">
          {mobileEdit ? <>
            <button className="link" style={{ paddingLeft: 0 }} onClick={() => open(null)}>← 목록</button>
            {panel === 'find' ? <Finder onPick={startNew} onClose={() => setPanel(null)} /> : editor}
          </> : <>
            <p className="eyebrow">02 CRITERIA</p>
            <h2 className="h2">저장한 기준</h2>
            <p className="desc">{narrow() ? '줄을 누르면 고쳐요' : '행을 고르면 바로 아래에서 고쳐요'}</p>
            <div className="seg" style={{ marginTop: 16 }}>
              <button aria-pressed="true">내 기준</button>
              <button disabled className="faint">검수된 기준 <span className="tag" style={{ marginLeft: 6 }}>P2 예정</span></button>
            </div>
            <div className="row between crit-head">
              <span className="caption muted">총 {list.length}개</span>
              <div className="row crit-actions">
                <button className="btn" onClick={() => setPanel(panel === 'find' ? null : 'find')}>{panel === 'find' ? '찾기 닫기' : 'U:NAVI 원문에서 찾기'}</button>
                <button className="btn" onClick={() => startNew()}>새 기준 만들기</button>
                {panel === 'apply' ? <button className="btn" onClick={() => setPanel(null)}>적용 닫기</button>
                  : <button className="btn primary" disabled={!chosen} onClick={() => setPanel('apply')}>학생에게 적용</button>}
              </div>
            </div>
            {!chosen && panel !== 'apply' && list.length > 0 && <p className="caption muted" style={{ textAlign: 'right' }}>저장한 기준을 고르면 넣을 수 있어요</p>}
            {panel === 'find' && <Finder onPick={startNew} onClose={() => setPanel(null)} />}
            {panel === 'apply' && chosen && <Apply c={chosen} />}

            {!list.length && !edit ? (
              <div className="card" style={{ marginTop: 16 }}>
                <h3 className="h3">저장한 기준이 없어요</h3>
                <p className="desc">모집요강 근거를 찾아 첫 기준을 만들어요</p>
                <div className="row" style={{ marginTop: 16 }}>
                  <button className="btn" onClick={() => setPanel('find')}>U:NAVI 원문에서 찾기</button>
                  <button className="btn" onClick={() => startNew()}>직접 만들기</button>
                </div>
              </div>
            ) : (
              <div className="card" style={{ marginTop: 16, padding: 0 }}>
                <table className="first crit-table desktop-only">
                  <thead><tr>{['', '대학', '모집단위·전형', '반영 영역', '개수', '등급 합', '한국사', '출처', '표시'].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
                  <tbody>
                    {edit && !edit.id && <>
                      <tr className="sel"><td className="caption muted">00</td><td className="title">{edit.draft.university || <Dash />}</td><td className="body-sm">{edit.draft.unit || <Dash />}</td>
                        <td><Dash /></td><td><Dash /></td><td><Dash /></td><td><Dash /></td><td className="body-sm"><SourceCell s={edit.source} /></td><td><div className="row"><Unchecked /><span className="tag outline">저장 전</span></div></td></tr>
                      <tr><td colSpan={9} className="crit-form">{editor}</td></tr>
                    </>}
                    {list.map((c, i) => {
                      const on = edit?.id === c.id;
                      return [
                        <tr key={c.id} className={on ? 'sel' : undefined} tabIndex={0} onClick={() => open(on ? null : fromSaved(c))} onKeyDown={k => k.key === 'Enter' && open(on ? null : fromSaved(c))}>
                          <td className="caption muted">{String(i + 1).padStart(2, '0')}</td>
                          <td className="title">{c.university}</td><td className="body-sm">{c.unit}</td>
                          <td>{c.criterion.areas.map(a => SHORT[a]).join('·')}</td><td>{c.criterion.count}개</td><td>합 {c.criterion.sum}</td>
                          <td>{c.criterion.history_max === null ? <Dash /> : `${c.criterion.history_max} 이내`}</td>
                          <td className="body-sm"><SourceCell s={c.source} /></td><td><Unchecked /></td>
                        </tr>,
                        on && <tr key={c.id + '-form'}><td colSpan={9} className="crit-form">{editor}</td></tr>,
                      ];
                    })}
                  </tbody>
                </table>
                <div className="mobile-only">
                  {list.map((c, i) => (
                    <button key={c.id} className="pick" onClick={() => open(fromSaved(c))}>
                      <span className="caption muted">{String(i + 1).padStart(2, '0')}</span>
                      <span className="stack" style={{ flex: 1 }}>
                        <span className="title">{c.university}</span>
                        <span className="body-sm">{c.unit}</span>
                        <span className="body-sm muted">{summary(c.criterion)}</span>
                        <span className="row"><Unchecked /><span className="tag muted">{c.source.kind === 'unavi' ? 'U:NAVI 근거' : c.source.text.trim() ? '교사 입력' : '출처 없음'}</span></span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>}
        </div>
      </section>
    </main>
  );
}

function SourceCell({ s }: { s: CriterionSource }) {
  if (s.kind === 'unavi') return <>U:NAVI · PDF {pages(s.pages)}</>;
  return s.text.trim() ? <>교사 입력</> : <span className="tag">출처 없음</span>;
}

function Editor({ e, savedOn, onChange, onSave, onRemove, onClose, onFind }: {
  e: Editing; savedOn: string | null; onChange: (e: Editing) => void; onSave: (e: Editing) => void; onRemove: (id: string) => void; onClose: () => void; onFind: () => void;
}) {
  const d = e.draft, set = (p: Partial<Draft>) => onChange({ ...e, draft: { ...d, ...p } });
  const [ask, setAsk] = useState(false);
  const c = toCriterion(d), hasTamgu = d.areas.includes('탐구');
  const must = d.must.filter(a => d.areas.includes(a));
  const toggleArea = (a: Core) => set({ areas: d.areas.includes(a) ? d.areas.filter(x => x !== a) : CORE.filter(x => x === a || d.areas.includes(x)) });
  const toggleMust = (a: Core) => set({ must: must.includes(a) ? must.filter(x => x !== a) : [...must, a] });
  const num = (v: string) => v.replace(/[^\d]/g, '');

  return (
    <div className="card" style={{ borderTop: '1px solid var(--hairline)' }}>
      <p className="eyebrow">05 EDIT</p>
      <div className="row between">
        <h3 className="h3">{e.id || d.university ? `${d.university || '새 기준'}${d.unit ? ` · ${d.unit}` : ''}` : '새 기준'}</h3>
        <div className="row"><Unchecked /><button className="link" onClick={onClose}>접기</button></div>
      </div>
      <div className="input-grid" style={{ marginTop: 16 }}>
        <div className="stack">
          <p className="title">모집요강 근거</p>
          {e.source.kind === 'unavi' ? <Evidence s={e.source} known={e.ruleText} />
            : <>
              <label className="field"><span className="label">출처</span>
                <input className="input" placeholder="모집요강 링크나 문서 이름" value={e.source.text} onChange={x => onChange({ ...e, source: { kind: 'teacher', text: x.target.value } })} />
              </label>
              <p className="caption muted">글자로만 저장돼요{'\n'}앱이 링크를 열지 않아요</p>
              {!e.source.text.trim() && <span className="tag">출처 없음</span>}
            </>}
          <button className="link blue" style={{ paddingLeft: 0 }} onClick={onFind}>U:NAVI 원문에서 찾기</button>
        </div>
        <div className="crit-fields">
          {e.source.kind === 'unavi' && <p className="caption muted">왼쪽 PDF를 보고 채워요{'\n'}U:NAVI 자료에는 영역·개수·등급 합이 들어 있지 않아요</p>}
          <label className="field"><span className="label">대학</span><input className="input" placeholder="대학 이름" value={d.university} onChange={x => set({ university: x.target.value })} /></label>
          <label className="field"><span className="label">모집단위·전형</span><input className="input" placeholder="예: 학생부교과 · 지역인재" value={d.unit} onChange={x => set({ unit: x.target.value })} /></label>
          <div className="field"><span className="label">반영 영역</span>
            <div className="row">{CORE.map(a => <button key={a} className={`btn area-pick${d.areas.includes(a) ? ' on' : ''}`} aria-pressed={d.areas.includes(a)} onClick={() => toggleArea(a)}>{d.areas.includes(a) && '✓ '}{a}</button>)}</div>
          </div>
          <div className="row" style={{ gap: 24 }}>
            <label className="field"><span className="label">반영 개수</span><span className="row"><input className="input" inputMode="numeric" style={{ width: 96 }} value={d.count} onChange={x => set({ count: num(x.target.value) })} />개</span></label>
            <label className="field"><span className="label">등급 합</span><span className="row">합<input className="input" inputMode="numeric" style={{ width: 96 }} value={d.sum} onChange={x => set({ sum: num(x.target.value) })} />이내</span></label>
          </div>
          <div className="field"><span className="row between"><span className="label">필수 영역</span><span className="caption muted">{must.length}/2</span></span>
            {d.areas.length ? <div className="row">{d.areas.map(a => <button key={a} className={`btn area-pick${must.includes(a) ? ' on' : ''}`} aria-pressed={must.includes(a)} disabled={!must.includes(a) && must.length >= 2} onClick={() => toggleMust(a)}>{must.includes(a) && '✓ '}{a}</button>)}</div>
              : <p className="caption faint">반영 영역을 먼저 골라요</p>}
          </div>
          <div className="field"><span className="label">탐구 반영 방식</span>
            <div className="seg"><button aria-pressed={d.tamgu === 'best'} disabled={!hasTamgu} onClick={() => set({ tamgu: 'best' })}>상위 1과목</button><button aria-pressed={d.tamgu === 'avg'} disabled={!hasTamgu} onClick={() => set({ tamgu: 'avg' })}>2과목 평균</button></div>
            <p className="caption muted">2과목 평균이면 한 과목이 빠진 학생은 계산하지 않아요</p>
          </div>
          <label className="field"><span className="label">한국사</span><span className="row"><input className="input" inputMode="numeric" style={{ width: 96 }} value={d.history} onChange={x => set({ history: num(x.target.value) })} />등급 이내</span>
            <span className="caption muted">합과 따로 봐요 · 비우면 한국사 기준 없음</span></label>
        </div>
      </div>
      <div style={{ borderTop: '1px solid var(--hairline-soft)', marginTop: 24, paddingTop: 16 }} className="stack">
        <div><p className="label">저장될 기준</p>{c ? <p>{summary(c)}</p> : <p className="faint">빈 칸을 채우면 여기에 보여요</p>}</div>
        <div><p className="label">저장될 출처</p><p className="body-sm">{sourceText(e.source)}</p></div>
        {ask && e.id ? <Confirm text="정말 지울까요? 학생 목표에 넣은 기준은 그대로 남아요" onYes={() => onRemove(e.id!)} onNo={() => setAsk(false)} />
          : <div className="row between">
            <div>
              <button className="btn" style={{ width: 120 }} disabled={!c} onClick={() => onSave(e)}>저장</button>
              <p className="caption muted">{!c ? '빈 칸을 채우면 저장돼요' : savedOn ? `${savedOn} 저장됨` : '이 기기에만 저장돼요'}</p>
            </div>
            {e.id ? <button className="link muted" onClick={() => setAsk(true)}>이 기준 지우기</button> : <button className="link muted" onClick={onClose}>만들기 취소</button>}
          </div>}
      </div>
    </div>
  );
}

/** 저장된 U:NAVI 출처의 근거 블록. 연결 상태·원문 문장은 앱에 담긴 자료에서 다시 읽어 화면에만 보인다. */
function Evidence({ s, known }: { s: Extract<CriterionSource, { kind: 'unavi' }>; known?: Editing['ruleText'] }) {
  const [info, setInfo] = useState(known ?? null);
  useEffect(() => {
    if (known) return;
    let live = true;
    loadIndex().then(i => i.entries.find(x => x.package_id === s.packageId)).then(e => e && loadPkg(e)).then(p => {
      const row = p?.rows.find(r => r.program === s.program && r.unit === s.unit && r.round === s.round);
      const rule = p?.rules.find(r => r.id === s.ruleId);
      if (live && row && p) setInfo({ link: linkOf(row, p.rules), sentences: rule?.sentences ?? [] });
    }).catch(() => undefined);
    return () => { live = false; };
  }, [s, known]);
  return (
    <div className="stack">
      <div className="row"><span className="tag">U:NAVI 근거</span><span className="tag outline">draft · 검수 전</span>{info && <span className="tag">{info.link}</span>}</div>
      <p className="body-sm">{s.university} {s.campus} · {s.year}학년도<br />{s.program} · {s.unit} · {s.round}</p>
      <RuleBlock id={s.ruleId} url={s.url} pg={s.pages} sentences={info?.sentences ?? []} checked={s.checkedAt} />
      <p className="caption muted">U:NAVI 참고자료는 검수 전이라 판정에 그대로 쓰지 않아요{'\n'}기준 값은 원문을 보고 직접 넣어요</p>
    </div>
  );
}

function RuleBlock({ id, url, pg, sentences, checked, children }: { id: string; url: string; pg: number[]; sentences: string[]; checked: string; children?: ReactNode }) {
  return (
    <div className="stack">
      <p className="caption muted">규칙 {id}</p>
      <a className="link blue" style={{ paddingLeft: 0, display: 'inline-flex', alignItems: 'center' }} href={url} target="_blank" rel="noreferrer noopener">PDF {pages(pg)} 새 탭에서 열기 ↗</a>
      {sentences.length ? sentences.map((t, i) => <p key={i} className="body-sm quote">{t}</p>)
        : <p className="caption muted">원문 문장이 없어요{'\n'}PDF {pages(pg)}에서 확인해요</p>}
      <p className="caption muted">수집일 {checked}</p>
      {children}
    </div>
  );
}

const Step = ({ n, title, done, summaryText, onChange, children }: { n: number; title: string; done: boolean; summaryText: string; onChange: () => void; children: ReactNode }) => (
  <div className="finder-col">
    <p className="label">{n} {title}</p>
    {done && narrow() ? <div className="row between"><span className="body-sm">✓ {summaryText}</span><button className="link blue" onClick={onChange}>바꾸기</button></div> : children}
  </div>
);
const Line = ({ on, onClick, left, right }: { on: boolean; onClick: () => void; left: string; right?: ReactNode }) => (
  <button className="pick finder-line" aria-pressed={on} onClick={onClick}><span style={{ flex: 1 }}>{on && '✓ '}{left}</span>{right && <span className="right">{right}</span>}</button>
);

function Finder({ onPick, onClose }: { onPick: (s: CriterionSource, d: Draft, t?: Editing['ruleText']) => void; onClose: () => void }) {
  const [index, setIndex] = useState<RefIndex | null>(null), [failed, setFailed] = useState(false);
  const [q, setQ] = useState(''), [entry, setEntry] = useState<RefEntry | null>(null), [pkg, setPkg] = useState<RefPackage | null>(null);
  const [prog, setProg] = useState<string | null>(null), [row, setRow] = useState<RefRow | null>(null);
  useEffect(() => { loadIndex().then(setIndex, () => setFailed(true)); }, []);
  useEffect(() => { setPkg(null); if (entry) loadPkg(entry).then(setPkg, () => setFailed(true)); }, [entry]);

  const hits = index && q.trim() ? index.entries.filter(e => `${e.university} ${e.campus}`.includes(q.trim())) : [];
  const progs = pkg ? [...new Map(pkg.rows.map(r => [`${r.program_id}|${r.round}`, r])).values()] : [];
  const units = pkg && prog ? pkg.rows.filter(r => `${r.program_id}|${r.round}` === prog) : [];
  const link = row && pkg ? linkOf(row, pkg.rules) : null;
  const rules: RefRule[] = row && pkg ? row.rule_ids.map(id => pkg.rules.find(r => r.id === id)!).filter(Boolean) : [];
  const direct = (name = '') => onPick({ kind: 'teacher', text: '' }, blank(name));
  const make = (r: RefRule) => {
    if (!entry || !row) return;
    onPick({ kind: 'unavi', packageId: entry.package_id, university: entry.university, campus: entry.campus, year: entry.admission_year, program: row.program, unit: row.unit, round: row.round, ruleId: r.id, url: r.evidence.url, pages: r.evidence.pages, checkedAt: r.evidence.checked_at },
      { ...blank(`${entry.university} ${entry.campus}`), unit: `${row.unit} · ${row.program}(${row.round})` }, { link: link!, sentences: r.sentences });
  };
  const ahead = <p className="caption muted">앞 단계를 먼저 골라요</p>;

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <p className="eyebrow">03 SOURCE</p>
      <div className="row between"><h3 className="h3">U:NAVI 원문에서 찾기</h3><button className="link" onClick={onClose}>닫기</button></div>
      <p className="desc">대학 → 전형 → 모집단위를 고르면 모집요강 쪽수를 보여 줘요{'\n'}기준 값은 원문을 보고 직접 넣어요</p>
      <div className="band tint" style={{ padding: 12, marginTop: 12 }}>
        <div className="row"><span className="tag outline">draft · 검수 전</span><span className="body-sm">U:NAVI 참고자료는 검수 전이라 판정에 그대로 쓰지 않아요</span></div>
        {index && <p className="caption muted">U:NAVI 참고자료(2028학년도, 준비일 {index.prepared_at})를 앱에 담아 왔어요 · 대학·캠퍼스 {index.entries.length}곳</p>}
        <p className="caption muted">학생 자료는 이 기기 밖으로 나가지 않아요</p>
      </div>
      {failed && <p className="body-sm" style={{ marginTop: 12 }}>참고자료를 읽지 못했어요{'\n'}앱을 새로 고쳐 다시 열어요</p>}
      <div className="finder" style={{ marginTop: 16 }}>
        <Step n={1} title="대학·캠퍼스" done={!!entry} summaryText={entry ? `${entry.university} · ${entry.campus}` : ''} onChange={() => { setEntry(null); setProg(null); setRow(null); }}>
          <input className="input" placeholder="대학 이름" value={q} onChange={x => setQ(x.target.value)} />
          <div className="finder-list">
            {q.trim() && index && !hits.length && <div className="stack" style={{ padding: 8 }}>
              <p className="body-sm">“{q.trim()}”와 맞는 대학이 없어요</p><p className="caption muted">U:NAVI 참고자료에 있는 2028학년도 대학·캠퍼스만 찾아요</p>
              <button className="btn" onClick={() => direct()}>직접 만들기</button></div>}
            {hits.map(e => <Line key={e.package_id} on={entry?.package_id === e.package_id} onClick={() => { setEntry(e); setProg(null); setRow(null); }} left={`${e.university} · ${e.campus}`} right={e.rules ? undefined : '근거 연결 없음'} />)}
          </div>
        </Step>
        <Step n={2} title="전형" done={!!prog} summaryText={units[0] ? `${units[0].program} · ${units[0].round}` : ''} onChange={() => { setProg(null); setRow(null); }}>
          {!entry ? ahead : !pkg ? <p className="caption muted">읽는 중…</p>
            : !pkg.rules.length ? <div className="stack"><p className="body-sm">이 대학·캠퍼스 자료에는 수능최저 근거가 아직 연결되지 않았어요</p><p className="caption muted">모집요강을 직접 보고 기준을 만들어요</p><button className="btn" onClick={() => direct(`${entry.university} ${entry.campus}`)}>직접 만들기</button></div>
            : <div className="finder-list">{progs.map(r => { const k = `${r.program_id}|${r.round}`; return <Line key={k} on={prog === k} onClick={() => { setProg(k); setRow(null); }} left={r.program} right={r.round} />; })}</div>}
        </Step>
        <Step n={3} title="모집단위" done={!!row} summaryText={row?.unit ?? ''} onChange={() => setRow(null)}>
          {!prog || !pkg ? ahead : <div className="finder-list">{units.map(r => <Line key={r.unit_id} on={row?.unit_id === r.unit_id} onClick={() => setRow(r)} left={r.unit} right={<span className="tag muted">{linkOf(r, pkg.rules)}</span>} />)}</div>}
        </Step>
      </div>
      {row && entry && link && (
        <div className="band panel" style={{ padding: 16, marginTop: 16 }}>
          <div className="card">
            <div className="row"><span className="title">{entry.university} {entry.campus} · {row.program} · {row.unit} · {row.round}</span><span className="tag">{link}</span><span className="tag outline">draft · 검수 전</span></div>
            {link === '명시적 보류' && <><p className="body-sm" style={{ marginTop: 8 }}>U:NAVI가 이 모집단위의 분류를 보류했어요</p>{row.pending.map((p, i) => <p key={i} className="caption muted">{p.reason}</p>)}</>}
            {link === '미적용' && <p className="body-sm" style={{ marginTop: 8 }}>U:NAVI 참고자료에는 이 모집단위에 수능최저가 적용되지 않는 것으로 되어 있어요{'\n'}검수 전 자료예요</p>}
            {!rules.length ? <div className="stack" style={{ marginTop: 8 }}>
              <p className="body-sm">이 모집단위에 이어진 모집요강 근거가 없어요</p>
              <p className="caption muted">수능최저가 없는지, 아직 분류하지 않았는지는 모집요강에서 확인해요</p>
              <button className="btn" onClick={() => direct(`${entry.university} ${entry.campus}`)}>근거 없이 직접 만들기</button>
            </div> : rules.map((r, i) => (
              <div key={r.id} style={{ marginTop: 16 }} className="row" >
                {rules.length > 1 && <span className="caption muted" style={{ alignSelf: 'flex-start' }}>{String(i + 1).padStart(2, '0')}</span>}
                <div style={{ flex: 1 }}>
                  <RuleBlock id={r.id} url={r.evidence.url} pg={r.evidence.pages} sentences={r.sentences} checked={r.evidence.checked_at}>
                    {link === '미적용' ? <button className="link blue" style={{ paddingLeft: 0 }} onClick={() => make(r)}>그래도 직접 만들기</button>
                      : <button className="btn" onClick={() => make(r)}>이 근거로 기준 만들기</button>}
                  </RuleBlock>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Apply({ c }: { c: SavedCriterion }) {
  const data = useData(), s = useSession(), nav = useNavigate();
  const [lastClass, setLastClass] = useSetting<string | null>('lastClass', null);
  const classes = [...new Set(data.students.map(x => classOf(x.id)))].sort((a, b) => byStudentId(`${a}-0`, `${b}-0`));
  const cls = lastClass && classes.includes(lastClass) ? lastClass : classes[0];
  const students = data.students.filter(x => classOf(x.id) === cls).sort((a, b) => byStudentId(a.id, b.id));
  const [picked, setPicked] = useState<string[]>([]), [done, setDone] = useState<string | null>(null);
  const first = (sid: string) => data.targets.filter(t => t.studentId === sid).sort((a, b) => a.rank - b.rank)[0];
  const all = students.length > 0 && students.every(x => picked.includes(x.id));
  const toggle = (id: string) => setPicked(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id]);
  const run = async () => {
    const r = applyTo(data, c, picked, today());
    await s.replaceAll({ ...data, targets: r.targets });
    setDone(`${r.added}명에게 넣었어요 · ${today()}${r.full.length ? ` · 목표가 이미 3개인 ${r.full.length}명은 건너뛰었어요` : ''}`); setPicked([]);
  };

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <p className="eyebrow">04 APPLY</p>
      <h3 className="h3">학생에게 넣기</h3>
      <p className="desc">{c.university} · {c.unit}을 고른 학생의 목표 전형에 넣어요{'\n'}판정은 수능최저 차이 화면에서 봐요</p>
      {!data.students.length || !students.length ? <div className="stack" style={{ marginTop: 16 }}>
        <p className="body-sm">이 학급 학생 자료가 없어요</p><p className="caption muted">모의고사 등급표를 붙여넣으면 학생이 보여요</p>
        <button className="btn" onClick={() => nav('/input?kind=mock')}>등급표 붙여넣기</button>
      </div> : <>
        <select className="input" style={{ width: 160, marginTop: 16 }} value={cls} onChange={x => { setLastClass(x.target.value); setPicked([]); setDone(null); }}>
          {classes.map(k => <option key={k} value={k}>{k.replace(/^(\d+)-(\d+)$/, '$1학년 $2반')}</option>)}
        </select>
        <div style={{ marginTop: 12 }}>
          <label className="check-row"><input type="checkbox" checked={all} onChange={() => setPicked(all ? [] : students.map(x => x.id))} /><span className="title" style={{ flex: 1 }}>전체</span><span className="caption muted">{students.length}명 중 {picked.length}명 고름</span></label>
          {students.map(x => {
            const t = first(x.id);
            return <label key={x.id} className="check-row"><input type="checkbox" checked={picked.includes(x.id)} onChange={() => toggle(x.id)} />
              <span className="title"><Name student={x} /></span><span className="caption">{x.id}</span>
              <span className="caption muted" style={{ marginLeft: 'auto' }}>{t ? `${t.university} · ${t.unit}` : '목표 없음'}</span></label>;
          })}
        </div>
        <button className="btn primary block" style={{ marginTop: 16 }} disabled={!picked.length} onClick={run}>{picked.length ? `${picked.length}명에게 적용` : '학생을 골라요'}</button>
        {done && <p className="caption muted" style={{ marginTop: 4 }}>{done} · <button className="link blue" onClick={() => nav('/minimum')}>수능최저 차이 보기</button></p>}
      </>}
    </div>
  );
}
