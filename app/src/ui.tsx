import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { maskName } from './domain/backup';
import { SYMBOL, type Verdict } from './domain/minimum';
import type { Student } from './domain/types';
import { useSetting } from './store/session';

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

export function TopBar({ onData }: { onData: () => void }) {
  const nav = useNavigate();
  return (
    <header className="topbar">
      <div className="wrap">
        <button className="home" onClick={() => nav('/home')}>AI-RO 브릿지</button>
        <Logo />
        <button className="btn end" onClick={onData}>자료 관리</button>
      </div>
    </header>
  );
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
export function Confirm({ text, onYes, onNo }: { text: string; onYes: () => void; onNo: () => void }) {
  return <div className="confirm-band"><p className="body-sm" style={{ fontWeight: 600 }}>{text}</p><div className="row"><button className="btn" onClick={onYes}>지우기</button><button className="btn" onClick={onNo}>취소</button></div></div>;
}
