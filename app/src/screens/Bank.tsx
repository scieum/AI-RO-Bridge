import { useEffect, useId, useMemo, useRef, useState, type PointerEvent as PE } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { canFinish, dragBox, findBoxes, mergeBoxes, sourceFromFile, splitBox, suggestUnit, type Box } from '../domain/bank';
import type { BankItem, FileClassification } from '../domain/types';
import { colorIndexBoxes, crop, forgetPages, openPdf, pageCanvas, pageText } from '../pdf';
import { useData, useSession } from '../store/session';
import { Confirm } from '../ui';
import { BankClassification, type Classification } from './BankClassification';

/** 문항 파일 올리기(F18, P2) — runs/2026-12-04-문항은행/plan/02-spec.md. 파일은 이 기기 브라우저 안에서만 연다. */

const narrow = () => window.matchMedia('(max-width: 899px)').matches;
// 이번 세션에 연 원본 PDF. 원본은 저장하지 않는다(확인 필요 5 기본값).
const docs = new Map<string, PDFDocumentProxy>();
export function clearBankDocuments() {
  for (const file of docs.keys()) forgetPages(file);
  docs.clear();
}
const sessionDefaults = new WeakMap<PDFDocumentProxy, FileClassification>();
type Tab = '검토 필요' | '검토 끝남' | '전체';
type Tool = 'edit' | 'split' | 'merge';
const byPlace = (a: BankItem, b: BankItem) => (a.page ?? 0) - (b.page ?? 0) || ((a.box?.[0] ?? 0) >= 0.5 ? 1 : 0) - ((b.box?.[0] ?? 0) >= 0.5 ? 1 : 0) || (a.box?.[1] ?? 0) - (b.box?.[1] ?? 0);
const newId = () => `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const label = (b: BankItem) => `${String(b.no).padStart(2, '0')}번`;
const codesOf = ({ standard }: BankItem): string[] => Array.isArray(standard) ? standard : standard ? [standard] : [];
type StandardOption = { code: string; name?: string };

async function detectPage(doc: PDFDocumentProxy, file: string, page: number, firstNo: number, existing: BankItem[] = []) {
  const text = findBoxes(await pageText(doc, page));
  const canvas = await pageCanvas(doc, file, page);
  const candidates = text.length ? text : colorIndexBoxes(canvas).map((box, i) => ({ box, no: firstNo + i }));
  return candidates.filter(({ box: [x,y,w,h] }) => !existing.some(({ box }) => {
    if (!box) return false;
    const [a,b,c,d] = box;
    const overlap = Math.max(0, Math.min(x+w,a+c)-Math.max(x,a)) * Math.max(0, Math.min(y+h,b+d)-Math.max(y,b));
    return overlap > 0.5 * Math.min(w*h,c*d);
  })).map(({ no, box }): BankItem => ({ id: newId(), unit: '', standard: null, status: '검토 필요', source: sourceFromFile(file),
    no, image: crop(canvas, box), file, page, box }));
}

export function Bank() {
  const data = useData(), s = useSession(), nav = useNavigate(), [params] = useSearchParams();
  const fromCounsel = params.get('from') === 'counsel';
  const [mobile, setMobile] = useState(narrow);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 899px)');
    const resize = () => setMobile(query.matches);
    query.addEventListener('change', resize);
    return () => query.removeEventListener('change', resize);
  }, []);
  const items = useMemo(() => data.bank.filter(b => b.status !== '문항 아님'), [data.bank]);
  const files = useMemo(() => [...new Set([...items.map(b => b.file).filter((f): f is string => !!f), ...docs.keys()])], [items]);
  const [pending, setPending] = useState<File | null>(null);
  const [file, setFile] = useState<string | null>(null);
  const cur = file && files.includes(file) ? file : files[0] ?? null;
  const fileItems = useMemo(() => items.filter(b => b.file === cur).sort(byPlace), [items, cur]);
  const [tab, setTab] = useState<Tab>(params.get('tab') === 'done' ? '검토 끝남' : '검토 필요');
  const shown = fileItems.filter(b => tab === '전체' || (tab === '검토 끝남') === (b.status === '끝남'));
  const [sel, setSel] = useState<string | null>(null);
  const item = fileItems.find(b => b.id === sel) ?? null;
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [confirmAll, setConfirmAll] = useState(false);
  const [tool, setTool] = useState<Tool>('edit');
  const [pageNo, setPageNo] = useState(1);
  const [busy, setBusy] = useState<{ page: number; total: number } | null>(null);
  const stop = useRef(false);
  const [err, setErr] = useState<'type' | 'open' | null>(null);
  const [scanned, setScanned] = useState<Record<string, number[]>>({});
  const [removing, setRemoving] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState(false);
  const [scanMessage, setScanMessage] = useState('');
  const history = useRef(new Map<string, BankItem[][]>());
  const picker = useRef<HTMLInputElement>(null);
  const doc = cur ? docs.get(cur) : undefined;
  const defaults = (doc && sessionDefaults.get(doc)) ?? fileItems.find(b => b.fileClassification)?.fileClassification;
  const standards = useMemo(() => {
    const names = new Map<string, string | undefined>();
    for (const entry of data.standards) {
      if (entry && typeof entry === 'object' && 'code' in entry && typeof entry.code === 'string' && entry.code.trim()) {
        names.set(entry.code, 'name' in entry && typeof entry.name === 'string' ? entry.name : undefined);
      }
    }
    for (const item of data.bank) for (const code of codesOf(item)) if (!names.has(code)) names.set(code, undefined);
    return Array.from(names, ([code, name]) => ({ code, name }));
  }, [data.standards, data.bank]);

  /** 저장: 고친 파일의 문항 묶음을 되돌리기용으로 쌓는다. 저장에 실패하면 화면 입력은 그대로 둔다. */
  const save = async (bank: BankItem[], f: string | null = cur) => {
    if (f) { const h = history.current.get(f) ?? []; h.push(data.bank.filter(b => b.file === f)); history.current.set(f, h.slice(-30)); }
    try { await s.replaceAll({ ...data, bank }); setSaveErr(false); return true; } catch { setSaveErr(true); return false; }
  };
  const patch = (id: string, p: Partial<BankItem>) => save(data.bank.map(b => (b.id === id ? { ...b, ...p } : b)));
  const undo = () => {
    const prev = cur ? history.current.get(cur)?.pop() : undefined;
    if (!prev) return;
    void s.replaceAll({ ...data, bank: [...data.bank.filter(b => b.file !== cur), ...prev] });
  };
  const select = (b: BankItem | null) => { setSel(b?.id ?? null); if (b?.page) setPageNo(b.page); };
  const reCrop = async (b: BankItem, box: Box) => (doc && b.page ? crop(await pageCanvas(doc, cur!, b.page), box) : b.image);

  function chooseFile(f: File | undefined) {
    if (!f) return;
    if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { setErr('type'); return; }
    setErr(null);
    if (data.bank.some(b => b.file === f.name)) { void upload(f); return; }
    setPending(f);
  }

  async function upload(f: File, classification?: FileClassification) {
    setPending(null); setBusy({ page: 1, total: 1 });
    setErr(null); setScanMessage('');
    let d: PDFDocumentProxy;
    try { d = await openPdf(await f.arrayBuffer()); } catch { setBusy(null); return setErr('open'); }
    forgetPages(f.name); docs.set(f.name, d); setFile(f.name); setChecked(new Set());
    if (classification) sessionDefaults.set(d, classification);
    if (data.bank.some(b => b.file === f.name)) { setBusy(null); return; } // 다시 연 원본: 나눈 문항은 그대로 두고 경계만 다시 고칠 수 있게 한다.
    stop.current = false;
    const out: BankItem[] = [], noText: number[] = [];
    try { for (let n = 1; n <= d.numPages && !stop.current; n++) {
      setBusy({ page: n, total: d.numPages });
      const found = await detectPage(d, f.name, n, out.length + 1);
      if (!found.length) noText.push(n);
      out.push(...found.map(b => ({ ...b, ...classification, fileClassification: classification })));
    } } catch { setErr('open'); return; } finally { setBusy(null); }
    setScanned(x => ({ ...x, [f.name]: noText }));
    if (!await save([...data.bank, ...out], null)) { setScanMessage('문항을 저장하지 못했어요. 파일을 다시 올려 주세요.'); return; }
    setTab('검토 필요'); select(out[0] ?? null); if (!out.length) setPageNo(1);
  }

  async function scanCurrentPage() {
    if (!cur || !doc || busy) return;
    setBusy({ page: pageNo, total: doc.numPages });
    try {
      const existing = data.bank.filter(b => b.file === cur && b.page === pageNo);
      const found = await detectPage(doc, cur, pageNo, Math.max(0, ...fileItems.map(b => b.no)) + 1, existing);
      const added = found.map(b => ({ ...b, ...defaults, fileClassification: defaults }));
      if (!added.length) { setScanMessage(`${pageNo}쪽에서 새 문항 경계를 찾지 못했어요.`); return; }
      if (!await save([...data.bank, ...added])) { setScanMessage('문항을 저장하지 못했어요. 다시 시도해 주세요.'); return; }
      setScanned(x => ({ ...x, [cur]: (x[cur] ?? []).filter(n => n !== pageNo) }));
      setTab('검토 필요'); select(added[0]); setScanMessage(`${pageNo}쪽에서 문항 ${added.length}개를 추가했어요.`);
    } catch { setScanMessage(`${pageNo}쪽을 읽지 못했어요. 원본 PDF를 다시 열어 주세요.`); }
    finally { setBusy(null); }
  }

  async function removeFile(f: string) {
    docs.delete(f); forgetPages(f); history.current.delete(f);
    await save(data.bank.filter(b => b.file !== f), null);
    setRemoving(null); setSel(null); if (cur === f) setFile(null);
  }

  async function finish(ids: string[]) {
    if (!(await save(data.bank.map(b => (ids.includes(b.id) ? { ...b, status: '끝남' } : b))))) return;
    setChecked(new Set());
    if (sel && ids.includes(sel)) select(fileItems.find(b => b.status !== '끝남' && !ids.includes(b.id)) ?? null);
  }

  // 원본 쪽에서 고친 경계
  const onBox = async (id: string, box: Box) => { const b = fileItems.find(x => x.id === id)!; await patch(id, { box, image: await reCrop(b, box) }); };
  const onSplit = async (id: string, at: number) => {
    const b = fileItems.find(x => x.id === id)!, parts = b.box && splitBox(b.box, at);
    if (!parts) return;
    const lower: BankItem = { ...b, id: newId(), status: '검토 필요', box: parts[1], image: await reCrop(b, parts[1]) };
    const upper = { ...b, status: '검토 필요' as const, box: parts[0], image: await reCrop(b, parts[0]) };
    await save(data.bank.flatMap(x => (x.id === id ? [upper, lower] : [x])));
  };
  const onMerge = async (keep: string, gone: string) => {
    const a = fileItems.find(x => x.id === keep)!, b = fileItems.find(x => x.id === gone)!;
    if (!a.box || !b.box || a.page !== b.page) return;
    const box = mergeBoxes(a.box, b.box), image = await reCrop(a, box);
    await save(data.bank.filter(x => x.id !== gone).map(x => (x.id === keep ? { ...x, status: '검토 필요', box, image } : x)));
  };
  const onDraw = async (box: Box) => {
    if (!cur || !doc) return;
    const b: BankItem = { id: newId(), unit: '', standard: null, status: '검토 필요', source: sourceFromFile(cur), no: fileItems.length + 1, file: cur, page: pageNo, box, ...defaults, fileClassification: defaults, image: crop(await pageCanvas(doc, cur, pageNo), box) };
    await save([...data.bank, b]); setTab('검토 필요'); select(b);
  };

  const counts = { '검토 필요': fileItems.filter(b => b.status !== '끝남').length, '검토 끝남': fileItems.filter(b => b.status === '끝남').length, '전체': fileItems.length };
  const step = busy ? 2 : files.length ? 3 : 1;
  const done = items.filter(b => b.status === '끝남');
  const byUnit = [...new Set(done.map(b => b.unit))].sort().map(u => [u, done.filter(b => b.unit === u).length] as const);
  const checkedItems = fileItems.filter(b => checked.has(b.id));
  // 전체 검토 완료: 출처·단원이 채워진 검토 필요 문항만 한 번에 끝낸다. 빈 문항은 남긴다.
  const finishable = fileItems.filter(b => b.status !== '끝남' && canFinish(b));
  const allShownChecked = shown.length > 0 && shown.every(b => checked.has(b.id));
  const holes = cur ? scanned[cur] ?? [] : [];

  return (
    <main>
      <section className="band tint"><div className="wrap">
        <button className="link" style={{ paddingLeft: 0 }} onClick={() => (fromCounsel ? nav(-1) : nav('/home'))}>{fromCounsel ? '← 상담카드' : '← 처음 화면'}</button>
        <p className="eyebrow">01 QUESTION FILE</p>
        <h1 className="h1">문항 파일 올리기</h1>
        <p className="desc">가진 문항 파일을 문항으로 나누고, 검토해서 문항 은행에 담아요</p>
        <div className="row between" style={{ marginTop: 8 }}>
          <span className="row"><span className="tag">이 기기에서만 처리해요</span><span className="body-sm">파일은 이 기기 밖으로 나가지 않아요</span></span>
          {mobile ? <span className="body-sm" style={{ fontWeight: 600 }}>{step}/3 {['파일 고르기', '문항 나누기', '검토하고 표시하기'][step - 1]}</span>
            : <span className="row body-sm steps-line">{['파일 고르기', '문항 나누기', '검토하고 표시하기'].map((t, i) => <span key={t} className={i + 1 === step ? 'now' : 'muted'}>{i + 1} {t}</span>)}</span>}
        </div>
        <p className="caption muted" style={{ marginTop: 8 }}>교내 수업용 문항만 올려요 · 문항마다 출처를 남겨요</p>
      </div></section>

      <input ref={picker} type="file" accept="application/pdf,.pdf" hidden onChange={e => { chooseFile(e.target.files?.[0]); e.target.value = ''; }} />

      <section className="band"><div className="wrap">
        <p className="eyebrow">02 FILE</p>
        {pending ? <form className="card bank-file-setup" onSubmit={e => {
          e.preventDefault();
          const fields = new FormData(e.currentTarget);
          const value = (name: string) => String(fields.get(name) ?? '').trim();
          const codes = fields.getAll('standard').map(String);
          if (value('newStandard')) codes.push(value('newStandard'));
          void upload(pending, { grade: value('grade') || undefined, semester: value('semester') || undefined,
            subject: value('subject') || undefined, unit: value('unit'), standard: [...new Set(codes)] });
        }}>
          <h2 className="h3">{pending.name}</h2>
          <p className="body-sm">이 파일의 문항에 공통으로 적용할 항목을 골라 주세요. 다른 문항은 검토할 때 고칠 수 있어요.</p>
          <BankClassification />
          <StandardPicker options={standards} initial={[]} />
          <div className="row"><button className="btn primary" type="submit">문항 자동 나누기 시작</button>
            <button type="button" className="btn" onClick={() => setPending(null)}>취소</button></div>
        </form> : !files.length && !busy ? (
          <div className="card drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!mobile) chooseFile(e.dataTransfer.files[0]); }}>
            <h2 className="h3">문항 파일을 올려요</h2>
            {mobile ? <p className="body-sm">PC에서 문항 파일을 올려요</p> : <>
              <p className="body-sm">PDF 파일을 여기에 끌어 놓거나 파일 고르기를 눌러요</p>
              <p className="caption muted">이 기기에서만 처리해요 · 파일은 이 기기 밖으로 나가지 않아요</p>
              <button className="btn primary" onClick={() => picker.current?.click()}>파일 고르기</button>
              <p className="caption muted">PDF 파일만 올릴 수 있어요</p>
            </>}
          </div>
        ) : <>
          <h2 className="h3">올린 파일</h2>
          {files.map(f => {
            const its = items.filter(b => b.file === f), d = docs.get(f);
            return (
              <div key={f}>
                <div className="file-row" aria-current={f === cur}>
                  <button className="grow file-pick" disabled={!!busy} onClick={() => { setFile(f); setPageNo(1); setScanMessage(''); setSel(null); setChecked(new Set()); }}>
                    <span className="title">{f}</span>
                    <span className="caption muted">{d ? `${d.numPages}쪽 · ` : ''}문항 {its.length}개 · 검토 끝남 {its.filter(b => b.status === '끝남').length}/{its.length}{!d && its.some(b => b.box) && '\n원본을 다시 올리면 경계를 고칠 수 있어요'}</span>
                  </button>
                  {!mobile && <button className="link" disabled={!!busy} onClick={() => setRemoving(f)}>이 파일 빼기</button>}
                </div>
                {removing === f && (
                  <div className="confirm-band">
                    <p className="body-sm">이 파일과 나눈 문항 {its.length}개를 이 기기에서 뺄까요? 되돌릴 수 없어요</p>
                    <div className="row"><button className="btn" onClick={() => void removeFile(f)}>빼기</button><button className="link" onClick={() => setRemoving(null)}>취소</button></div>
                  </div>
                )}
              </div>
            );
          })}
          {mobile ? <p className="caption muted" style={{ marginTop: 8 }}>파일 올리기는 PC에서 할 수 있어요</p> : (
            <div className="row" style={{ marginTop: 12 }}>
              <button className="btn" disabled={!!busy} onClick={() => picker.current?.click()}>다른 파일 올리기</button>
              <span className="caption muted">PDF 파일만 올릴 수 있어요</span>
            </div>
          )}
        </>}
        {err && (
          <div className="fail-band row between">
            <p className="body-sm">{err === 'type' ? '이 파일은 아직 열 수 없어요 · PDF 파일만 올릴 수 있어요' : '파일을 열지 못했어요 · 암호가 걸렸거나 손상된 파일인지 확인해요'}</p>
            {err === 'open' && <button className="btn" onClick={() => picker.current?.click()}>다른 파일 고르기</button>}
          </div>
        )}
      </div></section>

      {busy && (
        <section className="band panel"><div className="wrap"><div className="card">
          <p className="body-sm">문항으로 나누는 중이에요 · {busy.page}/{busy.total}쪽</p>
          <div className="progress"><i style={{ width: `${(busy.page / busy.total) * 100}%` }} /></div>
          <div className="row between"><span className="caption muted">이 기기에서만 처리해요</span><button className="btn" onClick={() => { stop.current = true; }}>멈추기</button></div>
        </div></div></section>
      )}

      {cur && !busy && !pending && (
        <section className="band panel"><div className="wrap">
          <header className="review-heading">
            <h2 className="h2">문항 검토</h2>
            <p className="body-sm muted">{cur}</p>
            <div className="review-progress"><progress value={counts['검토 끝남']} max={Math.max(1, fileItems.length)} aria-label="문항 검토 진행률" />
              <span>{fileItems.length}문항 중 {counts['검토 끝남']}개 검토 완료</span>
              {counts['검토 필요'] > 0 && !confirmAll && <button className="btn" disabled={!finishable.length} onClick={() => setConfirmAll(true)}>전체 검토 완료</button>}</div>
            {confirmAll && <Confirm yes="모두 끝남으로 표시" onNo={() => setConfirmAll(false)} onYes={() => { setConfirmAll(false); void finish(finishable.map(b => b.id)); }}
              text={`검토 필요 ${counts['검토 필요']}문항 중 ${finishable.length}문항을 검토 끝남으로 표시할까요?` + (counts['검토 필요'] > finishable.length ? `
