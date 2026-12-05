import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type Ref } from 'react';
import { useSession } from '../store/session';
import { LockError, MIN_LENGTH } from '../store/vault';

/** 이 기기 잠금(F19) — runs/2026-12-04-기기잠금/plan/02-spec.md. 잠긴 동안 학생 자료를 화면에 0건 둔다. */

const LockIcon = () => (
  <svg className="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <rect x="5" y="11" width="14" height="10" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

export function PasswordField({ label, value, onChange, error, rule, disabled, inputRef }: {
  label: string; value: string; onChange: (v: string) => void; error?: string | null; rule?: boolean; disabled?: boolean; inputRef?: Ref<HTMLInputElement>;
}) {
  const id = useId();
  return (
    <div style={{ marginTop: 24 }}>
      <label className="label" htmlFor={id}>{label}</label>
      <input id={id} ref={inputRef} className={`input ${error ? 'error' : ''}`} style={{ height: 48, marginTop: 8 }} type="password" autoComplete="off"
        value={value} onChange={e => onChange(e.target.value)} disabled={disabled} aria-invalid={!!error} aria-describedby={`${id}-msg`} autoFocus />
      <p id={`${id}-msg`} className={error ? 'alert' : 'caption muted'} style={{ marginTop: 6 }} role={error ? 'alert' : undefined}>
        {error ? `! ${error}` : rule ? `ⓘ ${MIN_LENGTH}자 이상으로 정해요` : ''}
      </p>
    </div>
  );
}

/** 대기 중 남은 초. 화면 읽기 프로그램에는 시작·끝만 알린다(매초 읽지 않음). */
export function useWait() {
  const [until, setUntil] = useState(0), [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (until <= Date.now()) return;
    const t = setInterval(() => { setNow(Date.now()); if (Date.now() >= until) { setUntil(0); clearInterval(t); } }, 1000);
    return () => clearInterval(t);
  }, [until]);
  const left = until > now ? Math.ceil((until - now) / 1000) : 0;
  return { left, start: (u: number) => { setNow(Date.now()); setUntil(u); } };
}
export function WaitNotice({ left }: { left: number }) {
  return (
    <div style={{ marginTop: 6 }}>
      <p className="alert" role="alert">! 5번 연속 맞지 않았어요. 30초 뒤에 다시 입력해 주세요</p>
      <p className="caption" aria-hidden="true">{left}초 남았어요</p>
      <p className="caption muted">틀린 횟수 때문에 자료가 지워지지는 않아요</p>
    </div>
  );
}

const StoredLine = () => <p className="caption muted" style={{ marginTop: 24 }}>이 기기 브라우저에만 저장돼요{'\n'}잠금 암호는 저장하지 않아요</p>;

function Frame({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="topbar"><div className="wrap"><span className="title">AI-RO 브릿지</span></div></header>
      <main className="lock-band"><div className="lock-card">{children}</div></main>
    </>
  );
}
function Head({ title, desc, step, extra }: { title: string; desc: string; step?: string; extra?: ReactNode }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <p className="eyebrow">LOCK</p>
      <LockIcon />
      <h1 className="h2">{title}</h1>
      {step && <p className="caption muted" style={{ marginTop: 8 }}>{step}</p>}
      <p className="desc">{desc}</p>
      {extra}
      <p style={{ marginTop: 12 }}><span className="tag">강원아이로 계정 암호가 아니에요</span></p>
    </div>
  );
}

