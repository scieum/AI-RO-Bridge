import { emptyData, STORES, type Data } from './types';

/** 백업 파일 형식(PRD): 모든 저장소를 .json 하나에, 버전 번호로 이전 백업도 읽는다. 잠금 암호로 잠그지 않는다. */
export const BACKUP_FORMAT = 'airo-bridge-backup', BACKUP_VERSION = 1;

export const toBackup = (data: Data, now = new Date()) =>
  JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now.toISOString(), stores: data });

export const backupFileName = (now = new Date()) => `${BACKUP_FORMAT}-${now.toLocaleDateString('sv-SE')}.json`;

export type Parsed = { ok: true; data: Data } | { ok: false; error: 'format' | 'version' };
export function parseBackup(text: string): Parsed {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false, error: 'format' }; }
  const f = raw as { format?: unknown; version?: unknown; stores?: Record<string, unknown> };
  if (!f || f.format !== BACKUP_FORMAT || typeof f.stores !== 'object' || f.stores === null) return { ok: false, error: 'format' };
  if (typeof f.version !== 'number' || f.version > BACKUP_VERSION) return { ok: false, error: 'version' };
  const data = emptyData() as unknown as Record<string, unknown[]>;
  for (const s of STORES) {
    const rows = f.stores[s];
    if (rows === undefined) continue; // 이전 버전에 없던 저장소는 빈 채로
    if (!Array.isArray(rows)) return { ok: false, error: 'format' };
    data[s] = rows;
  }
  return { ok: true, data: data as unknown as Data };
}

/** 이름 가리기(F7): 김*찬 형식. 저장된 이름은 그대로 두고 화면에서만 바꾼다. */
export function maskName(name: string): string {
  const c = [...name.trim()];
  if (c.length <= 1) return c.join('');
  if (c.length === 2) return c[0] + '*';
  return c[0] + '*'.repeat(c.length - 2) + c[c.length - 1];
}