출처·단원이 빈 ${counts['검토 필요'] - finishable.length}문항은 그대로 남아요` : '')} />}
            {counts['검토 필요'] > 0 && !finishable.length && <p className="caption muted">출처·단원을 채운 문항이 있어야 한 번에 끝낼 수 있어요</p>}
          </header>
          {holes.length > 0 && !mobile && (
            <div className="bank-page-notice">
              <p className="title">문항 경계를 찾지 못한 쪽이 {holes.length}개 있어요</p>
              <p className="body-sm muted">쪽을 선택한 뒤 미리보기에서 문항의 경계를 직접 그려 주세요.</p>
              <label>검토할 쪽
                <select className="input" value={holes.includes(pageNo) ? pageNo : ''} onChange={e => { setSel(null); setPageNo(Number(e.target.value)); }}>
                  <option value="" disabled>쪽 선택</option>
                  {holes.map(n => <option key={n} value={n}>{n}쪽</option>)}
                </select>
              </label>
            </div>
          )}
          <div className={mobile ? 'stack' : 'bank-grid'} style={{ marginTop: 24 }}>
            <div>
              <div className="card review-list">
                <h3 className="h3">문항 목록</h3>
                <div className="seg" style={{ display: 'flex' }}>
                  {(['검토 필요', '검토 끝남', '전체'] as Tab[]).map(t => <button key={t} className="grow" aria-pressed={tab === t} onClick={() => setTab(t)}>{t} {counts[t]}</button>)}
                </div>
                {!fileItems.length ? <div style={{ marginTop: 16 }}>
                  <p className="body-sm">이 파일에서 문항을 찾지 못했어요</p>
                  <p className="caption muted">{mobile ? 'PC에서 경계를 그려요' : '가운데 쪽에서 문항 경계를 직접 그려요'}</p>
                </div> : !shown.length ? <div style={{ marginTop: 16 }}>
                  <p className="body-sm">검토할 문항이 없어요</p>
                  <p className="caption muted">모든 문항의 검토가 끝났어요{'\n'}검토 끝남 탭에서 다시 볼 수 있어요</p>
                </div> : <>{!mobile && <label className="qrow qall"><span className="qcheck"><input type="checkbox" checked={allShownChecked}
                  onChange={e => setChecked(c => { const n = new Set(c); for (const b of shown) { if (e.target.checked) n.add(b.id); else n.delete(b.id); } return n; })} /></span>
                  <span className="body-sm">{tab} 문항 모두 고르기 · {shown.length}개</span></label>}
                {shown.map(b => (
                  <div key={b.id}>
                    <div className="qrow" aria-current={b.id === sel}>
                      {!mobile && <label className="qcheck"><input type="checkbox" aria-label={`${label(b)} 고르기`} checked={checked.has(b.id)} onChange={e => setChecked(c => { const n = new Set(c); if (e.target.checked) n.add(b.id); else n.delete(b.id); return n; })} /></label>}
                      <button className="qpick" onClick={() => select(b.id === sel && mobile ? null : b)}>

                        <span className="grow"><span className="title">{label(b)}</span><span className={`caption ${b.unit ? '' : 'muted'}`} style={{ display: 'block' }}>{b.page}쪽 · {b.unit || '단원 없음'}</span></span>
                        {tab === '전체' && <span className="caption">{b.status === '끝남' ? '✓ 완료' : '미검토'}</span>}
                      </button>
                    </div>
                    {mobile && b.id === sel && <View b={b} />}
                  </div>
                ))}</>}
              </div>
              {checkedItems.length > 0 && (
                <Batch items={checkedItems} standards={standards}
                  onStandards={codes => save(data.bank.map(b => checked.has(b.id) ? { ...b, standard: [...new Set([...codesOf(b), ...codes])] } : b))}
                  onClear={() => setChecked(new Set())}
                  onClassify={v => save(data.bank.map(b => checked.has(b.id) ? { ...b, grade: v.grade ?? b.grade, semester: v.semester ?? b.semester, subject: v.subject ?? b.subject, unit: v.unit } : b))}
                  onFinish={() => void finish(checkedItems.map(b => b.id))} />
              )}
            </div>

            {!mobile && (
              <div className="card review-original">
                {doc ? <>
                  <div className="review-toolbar">
                    <h3 className="h3">원본 PDF</h3>
                    <span className="row">
                      <button className="link" aria-label="이전 쪽" disabled={pageNo <= 1} onClick={() => setPageNo(p => p - 1)}>‹</button>
                      <span className="body-sm">{pageNo} / {doc.numPages}쪽</span>
                      <button className="link" aria-label="다음 쪽" disabled={pageNo >= doc.numPages} onClick={() => setPageNo(p => p + 1)}>›</button>
                    </span>
                    <span className="review-tools">
                      <button className="btn primary" onClick={() => void scanCurrentPage()}>이 쪽 자동 나누기</button>
                      {([['edit', '경계 고치기'], ['split', '나누기'], ['merge', '합치기']] as [Tool, string][]).map(([k, t]) => <button key={k} className={`btn${tool === k ? ' strong' : ''}`} aria-pressed={tool === k} onClick={() => setTool(k)}>{t}</button>)}
                      <button className="btn" disabled={!history.current.get(cur)?.length} onClick={undo}>되돌리기</button>
                    </span>
                  </div>
                  {scanMessage && <p role="status" className="caption">{scanMessage}</p>}
                  <PageView doc={doc} file={cur} page={pageNo} items={fileItems.filter(b => b.page === pageNo)} sel={sel} tool={tool}
                    onSelect={id => select(fileItems.find(b => b.id === id) ?? null)} onBox={onBox} onSplit={onSplit} onMerge={onMerge} onDraw={onDraw} />
                  <p className="caption muted">상자 모서리를 끌어 문항 경계를 고쳐요 · 빈 곳을 끌면 새 상자를 그려요{'\n'}나누기는 상자 안 자를 높이를 누르고, 합치기는 고른 상자 다음에 붙일 상자를 눌러요</p>
                </> : fileItems.length > 0 && fileItems.every(b => b.text && !b.box) ? <>
                  <h3 className="h3">문항 내용</h3>
                  {fileItems.map(b => <p className="body-sm" style={{ marginTop: 12 }} key={b.id}>{b.no}. {b.text}</p>)}
                </> : <>
                  <p className="body-sm">원본 쪽을 보려면 이 파일을 다시 올려요</p>
                  <p className="caption muted">원본 파일은 이 기기에 저장하지 않아요{'\n'}같은 이름의 파일을 올리면 나눈 문항은 그대로 두고 경계를 고칠 수 있어요</p>
                  <button className="btn" style={{ marginTop: 12 }} onClick={() => picker.current?.click()}>파일 고르기</button>
                </>}
              </div>
            )}

            {!mobile && (item ? <Info key={item.id} b={item} suggest={suggestUnit(data.bank, item)} standards={standards} saveErr={saveErr}
              onPatch={p => patch(item.id, p)} onFinish={() => void finish([item.id])}
              onNotItem={() => { void save(data.bank.filter(b => b.id !== item.id)); select(null); }}
              onNext={() => { const i = shown.findIndex(b => b.id === item.id); select(shown[i + 1] ?? shown[0] ?? null); }} />
              : <div className="card" style={{ padding: 16 }}><p className="body-sm muted">왼쪽 목록이나 가운데 상자에서 문항을 골라요</p></div>)}
          </div>
        </div></section>
      )}

      <section className="band"><div className="wrap">
        <p className="eyebrow">04 BANK</p>
        <h2 className="h3">단원별 담긴 문항</h2>
        <p className="desc">검토를 끝낸 문항만 상담카드 학습지에 담겨요</p>
        {byUnit.length ? <div className="unit-cols">{byUnit.map(([u, n]) => <div key={u} className="row between unit-line"><span>{u}</span><span className="caption">담긴 문항 {n}</span></div>)}</div>
          : <><p className="body-sm" style={{ marginTop: 12 }}>아직 담긴 문항이 없어요</p><p className="caption muted">검토를 끝낸 문항이 단원별로 여기 모여요</p></>}
        {items.length > done.length && <p className="caption muted" style={{ marginTop: 12 }}>검토 필요 {items.length - done.length}문항은 아직 학습지에 담기지 않아요</p>}
        <p className="caption muted">교내 수업용으로만 인쇄해요 · 문항마다 출처가 함께 나가요</p>
        <button className="btn block" style={{ marginTop: 16 }} onClick={() => (fromCounsel ? nav(-1) : nav('/counsel'))}>상담카드로 돌아가기</button>
      </div></section>
    </main>
  );
}

/** 4-c 문항 정보(PC). 글자 칸은 칸을 떠날 때 저장한다. */
function Info({ b, suggest, standards, saveErr, onPatch, onFinish, onNotItem, onNext }: {
  b: BankItem; suggest: string | null; standards: StandardOption[]; saveErr: boolean;
  onPatch: (p: Partial<BankItem>) => Promise<boolean>; onFinish: () => void; onNotItem: () => void; onNext: () => void;
}) {
  const [source, setSource] = useState(b.source), [no, setNo] = useState(String(b.no)), [answer, setAnswer] = useState(b.answer ?? '');
  const ready = canFinish({ ...b, source });
  return (
    <div className="card review-inspector">
      <div className="row"><h3 className="h3">{label(b)} 문항</h3><span className="tag">{b.status === '끝남' ? '✓ 검토 끝남' : '검토 필요'}</span></div>
      <details className="review-section"><summary>잘린 문항 미리보기</summary><div className="q-preview">{b.image ? <img src={b.image} alt={`${label(b)} 잘린 문항`} /> : <span className="body-sm">{b.text || '미리보기 없음'}</span>}</div></details>
      <details className="review-section" open={!b.source || undefined}><summary>출처 · 문항 번호</summary>
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <label className="field grow"><span className="label">출처 · 시험 이름</span>
          <input className="input" value={source} onChange={e => setSource(e.target.value)} onBlur={() => source !== b.source && onPatch({ source: source.trim() })} /></label>
        <label className="field" style={{ width: 72 }}><span className="label">문항 번호</span>
          <input className="input" inputMode="numeric" value={no} onChange={e => setNo(e.target.value.replace(/\D/g, ''))} onBlur={() => no && Number(no) !== b.no && onPatch({ no: Number(no) })} /></label>
      </div>
      {!source.trim() && <p className="caption">출처를 적어야 검토를 끝낼 수 있어요</p>}
      </details>
      <details className="review-section" open={!b.unit || undefined}>
        <summary>수업 분류<span>{[b.grade && b.grade+'학년', b.semester && b.semester+'학기', b.subject, b.unit].filter(Boolean).join(' · ') || '단원 선택 필요'}</span></summary>
      <BankClassification key={JSON.stringify([b.grade,b.semester,b.subject,b.unit])} initial={b} apply={onPatch} />
      {!b.unit && <>
          {suggest && <div className="row">
            <span className="row"><span className="tag muted">제안</span><span className="body-sm muted">{suggest}</span></span>
            <button className="link" onClick={() => onPatch({ unit: suggest })}>이 제안 쓰기</button>
          </div>}
          <p className="caption">단원을 골라야 검토를 끝낼 수 있어요</p>
        </>}
      </details>
      <details className="review-section"><summary>성취기준<span>{codesOf(b).join(' · ') || '선택 사항'}</span></summary>
      <StandardPicker key={JSON.stringify(codesOf(b))} options={standards} initial={codesOf(b)} apply={codes => onPatch({ standard: codes })} /></details>
      <label className="field" style={{ width: 120 }}><span className="label">정답</span>
        <input className="input" placeholder="예: 3" value={answer} onChange={e => setAnswer(e.target.value)} onBlur={() => answer !== (b.answer ?? '') && onPatch({ answer: answer.trim() || undefined })} /></label>
      <button className="btn primary block" style={{ marginTop: 16 }} disabled={!ready || b.status === '끝남'} onClick={onFinish}>검토 끝남으로 표시</button>
      <div className="row between"><button className="link" onClick={onNotItem}>이 영역은 문항 아님</button><button className="link" onClick={onNext}>다음 문항 →</button></div>
      <p className="caption muted">{saveErr ? '이 기기에 저장하지 못했어요\n다시 눌러 주세요' : '이 기기에만 저장돼요'}</p>
    </div>
  );
}

/** 모바일 조회 카드. */
function View({ b }: { b: BankItem }) {
  return (
    <div className="cell" style={{ marginBottom: 8 }}>
      {b.image && <img src={b.image} alt={`${label(b)} 잘린 문항`} style={{ width: '100%', border: '1px solid var(--hairline)' }} />}
      {!b.image && b.text && <p className="body-sm">{b.text}</p>}
      {[['출처', `${b.source} ${b.no}번`], ['수업', [b.grade && b.grade+'학년', b.semester && b.semester+'학기', b.subject].filter(Boolean).join(' · ') || '–'], ['단원', b.unit || '–'], ['성취기준', codesOf(b).join(' · ') || '–'], ['정답', b.answer ?? '–']].map(([k, v]) => <p key={k} className="body-sm"><span className="label">{k}</span> {v}</p>)}
      <p className="caption muted">경계 고치기와 단원·성취기준 고르기는 PC에서 할 수 있어요</p>
    </div>
  );
}

function StandardPicker({ options, initial, apply, batch = false }: {
  options: StandardOption[]; initial: string[]; apply?: (codes: string[]) => Promise<boolean>; batch?: boolean;
}) {
  const [selected, setSelected] = useState(initial);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const names = new Map(options.map(o => [o.code, o.name]));
  const code = input.trim();
  const choices = [...new Set([...selected, ...names.keys()])];
  const toggle = (value: string) => {
    setMessage('');
    setSelected(current => current.includes(value) ? current.filter(c => c !== value) : [...current, value]);
  };
  const add = () => {
    if (!code) return;
    setSelected(current => [...new Set([...current, code])]); setInput(''); setMessage('');
  };
  const save = async () => {
    if (!apply) return;
    setBusy(true);
    try {
      const codes = code ? [...new Set([...selected, code])] : selected;
      if (await apply(codes)) {
        setInput(''); setSelected(batch ? [] : codes); setMessage('저장했어요');
      } else setMessage('저장하지 못했어요. 다시 시도해 주세요.');
    } finally { setBusy(false); }
  };
  return <fieldset className="bank-classification" disabled={busy}>
    <legend>성취기준 · {selected.length}개 선택</legend>
    {choices.length > 0 && <div className="bank-standard-options">{choices.map(value =>
      <label key={value}><input type="checkbox" name="standard" value={value} checked={selected.includes(value)} onChange={() => toggle(value)} />
        {value}{names.get(value) && ` · ${names.get(value)}`}</label>)}</div>}
    <label>성취기준 코드 직접 입력<input name="newStandard" className="input" value={input} onChange={e => setInput(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); add(); } }} /></label>
    <div className="row"><button type="button" className="btn" disabled={!code} onClick={add}>목록에 추가</button>
      {apply && <button className="btn" disabled={batch && !selected.length && !code} onClick={() => void save()}>{batch ? '선택 문항에 기준 추가' : '성취기준 저장'}</button>}</div>
    {message && <span className="caption" role="status">{message}</span>}
  </fieldset>;
}

/** 일괄 편집 띠. */
function Batch({ items, standards, onStandards, onClear, onClassify, onFinish }: { items: BankItem[]; standards: StandardOption[]; onStandards: (codes: string[]) => Promise<boolean>; onClear: () => void; onClassify: (v: Classification) => Promise<boolean>; onFinish: () => void }) {
  const blocked = items.filter(b => !canFinish(b)).length;
  return (
    <div className="batch">
      <div className="row between"><span className="body-sm" style={{ fontWeight: 600 }}>{items.length}개 골랐어요</span><button className="link" onClick={onClear}>고르기 풀기</button></div>
      <BankClassification batch apply={onClassify} />
      <StandardPicker key={JSON.stringify(items.map(b => b.id))} options={standards} initial={[]} apply={onStandards} batch />
      <button className="btn block" disabled={blocked > 0} onClick={onFinish}>검토 끝남으로 표시</button>
      {blocked > 0 && <p className="caption">출처·단원이 빈 문항 {blocked}개는 표시할 수 없어요</p>}
    </div>
  );
}

/** 4-b 원본 쪽과 경계 상자. 손잡이 8개, 빈 곳 끌기로 새 상자, 나누기·합치기는 누르는 자리로. */
function PageView({ doc, file, page, items, sel, tool, onSelect, onBox, onSplit, onMerge, onDraw }: {
  doc: PDFDocumentProxy; file: string; page: number; items: BankItem[]; sel: string | null; tool: Tool;
  onSelect: (id: string) => void; onBox: (id: string, b: Box) => void; onSplit: (id: string, at: number) => void; onMerge: (keep: string, gone: string) => void; onDraw: (b: Box) => void;
}) {
  const host = useRef<HTMLDivElement>(null), layer = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string | null; edges: string; x: number; y: number; from: Box; now: Box } | null>(null);
  useEffect(() => {
    let live = true;
    void pageCanvas(doc, file, page).then(c => { if (live && host.current) { c.style.width = '100%'; c.style.display = 'block'; host.current.replaceChildren(c); } });
    return () => { live = false; };
  }, [doc, file, page]);
  const at = (e: PE) => { const r = layer.current!.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] as const; };
  const start = (e: PE, id: string | null, edges: string, from: Box) => {
    e.stopPropagation(); (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const [x, y] = at(e); setDrag({ id, edges, x, y, from, now: from });
  };
  const move = (e: PE) => {
    if (!drag) return;
    const [x, y] = at(e);
    setDrag({ ...drag, now: drag.id ? dragBox(drag.from, drag.edges, x - drag.x, y - drag.y)
      : [Math.min(x, drag.x), Math.min(y, drag.y), Math.abs(x - drag.x), Math.abs(y - drag.y)] });
  };
  const end = () => {
    if (!drag) return;
    const [, , w, h] = drag.now;
    if (drag.id) { if (drag.now.join() !== drag.from.join()) onBox(drag.id, drag.now); } else if (w > 0.02 && h > 0.02) onDraw(drag.now);
    setDrag(null);
  };
  const tap = (e: PE, b: BankItem) => {
    e.stopPropagation();
    if (tool === 'split' && b.id === sel) return onSplit(b.id, at(e)[1]);
    if (tool === 'merge' && sel && b.id !== sel) return onMerge(sel, b.id);
    onSelect(b.id);
  };
  const dim = 'dim' + useId().replace(/\W/g, ''); // url(#…) 안에서 ':'·'«' 같은 글자가 깨지지 않게
  const pct = ([x, y, w, h]: Box) => ({ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` });
  return (
    <div className="page-view">
      <div ref={host} />
      <div ref={layer} className="page-layer" onPointerDown={e => { if (tool === 'edit') { const [x, y] = at(e); start(e, null, '', [x, y, 0, 0]); } }} onPointerMove={move} onPointerUp={end}>
        {/* 상자 밖(머리글·쪽 번호 등 문항 아닌 영역)은 흐린 덮개로 */}
        <svg className="page-dim" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
          <mask id={dim}><rect width="1" height="1" fill="#fff" />{items.map(b => { const [x, y, w, h] = drag?.id === b.id ? drag.now : b.box!; return <rect key={b.id} x={x} y={y} width={w} height={h} fill="#000" />; })}</mask>
          <rect width="1" height="1" mask={`url(#${dim})`} />
        </svg>
        {items.map(b => {
          const box = drag?.id === b.id ? drag.now : b.box!;
          const on = b.id === sel;
          return (
            <div key={b.id} className={`qbox${on ? ' on' : ''}`} style={pct(box)} onPointerDown={e => tap(e, b)}>
              <span className="qlabel">{String(b.no).padStart(2, '0')}</span>
              {on && tool === 'edit' && ['lt', 't', 'rt', 'r', 'rb', 'b', 'lb', 'l'].map(k => <span key={k} className={`handle h-${k}`} aria-label={`경계 끌기 ${k}`} onPointerDown={e => start(e, b.id, k, b.box!)} />)}
            </div>
          );
        })}
        {drag && !drag.id && <div className="qbox drawing" style={pct(drag.now)} />}
      </div>
    </div>
  );
}