export function LockScreen() {
  const s = useSession(), phase = s.phase;
  const [step, setStep] = useState<1 | 2>(1);
  const [pw, setPw] = useState(''), [first, setFirst] = useState('');
  const [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState<'closed' | 'open' | 'confirm'>('closed'), [wipeErr, setWipeErr] = useState(false);
  const [corrupt, setCorrupt] = useState(false);
  const wait = useWait();
  const input = useRef<HTMLInputElement>(null);
  const fail = (m: string) => { setErr(m); setPw(''); input.current?.focus(); };
  const savedWait = phase.kind === 'locked' ? phase.waitUntil : 0; // 새로 고침해도 대기는 이어진다
  useEffect(() => { if (savedWait > Date.now()) wait.start(savedWait); }, [savedWait]); // eslint-disable-line react-hooks/exhaustive-deps

  if (phase.kind === 'loading' || phase.kind === 'open') return <Frame><p className="caption muted" style={{ textAlign: 'center' }}>여는 중…</p></Frame>;
  if (phase.kind === 'unsupported') return (
    <Frame>
      <Head title="이 기기 잠금" desc="" />
      <h2 className="h3" style={{ marginTop: 24 }}>이 브라우저에서는 잠금을 쓸 수 없어요</h2>
      <p className="body-sm" style={{ marginTop: 8 }}>크롬·엣지 최신판에서 열고, 사이트 데이터 저장을 허용해 주세요</p>
      <button className="btn" style={{ marginTop: 16 }} onClick={s.retry}>다시 시도</button>
      <StoredLine />
    </Frame>
  );

  if (phase.kind === 'new') {
    const submit = async (e: FormEvent) => {
      e.preventDefault();
      if (step === 1) { if (pw.length < MIN_LENGTH) return; setFirst(pw); setPw(''); setErr(null); setStep(2); return; }
      if (pw !== first) return fail('두 암호가 달라요\n다시 입력해 주세요');
      setBusy(true);
      try { await s.setup(pw); } catch { setErr('잠그지 못했어요\n자료는 그대로예요\n다시 눌러 주세요'); } finally { setBusy(false); }
    };
    return (
      <Frame>
        <Head title="잠금 암호 정하기" step={`${step} / 2`} desc="이 기기 브라우저에 저장하는 자료를 이 암호로 잠가요{'\n'}앱을 열 때마다 이 암호를 넣어요"
          extra={phase.wiped
            ? <div className="band tint" style={{ padding: 12, marginTop: 12, textAlign: 'left' }}><p className="body-sm">이 기기 자료를 모두 지웠어요</p><p className="caption muted">백업 파일이 있으면 새 암호를 정한 뒤 자료 관리 → 백업 불러오기로 되살려요</p></div>
            : <p className="caption muted" style={{ marginTop: 8 }}>이 기기에는 아직 자료가 없어요{'\n'}암호를 정한 뒤 자료를 넣거나 샘플로 둘러봐요</p>} />
        <form onSubmit={submit}>
          <PasswordField key={step} inputRef={input} label={step === 1 ? '새 암호' : '한 번 더 입력'} value={pw} onChange={v => { setPw(v); if (step === 1) setErr(null); }} error={err} rule={step === 1 && !err} />
          {step === 2 && (
            <div className="warn" style={{ marginTop: 16, padding: '12px 16px' }}>
              <p className="label">! 암호를 잊으면 자료를 되살릴 수 없어요</p>
              <p className="body-sm">앱을 연 뒤 자료 관리에서 백업 파일을 내려받아 두세요</p>
              <p className="caption muted">백업 파일은 이 잠금 암호로 잠기지 않아요{'\n'}학생 정보가 들어 있으니 안전한 곳에 보관하세요</p>
            </div>
          )}
          <div className="row" style={{ marginTop: 16 }}>
            {step === 2 && <button type="button" className="link" onClick={() => { setStep(1); setPw(''); setErr(null); }}>← 이전</button>}
            <button className="btn primary grow" style={{ minHeight: 48 }} disabled={busy || (step === 1 ? pw.length < MIN_LENGTH : !pw)}>{step === 1 ? '다음' : '암호 정하기'}</button>
          </div>
        </form>
        <StoredLine />
      </Frame>
    );
  }

  const unlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!pw || wait.left) return;
    setBusy(true); setCorrupt(false);
    try { await s.unlock(pw); } catch (x) {
      const r = x instanceof LockError ? x : null;
      if (r?.reason === 'wait') { setErr(null); setPw(''); wait.start(r.waitUntil); }
      else if (r?.reason === 'wrong') fail('암호가 맞지 않아요\n다시 입력해 주세요');
      else { setCorrupt(true); setErr('자료를 열지 못했어요\n다시 시도해 주세요'); }
    } finally { setBusy(false); }
  };
  const doWipe = async () => { setWipeErr(false); try { await s.wipe(); } catch { setWipeErr(true); } };
  return (
    <Frame>
      <Head title="이 기기 잠금" desc={phase.relocked ? '15분 동안 쓰지 않아 잠갔어요\n다시 열려면 잠금 암호를 넣어요' : '이 기기 브라우저에 저장된 자료를 암호로 잠가 두었어요\n이 기기에서 정한 잠금 암호를 넣어요'} />
      <form onSubmit={unlock}>
        <PasswordField inputRef={input} label="잠금 암호" value={pw} onChange={setPw} error={wait.left ? null : err} disabled={!!wait.left} />
        {!!wait.left && <WaitNotice left={wait.left} />}
        {corrupt && <button type="button" className="btn" style={{ marginTop: 8 }} onClick={() => { setCorrupt(false); setErr(null); }}>다시 시도</button>}
        <button className="btn primary block" style={{ minHeight: 48, marginTop: 16 }} disabled={busy || !pw || !!wait.left}>잠금 풀기</button>
      </form>
      {forgot === 'closed' && <p style={{ textAlign: 'center', marginTop: 8 }}><button className="link blue" onClick={() => setForgot('open')}>암호를 잊었어요</button></p>}
      {forgot === 'open' && (
        <div className="box stack" style={{ marginTop: 16 }}>
          <p className="title">잠금 암호는 되살릴 수 없어요</p>
          <p className="body-sm">이 앱은 암호를 어디에도 남기지 않아요{'\n'}암호 없이는 잠긴 자료를 열 수도, 백업으로 내려받을 수도 없어요</p>
          <p className="body-sm">백업 파일이 있으면: 이 기기 자료를 지우고 새 암호를 정한 뒤, 자료 관리 → 백업 불러오기로 되살려요</p>
          <button className="btn block" onClick={() => setForgot('confirm')}>이 기기 자료 모두 지우고 새로 시작</button>
          <button className="link" onClick={() => setForgot('closed')}>닫기</button>
        </div>
      )}
      {forgot === 'confirm' && (
        <div className="box strong stack" style={{ marginTop: 16 }}>
          <h2 className="h3">정말 지울까요?</h2>
          <p className="body-sm">이 기기에 잠긴 학생 자료가 모두 지워져요</p>
          <p className="caption">지운 자료는 되살릴 수 없어요{'\n'}백업 파일이 있으면 그 파일로만 되살려요</p>
          {wipeErr && <p className="alert" role="alert">! 지우지 못했어요{'\n'}다시 눌러 주세요</p>}
          <div className="row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button className="btn strong" onClick={doWipe}>✕ 지우기</button>
            <button className="btn" onClick={() => setForgot('closed')}>취소</button>
          </div>
        </div>
      )}
      <StoredLine />
    </Frame>
  );
}

