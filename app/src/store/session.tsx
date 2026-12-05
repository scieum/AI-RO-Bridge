import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { emptyData, type Data, type StoreName } from '../domain/types';
import * as vault from './vault';

/** 15분 동안 쓰지 않으면 다시 잠근다(잠금 설계서 기본값, 사용자 확인 전). */
export const IDLE_MS = 15 * 60_000;

export type Phase =
  | { kind: 'loading' } | { kind: 'unsupported' }
  | { kind: 'new'; wiped?: boolean }
  | { kind: 'locked'; relocked?: boolean; waitUntil: number }
  | { kind: 'open' };

interface Session {
  phase: Phase; data: Data;
  retry(): void;
  setup(password: string): Promise<void>;
  unlock(password: string): Promise<void>;
  wipe(): Promise<void>;
  /** 저장소 하나를 바꾸고 이 기기에 저장. 실패하면 화면 자료도 그대로 둔다. */
  save<K extends StoreName>(name: K, rows: Data[K]): Promise<void>;
  /** 모든 저장소를 한 번에 바꾼다(백업 불러오기·샘플·모두 지우기). */
  replaceAll(data: Data): Promise<void>;
  checkPassword(password: string): Promise<void>;
  changePassword(oldPassword: string, newPassword: string): Promise<void>;
}
const Ctx = createContext<Session | null>(null);
export const useSession = () => useContext(Ctx)!;
export const useData = () => useContext(Ctx)!.data;

export function SessionProvider({ children, active = true }: { children: ReactNode; active?: boolean }) {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [data, setData] = useState<Data>(emptyData);
  const key = useRef<CryptoKey | null>(null), dataRef = useRef(data);
  dataRef.current = data;

  const load = useCallback(async () => {
    const s = await vault.lockState();
    setPhase(s.kind === 'locked' ? { kind: 'locked', waitUntil: s.waitUntil } : s);
  }, []);
  const started = useRef(false);
  useEffect(() => {
    if (active && !started.current) {
      started.current = true;
      void load();
    }
  }, [active, load]);

  const open = (k: CryptoKey, d: Data) => { key.current = k; setData(d); setPhase({ kind: 'open' }); };
  const lock = useCallback((relocked: boolean) => {
    key.current = null; setData(emptyData()); // 잠긴 동안 학생 자료를 메모리·화면에 두지 않는다
    setPhase({ kind: 'locked', relocked, waitUntil: 0 });
  }, []);

  useEffect(() => {
    if (phase.kind !== 'open') return;
    let timer = setTimeout(() => lock(true), IDLE_MS);
    const touch = () => { clearTimeout(timer); timer = setTimeout(() => lock(true), IDLE_MS); };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    events.forEach(e => window.addEventListener(e, touch, { passive: true }));
    return () => { clearTimeout(timer); events.forEach(e => window.removeEventListener(e, touch)); };
  }, [phase.kind, lock]);

  const value: Session = {
    phase, data,
    retry: () => { setPhase({ kind: 'loading' }); void load(); },
    setup: async pw => { const r = await vault.setup(pw); open(r.key, r.data); },
    unlock: async pw => { const r = await vault.unlock(pw); open(r.key, r.data); },
    wipe: async () => { await vault.wipe(); key.current = null; setData(emptyData()); setPhase({ kind: 'new', wiped: true }); },
    save: async (name, rows) => { await vault.saveStore(key.current!, name, rows); setData(d => ({ ...d, [name]: rows })); },
    replaceAll: async d => { await vault.saveAll(key.current!, d); setData(d); },
    checkPassword: pw => vault.checkPassword(pw),
    changePassword: async (oldPw, newPw) => { key.current = await vault.changePassword(oldPw, newPw, dataRef.current); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** 학생 자료가 아닌 이 기기 브라우저의 화면 설정(저장소 밖). */
export function useSetting<T>(name: 'mask' | 'lastClass' | 'paper', initial: T): [T, (v: T) => void] {
  const k = `airo-bridge:${name}`;
  const [v, setV] = useState<T>(() => { try { const s = localStorage.getItem(k); return s === null ? initial : JSON.parse(s); } catch { return initial; } });
  useEffect(() => {
    const on = (e: StorageEvent | Event) => { if (!(e instanceof StorageEvent) || e.key === k) { try { const s = localStorage.getItem(k); setV(s === null ? initial : JSON.parse(s)); } catch { /* 설정을 못 읽으면 기본값 */ } } };
    window.addEventListener('storage', on); window.addEventListener('airo-setting', on);
    return () => { window.removeEventListener('storage', on); window.removeEventListener('airo-setting', on); };
  }, [k]); // eslint-disable-line react-hooks/exhaustive-deps
  return [v, (nv: T) => { try { localStorage.setItem(k, JSON.stringify(nv)); } catch { /* 저장이 막혀도 화면은 바꾼다 */ } setV(nv); window.dispatchEvent(new Event('airo-setting')); }];
}
