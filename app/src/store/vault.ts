import Dexie, { type Table } from 'dexie';
import { emptyData, STORES, type Data, type StoreName } from '../domain/types';

/**
 * 이 기기 잠금(F19). 학생 자료 9개 저장소를 교사가 정한 암호로 AES-GCM 암호화해 IndexedDB에 둔다.
 * 암호는 어디에도 저장하지 않고, 암호에서 만든 키로 '확인값'을 풀어 맞는 암호인지 본다. 키는 메모리에만 있다(탭을 닫으면 잠김).
 */
export const MIN_LENGTH = 4, MAX_FAILS = 5, WAIT_MS = 30_000;
const ITERATIONS = 310_000, CHECK = 'airo-bridge-lock';

interface Sealed { iv: Uint8Array; data: ArrayBuffer }
interface LockMeta { id: 'lock'; salt: Uint8Array; check: Sealed; fails: number; waitUntil: number }
interface Box { name: StoreName; sealed: Sealed }

class VaultDB extends Dexie {
  meta!: Table<LockMeta, string>;
  boxes!: Table<Box, string>;
  device!: Table<{ id: string; key: CryptoKey }, string>;
  constructor() {
    super('airo-bridge');
    this.version(1).stores({ meta: 'id', boxes: 'name' });
    this.version(2).stores({ device: 'id' });
  }
}
const db = new VaultDB();
const enc = new TextEncoder(), dec = new TextDecoder();

async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: ITERATIONS, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function seal(key: CryptoKey, value: unknown): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv, data: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value))) };
}
async function unseal(key: CryptoKey, s: Sealed): Promise<unknown> {
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: s.iv as BufferSource }, key, s.data)));
}

export type LockState = { kind: 'unsupported' } | { kind: 'new' } | { kind: 'locked'; waitUntil: number };
export async function lockState(): Promise<LockState> {
  if (!globalThis.crypto?.subtle || !globalThis.indexedDB) return { kind: 'unsupported' };
  try {
    const meta = await db.meta.get('lock');
    if (!meta) return { kind: 'new' };
    return { kind: 'locked', waitUntil: meta.waitUntil };
  } catch { return { kind: 'unsupported' }; } // 사이트 데이터 저장이 막힌 경우
}

/** 모든 저장소와 확인값을 새 키로 한 번에 쓴다. 일부만 바뀐 채 끝나지 않는다(전부 바뀌거나 전부 그대로). */
async function writeAll(password: string, data: Data, keep: Pick<LockMeta, 'fails' | 'waitUntil'> = { fails: 0, waitUntil: 0 }): Promise<CryptoKey> {
  const salt = crypto.getRandomValues(new Uint8Array(16)), key = await deriveKey(password, salt);
  const boxes = await Promise.all(STORES.map(async name => ({ name, sealed: await seal(key, data[name]) })));
  const meta: LockMeta = { id: 'lock', salt, check: await seal(key, CHECK), ...keep };
  await db.transaction('rw', db.meta, db.boxes, db.device, async () => {
    await db.device.clear();
    await db.boxes.clear();
    await db.boxes.bulkPut(boxes);
    await db.meta.put(meta);
  });
  return key;
}

/** 처음 암호 정하기. 확인값 없이 자료만 있던 기기면 그 자료를 새 암호로 잠근다. */
export async function setup(password: string, data = emptyData()): Promise<{ key: CryptoKey; data: Data }> {
  if (password.length < MIN_LENGTH) throw new Error('short');
  // shortcut: 잠금 이전(평문) 자료는 이 DB에 없다 — v0.1은 다른 주소(미리보기)에서만 돌았다. 평문 자료를 옮길 일이 생기면 여기서 읽는다.
  return { key: await writeAll(password, data), data };
}

export class LockError extends Error { constructor(public reason: 'wrong' | 'wait' | 'corrupt', public waitUntil = 0) { super(reason); } }

/** 암호 확인. 틀리면 횟수를 올리고 5번이면 30초 대기. 틀린 횟수로 자료를 지우지 않는다. */
async function verify(password: string, now: number): Promise<{ key: CryptoKey; meta: LockMeta }> {
  const meta = await db.meta.get('lock');
  if (!meta) throw new LockError('corrupt');
  if (meta.waitUntil > now) throw new LockError('wait', meta.waitUntil);
  const key = await deriveKey(password, meta.salt);
  try {
    if (await unseal(key, meta.check) !== CHECK) throw new Error();
  } catch {
    const fails = meta.fails + 1, waitUntil = fails >= MAX_FAILS ? now + WAIT_MS : 0;
    await db.meta.update('lock', { fails: fails >= MAX_FAILS ? 0 : fails, waitUntil });
    throw new LockError(waitUntil ? 'wait' : 'wrong', waitUntil);
  }
  if (meta.fails) await db.meta.update('lock', { fails: 0 });
  return { key, meta };
}

export async function unlock(password: string, now = Date.now()): Promise<{ key: CryptoKey; data: Data }> {
  const { key } = await verify(password, now);
  return { key, data: await readData(key) };
}

async function readData(key: CryptoKey): Promise<Data> {
  const data = emptyData() as unknown as Record<string, unknown>;
  for (const box of await db.boxes.toArray()) data[box.name] = await unseal(key, box.sealed);
  return data as unknown as Data;
}

// 잠그기를 선택하기 전에는 브라우저에 내보낼 수 없는 기기 키를 보관한다.
export async function openDevice() {
  const fresh = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const state = await db.transaction('rw', db.meta, db.device, db.boxes, async () => {
    const protectedByPassword = !!await db.meta.get('lock');
    const stored = await db.device.get('open');
    if (stored) return { key: stored.key, protectedByPassword };
    if (protectedByPassword) return null;
    if (await db.boxes.count()) throw new LockError('corrupt');
    await db.device.put({ id: 'open', key: fresh });
    return { key: fresh, protectedByPassword };
  });
  return state && { ...state, data: await readData(state.key) };
}
export const rememberOpen = (key: CryptoKey) => db.device.put({ id: 'open', key });
export const forgetOpen = () => db.device.delete('open');

export async function saveStore(key: CryptoKey, name: StoreName, rows: unknown[]): Promise<void> {
  await db.boxes.put({ name, sealed: await seal(key, rows) });
}
export async function saveAll(key: CryptoKey, data: Data): Promise<void> {
  const boxes = await Promise.all(STORES.map(async name => ({ name, sealed: await seal(key, data[name]) })));
  await db.boxes.bulkPut(boxes); // bulkPut은 한 트랜잭션: 전부 쓰이거나 전부 그대로
}

export async function changePassword(oldPassword: string, newPassword: string, data: Data, now = Date.now()): Promise<CryptoKey> {
  await verify(oldPassword, now);
  if (newPassword.length < MIN_LENGTH) throw new Error('short');
  return writeAll(newPassword, data);
}
/** 기존 암호를 맞게 넣었는지만 본다(바꾸기 1단계). */
export const checkPassword = async (password: string, now = Date.now()) => { await verify(password, now); };

/** 암호를 잊었을 때: 잠긴 자료와 확인값을 모두 지운다. */
export async function wipe(): Promise<void> {
  await db.transaction('rw', db.meta, db.boxes, db.device, async () => { await db.device.clear(); await db.meta.clear(); await db.boxes.clear(); });
}
