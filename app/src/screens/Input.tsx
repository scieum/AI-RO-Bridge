import { allCourses } from '../domain/curriculum';
import { useRef, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { maskName } from '../domain/backup';
import {
  cellsOfAssessment, cellsOfMocks, checkRow, FIELDS, KINDS, mergeStudents, parseTable, toAssessment, toMocks,
  type AssessmentInfo, type Cells, type Kind, type ReadyKind, type Status,
} from '../domain/importer';
import { examsByRecent } from '../domain/minimum';
import type { Area, Assessment, Data } from '../domain/types';
import { useData, useSession } from '../store/session';
import { AiroTag, Confirm, MaskTag, useMask } from '../ui';
import { XLSX_ERRORS, xlsxToText } from '../xlsx';

/** 자료 넣기(F1·F5) — runs/2026-12-04-자료넣기/plan/02-spec.md, 승인 안2. 붙여넣기 → 검토 → 반영. */

const AREAS: Area[] = ['국어', '수학', '영어', '탐구', '기타'];
const BLANK: AssessmentInfo = { name: '', subject: '', classId: '', unit: '', area: '수학', date: '', round: 1 };
type Edit = { type: 'assessment'; id: string } | { type: 'mock'; exam: string } | null;
type Filter = '전체' | '확인 필요' | '오류';
interface Done { count: number; title: string; to: string; toLabel: string }

const StatusTag = ({ s }: { s: Status }) => <span className={`tag ${s === '확인 필요' ? 'outline' : s === '오류' ? 'solid' : 'muted'}`}>{s}</span>;
function Field({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return <label className="field" style={wide ? { gridColumn: '1 / -1' } : undefined}><span className="label">{label}</span>{children}</label>;
}

export function Input({ onData }: { onData: () => void }) {
  const data = useData(), s = useSession(), nav = useNavigate(), [params] = useSearchParams(), [mask] = useMask();
  const [kind, setKind] = useState<Kind>(params.get('kind') === 'mock' ? 'mock' : 'airo-student');
  const [text, setText] = useState(''), [failed, setFailed] = useState(false);
  const [map, setMap] = useState<Record<string, string | null> | null>(null);
  const [rows, setRows] = useState<Cells[]>([]);
  const [info, setInfo] = useState<AssessmentInfo>(BLANK), [exam, setExam] = useState('');
  const [filter, setFilter] = useState<Filter>('전체'), [showMap, setShowMap] = useState(false);
  const [edit, setEdit] = useState<Edit>(null), [merge, setMerge] = useState<Assessment | null>(null);
  const [error, setError] = useState(''), [done, setDone] = useState<Done | null>(null);
  const [sampleBusy, setSampleBusy] = useState(false);
  const [view, setView] = useState<'paste' | 'review'>('paste');
  const [how, setHow] = useState<'paste' | 'excel'>('paste'), [fileName, setFileName] = useState(''), [fileErr, setFileErr] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false), [confirmDel, setConfirmDel] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null), top = useRef<HTMLDivElement>(null);

  const meta = KINDS.find(k => k.kind === kind)!, rk = kind as ReadyKind;
  const missing = map ? Object.keys(map).filter(k => map[k] === null) : [];
  const checks = meta.ready ? rows.map(r => checkRow(rk, r, info.classId, missing)) : [];
  const count = (st: Status) => checks.filter(c => c.status === st).length;
  const need = count('확인 필요'), errors = count('오류'), usable = rows.filter((_, i) => checks[i]?.status !== '오류');
  const step = done ? 3 : rows.length ? 2 : 1;
  const lacks = rk === 'mock' ? [!exam.trim() && '시험 이름'] : [!info.name.trim() && '평가 이름', !info.classId.trim() && '대상', !/^\d{4}-\d{2}-\d{2}$/.test(info.date) && '평가일'];
  const lacking = lacks.filter(Boolean).join('·');

  const reset = () => { setRows([]); setMap(null); setFailed(false); setEdit(null); setMerge(null); setError(''); setDone(null); setFilter('전체'); };
  const read = (t: string, k = kind) => {
    reset(); setText(t);
    if (!t.trim() || !KINDS.find(x => x.kind === k)!.ready) return;
    const p = parseTable(t, k as ReadyKind);
    if (!p.ok) return setFailed(true);
    setRows(p.rows); setMap(p.map); setView('review');
    setInfo(i => ({ ...i, ...p.info }));
  };
  const fresh = () => { read(''); setInfo(BLANK); setExam(''); setView('paste'); };
  const exploreSample = async () => {
    setSampleBusy(true);
    try {
      const next = s.startPreview();
      const assessment = next.assessments.find(a => a.sample)!;
      nav('/standards?' + new URLSearchParams({ class: assessment.classId, assessment: assessment.id }));
    } catch { setError('샘플 자료를 열지 못했어요. 다시 눌러 주세요.'); }
    finally { setSampleBusy(false); }
  };
  const pick = (k: Kind) => { setKind(k); if (k !== 'mock') setHow('paste'); read(text, k); };
  // 엑셀은 모의고사 .xlsx만(F11). 읽은 표는 붙여넣기와 같은 검토 표로 보낸다.
  const openXlsx = async (f: File | undefined) => {
    if (!f) return;
    setFileErr(''); setFileName(f.name);
    try {
      if (!/\.xlsx$/i.test(f.name)) throw new Error('type');
      if (f.size > 10_000_000) throw new Error('big');
      read(await xlsxToText(await f.arrayBuffer()));
    } catch (e) { reset(); setFileErr(XLSX_ERRORS[(e as Error).message] ?? XLSX_ERRORS.open); }
  };
  const setCell = (i: number, key: string, v: string) => setRows(rs => rs.map((r, j) => j === i ? { ...r, [key]: v } : r));
  const goTop = () => requestAnimationFrame(() => top.current?.scrollIntoView({ behavior: 'smooth' }));

  const save = async (next: Data, d: Done) => {
    try { await s.replaceAll(next); } catch { setError('이 기기에 저장하지 못했어요\n다시 눌러 주세요'); return; }
    setMerge(null); setEdit(null); setDone(d); goTop();
  };
  const apply = async (mode?: 'merge' | 'new') => {
    setError('');
    const students = mergeStudents(data.students, usable, info.classId);
    if (rk === 'mock') {
      const mocks = toMocks(exam.trim(), usable, info.classId), ids = new Set(mocks.map(m => m.id)), old = edit?.type === 'mock' ? edit.exam : null;
      return save({ ...data, students, mocks: [...data.mocks.filter(m => m.exam !== old && !ids.has(m.id)), ...mocks] },
        { count: mocks.length, title: exam.trim(), to: '/minimum', toLabel: '수능최저 차이 보기' });
    }
    // 같은 평가: 평가 이름·과목이 같으면 묻는다(설계서 확인 필요 E 기본값).
    const same = !edit && !mode && data.assessments.find(a => a.name.trim() === info.name.trim() && a.subject.trim() === info.subject.trim());
    if (same) return setMerge(same);
    const editing = edit?.type === 'assessment' ? data.assessments.find(a => a.id === edit.id) : undefined;
    let a: Assessment;
    if (mode === 'merge' && merge) a = { ...toAssessment(merge.id, info, usable, info.classId, merge), sample: undefined, name: merge.name, subject: merge.subject, classId: merge.classId, unit: merge.unit, area: merge.area, date: merge.date };
    else if (editing) a = toAssessment(editing.id, info, usable, info.classId, { ...editing, rows: editing.rows.filter(r => r.round !== info.round) }); // 고친 차수만 바꾼다
    else a = toAssessment(`a-${Date.now()}`, info, usable, info.classId);
    return save({ ...data, students, assessments: [...data.assessments.filter(x => x.id !== a.id), a] },
      { count: usable.length, title: `${a.name} · ${a.classId}`, to: `/diagnosis?class=${a.classId}&assessment=${a.id}&from=input`, toLabel: '진단 보기' });
  };

  const openAssessment = (a: Assessment) => {
    const round = Math.max(1, ...a.rows.map(r => r.round));
    reset(); setText(''); setKind('airo-student'); setView('review');
    setRows(cellsOfAssessment({ ...a, rows: a.rows.filter(r => r.round === round) }, data.students));
    setMap(Object.fromEntries(FIELDS['airo-student'].map(f => [f.key, f.label])));
    setInfo({ name: a.name, subject: a.subject, classId: a.classId, unit: a.unit, area: a.area, date: a.date, round });
    setEdit({ type: 'assessment', id: a.id }); goTop();
  };
  const openMock = (e: string) => {
    reset(); setText(''); setKind('mock'); setView('review'); setExam(e);
    setRows(cellsOfMocks(data.mocks.filter(m => m.exam === e), data.students));
    setMap(Object.fromEntries(FIELDS.mock.map(f => [f.key, f.label])));
    setEdit({ type: 'mock', exam: e }); goTop();
  };
  const remove = async (key: string) => {
    const [t, id] = [key.slice(0, 1), key.slice(2)];
    try {
      if (t === 'a') await s.save('assessments', data.assessments.filter(a => a.id !== id));
      else await s.save('mocks', data.mocks.filter(m => m.exam !== id));
      setConfirmDel(null);
    } catch { setError('이 기기에 저장하지 못했어요\n다시 눌러 주세요'); }
  };

  const recent = [
    ...[...data.assessments].sort((a, b) => b.date.localeCompare(a.date)).map(a => ({ key: `a:${a.id}`, airo: true, title: a.name, cap: `${a.classId} · ${a.rows.length}줄 · ${a.date}`, rowsN: a.rows.length, open: () => openAssessment(a) })),
    ...examsByRecent(data.mocks.map(m => m.exam)).map(e => { const n = data.mocks.filter(m => m.exam === e).length; return { key: `m:${e}`, airo: false, title: e, cap: `${n}명`, rowsN: n, open: () => openMock(e) }; }),
  ];
  const fields = meta.ready ? FIELDS[rk] : [];
  const shown = rows.map((r, i) => ({ r, i, c: checks[i] })).filter(x => filter === '전체' || x.c?.status === filter);
  const firstMissing = missing.find(k => rk === 'airo-student' && k === 'rate');

  return (
    <main ref={top}>
      <section className="band tint"><div className="wrap">
        <p className="eyebrow">01 IMPORT</p>
        <h1 className="h1">자료 관리</h1>
        {!s.preview && <button className="link blue" onClick={onData}>샘플 · 백업 · 복원 및 설정</button>}
        <p className="desc">강원아이로 화면 표나 모의고사 등급표를 붙여넣고, 검토한 뒤 반영해요</p>
        <div className="steps" aria-hidden="true">{[1, 2, 3].map(n => <i key={n} className={n < step ? 'past' : n === step ? 'now' : ''} />)}</div>
        <p className="label">{['넣기', '검토', '반영'].map((t, i) => <span key={t} className={i + 1 === step ? '' : 'muted'} style={{ marginRight: 12 }}>{i + 1 === step && '지금 · '}{i + 1} {t}</span>)}</p>
      </div></section>

      <section className="band panel"><div className="wrap input-grid" data-view={view}>
        <div className="paste-col">
          <div className="card">
            <p className="eyebrow">02 PASTE</p>
            <h3 className="h3">자료 넣기</h3>
            <Field label="자료 종류">
              <select className="input" value={kind} onChange={e => pick(e.target.value as Kind)}>
                {KINDS.map(k => <option key={k.kind} value={k.kind}>{k.label}{k.ready ? '' : ' (양식 확인 중)'}</option>)}
              </select>
            </Field>
            <p className="row" style={{ marginTop: 8 }}>{meta.airo && <AiroTag />}{!meta.ready && <span className="tag">양식 확인 중</span>}</p>
            {!meta.ready && <p className="caption muted">양식 샘플을 확인하는 중이라 아직 이 자료를 읽지 못해요</p>}
            <div className="tabs" role="tablist" style={{ marginTop: 16 }}>
              <button role="tab" aria-selected={how === 'paste'} onClick={() => setHow('paste')}>붙여넣기</button>
              <button role="tab" aria-selected={how === 'excel'} disabled={kind !== 'mock'} onClick={() => setHow('excel')}>엑셀 파일{kind !== 'mock' && <span className="caption">모의고사만</span>}</button>
              <button role="tab" aria-selected="false" disabled>캡처<span className="caption">P1 예정</span></button>
            </div>
            {how === 'excel' ? <>
              <ol className="body-sm steps-text">
                <li>학급 성적표 .xlsx 파일을 골라요</li>
                <li>첫 시트의 등급 표를 읽어 검토 표로 보내요</li>
              </ol>
              <input ref={picker} type="file" accept=".xlsx" hidden onChange={e => { void openXlsx(e.target.files?.[0]); e.target.value = ''; }} />
              <button className="btn block" onClick={() => picker.current?.click()}>{fileName ? '다른 파일 고르기' : '파일 고르기'}</button>
              {fileName && !fileErr && <p className="caption muted" style={{ marginTop: 8 }}>{fileName} · {text.split('\n').filter(l => l.trim()).length}줄</p>}
              {fileErr && <div className="fail-band"><p className="body-sm" style={{ fontWeight: 600 }}><span className="title">!</span> {fileErr}</p></div>}
              {failed && <div className="fail-band"><p className="body-sm" style={{ fontWeight: 600 }}><span className="title">!</span> 표를 찾지 못했어요{'\n'}첫 시트 첫 줄에 머리글(번호·이름·국어…)이 있는지 봐 주세요</p></div>}
              <p className="caption muted" style={{ marginTop: 8 }}>파일은 이 기기 밖으로 나가지 않아요{'\n'}수식 없이 값만 든 파일을 읽어요</p>
            </> : <>
            <ol className="body-sm steps-text">
              <li>{kind === 'mock' ? '학급 성적표에서 등급 표를 복사해요' : '강원아이로 화면에서 표를 머리글까지 함께 복사해요'}</li>
              <li>아래 칸에 붙여넣어요</li>
            </ol>
            {!s.preview && meta.ready && !text && !edit && <button className="btn" style={{ marginBottom: 12 }} disabled={sampleBusy} onClick={() => void exploreSample()}>샘플 학급으로 진단 보기</button>}
            <div style={{ position: 'relative' }}>
              <textarea ref={area} className="input paste" placeholder="여기에 붙여넣어요" value={text} onChange={e => read(e.target.value)} aria-label="붙여넣을 표" />
              {text && <span className="caption muted" style={{ position: 'absolute', right: 12, bottom: 8 }}>{text.split('\n').filter(l => l.trim()).length}줄</span>}
            </div>
            {failed && (
              <div className="fail-band">
                <p className="body-sm" style={{ fontWeight: 600 }}><span className="title">!</span> 표를 찾지 못했어요{'\n'}복사한 범위를 다시 확인해 주세요</p>
                <p className="caption muted">머리글 줄까지 함께 복사했는지 봐 주세요{'\n'}그래도 안 되면 캡처로 넣는 방법이 P1에서 열려요</p>
              </div>
            )}
            <p className="caption muted" style={{ marginTop: 8 }}>탭으로 나뉜 표, 칸마다 줄이 바뀐 표 모두 읽어요</p>
            {text && (confirmClear
              ? <Confirm text="붙여넣은 글과 검토 표를 지울까요? 되돌릴 수 없어요" onYes={() => { fresh(); setConfirmClear(false); }} onNo={() => setConfirmClear(false)} />
              : <button className="link" style={{ paddingLeft: 0 }} onClick={() => setConfirmClear(true)}>붙여넣은 내용 지우기</button>)}
            </>}
          </div>
        </div>

        <div className="review-col stack">
          {step === 2 && <div className="folded mobile-only row between">
            <span className="body-sm">{edit ? '저장한 자료 고치기' : `붙여넣은 글 · ${text.split('\n').filter(l => l.trim()).length}줄`}</span>
            <button className="link" onClick={() => { setView('paste'); area.current?.focus(); }}>다시 붙여넣기</button>
          </div>}
          {done ? (
            <div className="card stack">
              <h3 className="h3">{done.count}줄을 반영했어요</h3>
              <p className="desc">{done.title}</p>
              <div><button className="btn" onClick={() => nav(done.to)}>{done.toLabel}</button></div>
            </div>
          ) : <>
            <div>
              <p className="eyebrow">03 REVIEW</p>
              <h2 className="h2">{edit ? '저장한 자료를 고쳐요' : '검토해요'}</h2>
              <p className="desc">못 읽은 줄을 확인하고 고친 뒤 반영해요</p>
              {firstMissing && rows.length > 0 && <p className="body-sm" style={{ fontWeight: 600, marginTop: 8 }}>정답률 칸을 찾지 못해 {rows.length}줄이 확인 필요예요</p>}
              <div className="row" style={{ marginTop: 12 }}>
                {([['읽은 줄', rows.length, false], ['확인 필요', need, need > 0], ['오류', errors, errors > 0]] as const).map(([l, n, strong]) => (
                  <div key={l} className={`value-box${strong ? ' strong' : ''}`}><p className="caption muted">{l}</p><p className="title">{n}</p></div>
                ))}
              </div>
              {map && <>
                <button className="link" style={{ paddingLeft: 0, marginTop: 8 }} aria-expanded={showMap} onClick={() => setShowMap(x => !x)}>읽은 머리글 보기 {showMap ? '▴' : '▾'}</button>
                {showMap && <table className="map-table body-sm"><thead><tr><th>붙여넣은 머리글</th><th>앱 칸</th></tr></thead><tbody>
                  {fields.map(f => <tr key={f.key}><td>{map[f.key] ?? '–'}</td><td style={{ fontWeight: map[f.key] ? 400 : 600 }}>{map[f.key] ? f.label : `${f.label} · 찾지 못함`}</td></tr>)}
                </tbody></table>}
              </>}
            </div>

            {meta.ready && <div className="card">
              <h3 className="h3">{rk === 'mock' ? '시험 정보' : '평가 정보'}</h3>
              <div className="info-grid" style={{ marginTop: 12 }}>
                {rk === 'mock' ? <>
                  <Field label="시험 이름" wide><input className="input" value={exam} placeholder="2026년 10월 학평" onChange={e => setExam(e.target.value)} /></Field>
                  <Field label="대상(번호가 1, 2… 뿐일 때)"><input className="input" value={info.classId} placeholder="3-1" onChange={e => setInfo({ ...info, classId: e.target.value })} /></Field>
                </> : <>
                  <Field label="평가 이름" wide><input className="input" value={info.name} onChange={e => setInfo({ ...info, name: e.target.value })} /></Field>
                  <Field label="단원"><input className="input" value={info.unit} placeholder={info.name || '수열'} onChange={e => setInfo({ ...info, unit: e.target.value })} /></Field>
                  <Field label="과목"><input className="input" list="assessment-courses" value={info.subject} onChange={e => setInfo({ ...info, subject: e.target.value })} /><datalist id="assessment-courses">{allCourses.map(course => <option key={course} value={course} />)}</datalist></Field>
                  <Field label="대상"><input className="input" value={info.classId} placeholder="3-1" onChange={e => setInfo({ ...info, classId: e.target.value })} /></Field>
                  <Field label="연결 수능 영역"><select className="input" value={info.area} onChange={e => setInfo({ ...info, area: e.target.value as Area })}>{AREAS.map(a => <option key={a}>{a}</option>)}</select></Field>
                  <Field label="평가일"><input className="input" type="date" value={info.date} onChange={e => setInfo({ ...info, date: e.target.value })} /></Field>
                  <Field label="차수"><select className="input" value={info.round} onChange={e => setInfo({ ...info, round: Number(e.target.value) })}>{[1, 2, 3].map(n => <option key={n} value={n}>{n}차</option>)}</select></Field>
                </>}
              </div>
              {rk === 'mock' && exam && !/\d{4}년 \d{1,2}월/.test(exam) && <p className="caption muted" style={{ marginTop: 8 }}>'2026년 10월'처럼 연도와 달을 넣으면 시험이 순서대로 보여요</p>}
            </div>}

            <div className="card">
              <div className="row between"><h3 className="h3">검토 표 · {rows.length}줄</h3><MaskTag /></div>
              {!meta.ready ? <p className="body-sm" style={{ marginTop: 12 }}>이 양식은 샘플을 확인하는 중이라 아직 검토 표를 만들 수 없어요</p> : <>
                <div className="seg" style={{ marginTop: 12 }}>
                  {(['전체', '확인 필요', '오류'] as Filter[]).map(f => <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f} {f === '전체' ? rows.length : f === '오류' ? errors : need}</button>)}
                </div>
                <div className="review-wrap">
                  <table className="review body-sm">
                    <thead><tr><th>상태</th>{fields.map(f => <th key={f.key}>{f.label}</th>)}</tr></thead>
                    <tbody>
                      {!rows.length ? <tr><td colSpan={fields.length + 1}><p>아직 넣은 자료가 없어요</p><p className="caption muted">왼쪽 칸에 표를 붙여넣으면 여기서 줄마다 확인해요</p></td></tr>
                        : !shown.length ? <tr><td colSpan={fields.length + 1} className="caption muted">{filter} 줄이 없어요</td></tr>
                        : shown.map(({ r, i, c }) => (
                          <tr key={i} className={c.status === '정상' ? '' : 'flag'}>
                            <td><StatusTag s={c.status} /></td>
                            {fields.map(f => (
                              <td key={f.key}>
                                {f.key === 'name' && mask ? <span className="nowrap">{r.name ? maskName(r.name) : '–'}</span>
                                  : <input className={`input cell${c.issues[f.key] ? ' error' : ''}`} value={r[f.key] ?? ''} aria-label={`${i + 1}번째 줄 ${f.label}`} onChange={e => setCell(i, f.key, e.target.value)} />}
                                {c.issues[f.key] && <p className="caption">{c.issues[f.key]}</p>}
                              </td>
                            ))}
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </>}
            </div>
          </>}
        </div>
      </div></section>

      <section className="band"><div className="wrap">
        <p className="eyebrow">04 RECENT</p>
        <h3 className="h3">최근 넣은 자료</h3>
        <p className="desc">반영한 자료를 고치거나 지워요</p>
        <div style={{ marginTop: 12 }}>
          {!recent.length ? <p className="caption muted">아직 반영한 자료가 없어요</p> : recent.map(x => (
            <div key={x.key} className="recent-row">
              {confirmDel === x.key ? <Confirm text={x.airo ? `이 평가와 학생 ${x.rowsN}줄을 이 기기에서 지울까요? 되돌릴 수 없어요` : `이 시험 등급 ${x.rowsN}명을 이 기기에서 지울까요? 되돌릴 수 없어요`} onYes={() => remove(x.key)} onNo={() => setConfirmDel(null)} />
                : <>
                  {x.airo ? <AiroTag /> : <span className="tag">모의고사</span>}
                  <div className="grow"><p style={{ fontWeight: 600 }}>{x.title}</p><p className="caption muted">{x.cap}</p></div>
                  <button className="link" onClick={x.open}>고치기</button>
                  <button className="link" onClick={() => setConfirmDel(x.key)}>지우기</button>
                </>}
            </div>
          ))}
        </div>
      </div></section>

      <div className="apply-bar"><div className="wrap">
        {merge && (
          <div className="merge-band">
            <p className="body-sm" style={{ fontWeight: 600 }}>같은 평가가 이미 있어요 · {merge.name} {merge.classId}</p>
            <div className="row"><button className="btn" onClick={() => apply('merge')}>기존 평가에 합치기</button><button className="btn" onClick={() => apply('new')}>새 평가로 반영</button></div>
          </div>
        )}
        <div className="row between">
          <div className="caption">
            {error ? <p style={{ fontWeight: 600 }}>{error}</p> : <>
              <p className="muted">이 기기 브라우저에만 저장돼요</p>
              {step === 1 && <p className="muted">붙여넣으면 검토 표가 채워져요</p>}
              {step === 2 && need > 0 && <p className="muted">확인 필요 {need}줄이 남아 있어요{'\n'}반영한 뒤에도 고칠 수 있어요</p>}
              {step === 2 && lacking && <p style={{ fontWeight: 600 }}>{lacking} 칸을 채워 주세요</p>}
            </>}
          </div>
          <div className="row">
            {done ? <button className="btn" onClick={fresh}>다른 자료 넣기</button> : <>
              <button className="btn" onClick={() => { setView('paste'); area.current?.focus(); }}>이전</button>
              <button className="btn primary" disabled={step !== 2 || !meta.ready || !!lacking || !usable.length} onClick={() => apply()}>
                {step !== 2 ? '다음' : errors ? `오류 줄 빼고 ${usable.length}줄 반영` : `${usable.length}줄 반영`}
              </button>
            </>}
          </div>
        </div>
      </div></div>
    </main>
  );
}
