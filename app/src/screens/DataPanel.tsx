import { useEffect, useRef, useState } from 'react';
import { backupAge, backupFileName, maskName, parseBackup, toBackup } from '../domain/backup';
import { hasSample, removeSample } from '../domain/sample';
import { emptyData, type Data } from '../domain/types';
import { useSession, useSetting } from '../store/session';
import { useNavigate } from 'react-router-dom';
import { Confirm, useMask } from '../ui';
import { ChangePassword } from './Lock';

/** 자료 관리 — runs/2026-12-04-자료관리/plan/02-spec.md. PC는 오른쪽 패널(480), 모바일은 전체 화면. 모달·confirm 창 없음. */

const counts = (d: Data) => ({
  students: d.students.length, assessments: d.assessments.length, mocks: d.mocks.length, targets: d.targets.length,
  other: d.items.length + d.standards.length + d.prescriptions.length + d.criteria.length + d.bank.length,
});

export function DataPanel({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  const s = useSession(), data = s.data, n = counts(data);
  const total = n.students + n.assessments + n.mocks + n.targets + n.other;
  const [mask, setMask] = useMask();
  const [lastBackup, setLastBackup] = useSetting<string | null>('lastBackup', null), age = backupAge(lastBackup);
  const [view, setView] = useState<'list' | 'password'>('list');
  const [changed, setChanged] = useState(false);
  const [msg, setMsg] = useState<Partial<Record<'down' | 'up' | 'sample' | 'del', string>>>({});
  const [pending, setPending] = useState<Data | null>(null);
  const [confirmSample, setConfirmSample] = useState(false), [sampleBusy, setSampleBusy] = useState(false);
  const [delStep, setDelStep] = useState<1 | 2>(1), [deleted, setDeleted] = useState(false);
  const file = useRef<HTMLInputElement>(null), head = useRef<HTMLHeadingElement>(null);

  useEffect(() => { head.current?.focus(); }, [view]);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);

  const download = () => {
    try {
      const url = URL.createObjectURL(new Blob([toBackup(data)], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = backupFileName(); a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setLastBackup(new Date().toLocaleDateString('sv-SE'));
      setMsg(m => ({ ...m, down: undefined }));
    } catch { setMsg(m => ({ ...m, down: '! 내려받지 못했어요\n다시 눌러 주세요' })); }
  };
  const pick = async (f: File | undefined) => {
    if (!f) return;
    const r = parseBackup(await f.text());
    setPending(r.ok ? r.data : null);
    setMsg(m => ({ ...m, up: r.ok ? undefined : r.error === 'version' ? '! 이 버전의 백업은 읽을 수 없어요' : '! AI-RO 브릿지 백업 파일이 아니에요' }));
    if (file.current) file.current.value = '';
  };
  const restore = async () => {
    try { await s.replaceAll(pending!); setPending(null); setDeleted(false); setMsg(m => ({ ...m, up: '백업을 불러왔어요' })); }
    catch { setMsg(m => ({ ...m, up: '! 불러오지 못했어요\n지금 자료는 그대로예요' })); }
  };
  const sample = async (remove: boolean) => {
    if (sampleBusy) return;
    setSampleBusy(true); setConfirmSample(false);
    try {
      if (!remove) { s.startPreview(); onClose(); nav('/home'); return; }
      const next = removeSample(data);
      await s.replaceAll(next);
      setDeleted(false);
      const message = '샘플 자료를 지웠어요';
      setMsg(m => ({ ...m, sample: message }));
    } catch { setMsg(m => ({ ...m, sample: '! 샘플 자료를 변경하지 못했어요\n다시 눌러 주세요' })); }
    finally { setSampleBusy(false); }
  };
  const removeAll = async () => {
    try { await s.replaceAll(emptyData()); setDelStep(1); setDeleted(true); setMsg(m => ({ ...m, del: undefined })); }
    catch { setMsg(m => ({ ...m, del: '! 지우지 못했어요\n다시 눌러 주세요' })); }
  };

  return (
    <>
      <button className="scrim desktop-only" aria-label="자료 관리 닫기" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="data-head">
        <div className="drawer-head">
          {view === 'list'
            ? <><h2 id="data-head" className="h3" tabIndex={-1} ref={head}>자료 관리</h2><button className="link" onClick={onClose}>닫기 ✕</button></>
            : <><button className="link" onClick={() => setView('list')}>← 자료 관리</button><h2 id="data-head" className="sr-only" tabIndex={-1} ref={head}>잠금 암호 바꾸기</h2></>}
        </div>

        {view === 'password' ? <section><ChangePassword onDone={() => { setChanged(true); setView('list'); }} /></section> : <>
          <section className="tint">
            <p className="eyebrow">01 NAME</p>
            <h3 className="h3">이름 가리기</h3>
            <p className="desc body-sm">연수·발표·사례 공유 때 모든 화면의 학생 이름을 가려요</p>
            <div className="row between" style={{ marginTop: 16 }}>
              <span className="title">이름 가리기</span>
              <div className="seg" role="group" aria-label="이름 가리기">
                <button aria-pressed={!mask} onClick={() => setMask(false)}>보임</button>
                <button aria-pressed={mask} onClick={() => setMask(true)}>가림</button>
              </div>
            </div>
            {mask
              ? <div className="row" style={{ marginTop: 12 }}><span className="caption">화면에는 이렇게 보여요</span><span className="value-box title" style={{ background: 'var(--canvas)' }}>{maskName('김민찬')}</span></div>
              : <p className="caption" style={{ marginTop: 12 }}>가림을 고르면 김*찬 형식으로 보여요</p>}
            <p className="caption muted" style={{ marginTop: 8 }}>저장된 이름은 그대로 두고 화면에서만 가려요{'\n'}인쇄물에도 같은 형식으로 나가요</p>
          </section>

          <section>
            <p className="eyebrow">02 BACKUP</p>
            <h3 className="h3">백업</h3>
            <p className="desc body-sm">이 기기 자료를 .json 파일 하나로 내려받고, 그 파일로 되살려요</p>
            {total > 0 && <p className={`caption ${age.stale ? 'alert' : 'muted'}`} style={{ marginTop: 8 }}>{age.stale ? `! ${age.text}
브라우저 자료가 지워지면 백업 파일로만 되살려요` : age.text}</p>}
            <div className="row" style={{ marginTop: 16, flexWrap: 'nowrap', alignItems: 'stretch' }}>
              <button className="btn primary" style={{ flex: '0 0 auto' }} disabled={!total} onClick={download}>백업 내려받기</button>
              <div className="warn grow"><p className="label">! 학생 정보가 들어 있어요</p><p className="caption">학교 지침에 맞는 곳에만 보관해요</p></div>
            </div>
            <p className="caption muted" style={{ marginTop: 8 }}>{total ? `파일 이름: ${backupFileName()} · 모든 자료가 한 파일에 담겨요` : '내려받을 자료가 없어요'}</p>
            <p className="caption muted">백업 파일은 잠금 암호로 잠기지 않아요{'\n'}안전한 곳에 보관하세요</p>
            {msg.down && <p className="caption alert" role="alert">{msg.down}</p>}

            <div className="row" style={{ marginTop: 16, flexWrap: 'nowrap', alignItems: 'stretch' }}>
              <button className="btn" style={{ flex: '0 0 auto' }} onClick={() => file.current?.click()}>백업 불러오기</button>
              <div className="warn grow"><p className="label">! 학생 정보가 들어 있는 파일이에요</p></div>
              <input ref={file} type="file" accept=".json,application/json" hidden onChange={e => void pick(e.target.files?.[0])} />
            </div>
            <p className="caption muted" style={{ marginTop: 8 }}>.json 백업 파일만 읽어요{'\n'}이전 버전 백업도 읽어요</p>
            {msg.up && <p className="caption alert" role="status">{msg.up}</p>}
            {pending && (
              <div className="box stack" style={{ marginTop: 12 }}>
                <p className="title">이 백업으로 바꿀까요?</p>
                <p className="body-sm">학생 {pending.students.length}명 · 평가 {pending.assessments.length}개 · 모의고사 {pending.mocks.length}건</p>
                <p className="caption">지금 이 기기에 있는 자료는 이 백업 내용으로 바뀌어요</p>
                <div className="row"><button className="btn" onClick={restore}>바꾸기</button><button className="link" onClick={() => setPending(null)}>취소</button></div>
              </div>
            )}
          </section>

          <section className="panel">
            <div className="card">
              <p className="eyebrow">03 SAMPLE</p>
              <h3 className="h3">샘플 자료</h3>
              <p className="desc body-sm">가상 학생 12명의 평가와 모의고사로 진단·상담·학습지 인쇄를 체험해요</p>
              <button className="btn block" style={{ marginTop: 16 }} disabled={sampleBusy} onClick={() => void sample(false)}>샘플 자료 불러오기</button>
              {hasSample(data) && (confirmSample
                ? <Confirm text="불러온 샘플 자료를 지울까요? 직접 넣은 자료에 연결된 학생과 문항은 보관해요." onYes={() => void sample(true)} onNo={() => setConfirmSample(false)} />
                : <button className="link" disabled={sampleBusy} onClick={() => setConfirmSample(true)}>샘플 자료만 지우기</button>)}
              <p className="caption muted" style={{ marginTop: 8 }}>샘플 학생은 실제 학생이 아니에요{'\n'}체험을 마치면 실제 데이터로 돌아갈 수 있어요</p>
              {msg.sample && <p className="caption alert" role="status">{msg.sample}</p>}
            </div>
          </section>

          <section>
            <p className="eyebrow">04 STORAGE</p>
            <h3 className="h3">저장 위치</h3>
            <p className="title" style={{ marginTop: 4 }}>이 기기 브라우저에만 저장돼요</p>
            {!total && <p className="body-sm" style={{ marginTop: 12 }}>이 기기에 저장된 자료가 없어요</p>}
            <div className="counts" style={{ marginTop: 12 }}>
              {([['학생', n.students, '명'], ['평가', n.assessments, '개'], ['모의고사', n.mocks, '건'], ['목표 전형', n.targets, '개']] as const).map(([k, v, u]) => (
                <div key={k} className="value-box"><p className="caption">{k}</p><p className="title">{v}{u}</p></div>
              ))}
            </div>
            {n.targets > 0 && <p style={{ marginTop: 8, textAlign: 'right' }}><span className="tag">교사 입력·미검수</span></p>}
            <p className="body-sm" style={{ marginTop: 8 }}>그 밖의 자료 {n.other}건 · 문항별 정오, 성취기준, 처방, 기준, 문항 은행</p>
            <p className="caption muted" style={{ marginTop: 8 }}>· 다른 기기나 다른 브라우저에서는 이 자료가 보이지 않아요<br />· 브라우저의 사이트 데이터를 지우면 자료도 사라져요{'\n'}백업 파일을 따로 보관해요</p>
            <div style={{ borderTop: '1px solid var(--hairline-soft)', marginTop: 16, paddingTop: 8 }}>
              <button className="btn" onClick={async () => {
                try { await s.lockNow(); onClose(); } catch { setMsg(m => ({ ...m, del: '잠그지 못했어요. 다시 시도해 주세요.' })); }
              }}>{s.hasPassword ? '지금 잠그기' : '암호 설정하고 잠그기'}</button>
              {s.hasPassword && <button className="link" onClick={() => { setChanged(false); setView('password'); }}>잠금 암호 바꾸기</button>}
              {changed && <p className="caption" role="status">잠금 암호를 바꿨어요</p>}
            </div>
          </section>

          <section className="panel">
            <div className="card">
              <p className="eyebrow">05 DELETE</p>
              <h3 className="h3">모두 지우기</h3>
              <p className="desc body-sm">이 기기에 저장된 학생 자료를 모두 지워요{'\n'}지우기 전에 백업을 내려받아요</p>
              {delStep === 1 ? <>
                <button className="btn block" style={{ marginTop: 16 }} disabled={!total} onClick={() => setDelStep(2)}>모두 지우기</button>
                {!total && <p className="caption" style={{ marginTop: 8 }}>{deleted ? '모든 자료를 지웠어요' : '지울 자료가 없어요'}</p>}
              </> : <>
                <button className="link" style={{ marginTop: 8 }} onClick={download}>먼저 백업 내려받기</button>
                <div className="box strong stack">
                  <h4 className="h3">정말 지울까요?</h4>
                  <p className="body-sm">학생 {n.students}명 · 평가 {n.assessments}개 · 모의고사 {n.mocks}건 · 목표 전형 {n.targets}개 · 그 밖의 자료 {n.other}건이 지워져요</p>
                  <p className="caption">지운 자료는 되살릴 수 없어요{'\n'}백업 파일이 있으면 그 파일로만 되살려요</p>
                  {msg.del && <p className="alert" role="alert">{msg.del}</p>}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <button className="btn strong" onClick={removeAll}>✕ 지우기</button>
                    <button className="btn" onClick={() => setDelStep(1)}>취소</button>
                  </div>
                </div>
              </>}
            </div>
          </section>
        </>}
      </aside>
    </>
  );
}
