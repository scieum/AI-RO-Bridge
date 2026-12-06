import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { maskName } from './domain/backup';
import { SYMBOL, type Verdict } from './domain/minimum';
import type { Student } from './domain/types';
import { hasSample, removeSample } from './domain/sample';
import { useSession, useSetting } from './store/session';

export const useMask = () => useSetting<boolean>('mask', true);

/** 학생 이름(name/): 이름 가리기가 켜져 있으면 김*찬 형식. */
export function Name({ student }: { student: Student | undefined }) {
  const [mask] = useMask();
  if (!student) return <span>–</span>;
  return <span>{mask ? maskName(student.name) : student.name}</span>;
}
export function MaskTag() {
  const [mask] = useMask();
  return <span className="tag">{mask ? '이름 가림' : '이름 보임'}</span>;
}
/** 판정 칩(chip/): 기호 1개 + 판정 라벨. 색만으로 뜻을 전하지 않는다. */
export const Chip = ({ verdict }: { verdict: Verdict }) => <span className="chip" data-v={verdict}>{SYMBOL[verdict]} {verdict}</span>;
export const Unchecked = () => <span className="tag">교사 입력·미검수</span>;
export const AiroTag = () => <span className="tag airo">강원아이로</span>;

function Logo() {
  const [failed, setFailed] = useState(false);
  return failed ? <span className="label">강원아이로</span>
    : <img className="logo" src="./gangwon-airo-logo.png" alt="강원아이로" onError={() => setFailed(true)} />;
}

const workspaces = [
  { title: '학급 진단', to: '/home', routes: ['home', 'diagnosis', 'standards'] },
  { title: '학생 상담', to: '/students', routes: ['students', 'student', 'counsel', 'minimum', 'criteria'] },
  { title: '문항 은행', to: '/bank', routes: ['bank'] },
  { title: '자료 넣기', to: '/input', routes: ['input'] },
];

export function TopBar({ onData }: { onData: () => void }) {
  const session = useSession(), nav = useNavigate();
  const [leaving, setLeaving] = useState(false), [error, setError] = useState('');
  const legacy = !session.preview && hasSample(session.data);
  const returnHome = async () => {
    setLeaving(true); setError('');
    try {
      if (legacy) await session.replaceAll(removeSample(session.data));
      else session.endPreview();
      nav('/home', { replace: true });
    } catch { setError('실제 자료를 열지 못했어요. 다시 시도해 주세요.'); }
    finally { setLeaving(false); }
  };
  const route = useLocation().pathname.split('/')[1];
  return <header className="topbar">
    <div className="wrap"><Link className="home brand-home" aria-label="AI-RO 브릿지 홈" to="/home">AI-RO 브릿지<Logo /></Link>
      {!session.preview && <button className="btn end" onClick={onData}>자료 관리</button>}</div>
    <nav className="work-nav" aria-label="업무 메뉴"><div className="wrap">{workspaces.map(w =>
      <Link key={w.to} to={w.to} aria-current={w.routes.includes(route) ? 'page' : undefined}>{w.title}</Link>
    )}</div></nav>
    {(session.preview || legacy) && <div className="sample-banner"><div className="wrap">
      <span>{session.preview ? '샘플 데이터 체험 중 · 체험 중 변경은 임시로 보관해요' : '이전에 불러온 샘플이 실제 자료와 함께 표시돼요'}</span>
      <button className="btn" disabled={leaving} onClick={() => void returnHome()}>{legacy ? '샘플만 지우고 실제 데이터로 돌아가기' : '실제 데이터로 돌아가기'}</button>
      {error && <span role="alert">{error}</span>}
    </div></div>}
  </header>;
}

export function Section({ eyebrow, title, desc, tone, children, right }: { eyebrow?: string; title?: string; desc?: string; tone?: 'tint' | 'panel'; children?: ReactNode; right?: ReactNode }) {
  return (
    <section className={`band ${tone ?? ''}`}>
      <div className="wrap">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        {title && <div className="row between"><h2 className="h2">{title}</h2>{right}</div>}
        {desc && <p className="desc">{desc}</p>}
        {children && <div style={{ marginTop: title ? 24 : 0 }}>{children}</div>}
      </div>
    </section>
  );
}

/** 두 단계 지우기(브라우저 확인 창 없이). */
export function Confirm({ text, onYes, onNo, yes = '지우기' }: { text: string; onYes: () => void; onNo: () => void; yes?: string }) {
  return <div className="confirm-band"><p className="body-sm" style={{ fontWeight: 600 }}>{text}</p><div className="row"><button className="btn" onClick={onYes}>{yes}</button><button className="btn" onClick={onNo}>취소</button></div></div>;
}