/** 암호 바꾸기 틀(자료 관리 안): 기존 암호 → 새 암호 → 한 번 더. '암호를 잊었어요'는 두지 않는다. */
export function ChangePassword({ onDone }: { onDone: () => void }) {
  const s = useSession();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [pw, setPw] = useState(''), [old, setOld] = useState(''), [next, setNext] = useState('');
  const [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const wait = useWait();
  const input = useRef<HTMLInputElement>(null);
  const fail = (m: string) => { setErr(m); setPw(''); input.current?.focus(); };
  const go = (n: 1 | 2 | 3) => { setStep(n); setPw(''); setErr(null); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      setBusy(true);
      try { await s.checkPassword(pw); setOld(pw); go(2); } catch (x) {
        const r = x instanceof LockError ? x : null;
        if (r?.reason === 'wait') { setErr(null); setPw(''); wait.start(r.waitUntil); } else fail('암호가 맞지 않아요\n다시 입력해 주세요');
      } finally { setBusy(false); }
    } else if (step === 2) {
      if (pw === old) return fail('기존 암호와 달라야 해요');
      setNext(pw); go(3);
    } else {
      if (pw !== next) return fail('두 암호가 달라요\n다시 입력해 주세요');
      setBusy(true);
      try { await s.changePassword(old, next); onDone(); } catch { setErr('잠그지 못했어요\n자료는 그대로예요\n다시 눌러 주세요'); } finally { setBusy(false); }
    }
  };
  return (
    <div>
      <Head title="잠금 암호 바꾸기" step={`${step} / 3`} desc="기존 암호를 넣은 뒤 새 암호를 정해요" />
      <form onSubmit={submit}>
        <PasswordField key={step} inputRef={input} label={['기존 암호', '새 암호', '한 번 더 입력'][step - 1]} value={pw} onChange={setPw}
          error={wait.left ? null : err} rule={step === 2 && !err} disabled={!!wait.left} />
        {!!wait.left && <WaitNotice left={wait.left} />}
        {step === 3 && <div className="warn" style={{ marginTop: 16 }}><p className="label">! 새 암호를 잊으면 자료를 되살릴 수 없어요</p></div>}
        <div className="row" style={{ marginTop: 16 }}>
          {step > 1 && <button type="button" className="link" onClick={() => go((step - 1) as 1 | 2)}>← 이전</button>}
          <button className="btn primary grow" style={{ minHeight: 48 }} disabled={busy || !pw || !!wait.left || (step === 2 && pw.length < MIN_LENGTH)}>
            {step === 3 ? '암호 바꾸기' : '다음'}
          </button>
        </div>
      </form>
      <StoredLine />
    </div>
  );
}
