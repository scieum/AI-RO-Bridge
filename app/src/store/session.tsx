import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { emptyData, type Data, type StoreName } from '../domain/types';
import * as vault from './vault';
import { addSample } from '../domain/sample';

export type Phase =
  | { kind: 'loading' } | { kind: 'unsupported' }
  | { kind: 'new'; wiped?: boolean }
  | { kind: 'locked'; relocked?: boolean; waitUntil: number }
  | { kind: 'open' };

interface Session {
  phase: Phase; data: Data;
  preview: boolean;
  startPreview(): Data;
  endPreview(): void;
  retry(): void;
  setup(password: string): Promise<void>;
  hasPassword: boolean;
  lockNow(): Promise<void>;
  cancelSetup(): void;
  unlock(password: string, remember?: boolean): Promise<void>;
  wipe(): Promise<void>;
  /** 저장소 하나를 바꾸고 이 기기에 저장. 실패하면 화면 자료도 그대로 둔다. */
  save<K extends StoreName>(name: K, rows: Data[K]): Promise<void>;
  /** 모든 저장소를 한 번에 바꾼다(백업 불러오기·샘플·모두 지우기). */
  replaceAll(data: Data): Promise<void>;
  checkPassword(password: string): Promise<void>;
  changePassword(oldPassword: string, newPassword: string): Promise<void>;
}
/** 테스트에서 자료를 직접 넣어 화면을 그릴 때만 바깥에서 쓴다. */
export const Ctx = createContext<Session | null>(null);
export const useSession = () => useContext(Ctx)!;
export const useData = () => useContext(Ctx)!.data;

export function SessionProvider({ children, active = true }: { children: ReactNode; active?: boolean }) {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [data, setData] = useState<Data>(emptyData);
  const [hasPassword, setHasPassword] = useState(false);
  const [demo, setDemo] = useState<Data | null>(null);
  const key = useRef<CryptoKey | null>(null), dataRef = useRef(data);
  dataRef.current = data;

  const load = useCallback(async () => {
    const s = await vault.lockState();
    if (s.kind !== 'unsupported') {
      try {
        const device = await vault.openDevice();
        if (device) { key.current = device.key; setHasPassword(device.protectedByPassword); setData(device.data); setPhase({ kind: 'open' }); return; }
      } catch { setPhase({ kind: 'unsupported' }); return; }
    }
    setPhase(s.kind === 'locked' ? { kind: 'locked', waitUntil: s.waitUntil } : s);
  }, []);
  const started = useRef(false);
  useEffect(() => {
    if (active && !started.current) {
      started.current = true;
      void load();
    }
  }, [active, load]);

  // 브라우저가 저장 공간이 모자랄 때 이 사이트 자료를 지우지 않도록 요청한다. 거절돼도 앱은 그대로 동작한다.
  useEffect(() => { if (phase.kind === 'open') void navigator.storage?.persist?.().catch(() => false); }, [phase.kind]);

  const open = (k: CryptoKey, d: Data) => { key.current = k; setData(d); setPhase({ kind: 'open' }); };
  const lock = useCallback((relocked: boolean) => {
    key.current = null; setDemo(null); setData(emptyData());
    setPhase({ kind: 'locked', relocked, waitUntil: 0 });
  }, []);

  useEffect(() => {
    const syncLock = (event: StorageEvent) => {
      if (event.key === 'airo-bridge:manual-lock') lock(true);
    };
    window.addEventListener('storage', syncLock);
    return () => window.removeEventListener('storage', syncLock);
  }, [lock]);
  const finishLock = () => {
    lock(true);
    try { localStorage.setItem('airo-bridge:manual-lock', crypto.randomUUID()); } catch { /* current tab is locked */ }
  };

  const value: Session = {
    phase, hasPassword, data: demo ?? data, preview: !!demo,
    startPreview: () => { const next = demo ?? addSample(emptyData()); setDemo(next); return next; },
    endPreview: () => setDemo(null),
    retry: () => { setPhase({ kind: 'loading' }); void load(); },
    lockNow: async () => {
      if (!hasPassword) { setPhase({ kind: 'new' }); return; }
      await vault.forgetOpen(); finishLock();
    },
    cancelSetup: () => setPhase({ kind: 'open' }),
    setup: async pw => { await vault.setup(pw, dataRef.current); setHasPassword(true); finishLock(); },
    unlock: async (pw, remember) => { const r = await vault.unlock(pw); if (remember) await vault.rememberOpen(r.key); setHasPassword(true); open(r.key, r.data); },
    wipe: async () => { await vault.wipe(); key.current = null; setData(emptyData()); setHasPassword(false); await load(); },
    save: async (name, rows) => {
      if (demo) { setDemo(d => d && ({ ...d, [name]: rows })); return; }
      await vault.saveStore(key.current!, name, rows); setData(d => ({ ...d, [name]: rows }));
    },
    replaceAll: async d => {
      if (demo) { setDemo(current => current && d); return; }
      await vault.saveAll(key.current!, d); setData(d);
    },
    checkPassword: pw => vault.checkPassword(pw),
    changePassword: async (oldPw, newPw) => { key.current = await vault.changePassword(oldPw, newPw, dataRef.current); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** 학생 자료가 아닌 이 기기 브라우저의 화면 설정(저장소 밖). */
export function useSetting<T>(name: 'mask' | 'lastClass' | 'paper' | 'lastBackup', initial: T): [T, (v: T) => void] {
  const { preview } = useSession();
  const k = preview && name === 'lastClass' ? 'airo-bridge:demo-class' : `airo-bridge:${name}`;
  const [v, setV] = useState<T>(() => { try { const s = localStorage.getItem(k); return s === null ? initial : JSON.parse(s); } catch { return initial; } });
  useEffect(() => {
    const on = (e: StorageEvent | Event) => { if (!(e instanceof StorageEvent) || e.key === k) { try { const s = localStorage.getItem(k); setV(s === null ? initial : JSON.parse(s)); } catch { /* 설정을 못 읽으면 기본값 */ } } };
    window.addEventListener('storage', on); window.addEventListener('airo-setting', on);
    return () => { window.removeEventListener('storage', on); window.removeEventListener('airo-setting', on); };
  }, [k]); // eslint-disable-line react-hooks/exhaustive-deps
  return [v, (nv: T) => { try { localStorage.setItem(k, JSON.stringify(nv)); } catch { /* 저장이 막혀도 화면은 바꾼다 */ } setV(nv); window.dispatchEvent(new Event('airo-setting')); }];
}
