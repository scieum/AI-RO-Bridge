import { emptyData, STORES, type Data } from './types';

/** 백업 파일 형식(PRD): 모든 저장소를 .json 하나에, 버전 번호로 이전 백업도 읽는다. 잠금 암호로 잠그지 않는다. */
export const BACKUP_FORMAT = 'airo-bridge-backup', BACKUP_VERSION = 1;

export const toBackup = (data: Data, now = new Date()) =>
  JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now.toISOString(), stores: data });

export const backupFileName = (now = new Date()) => `${BACKUP_FORMAT}-${now.toLocaleDateString('sv-SE')}.json`;

/** 백업한 지 이만큼 지나면 자료 관리에서 다시 내려받으라고 알린다. */
export const BACKUP_STALE_DAYS = 7;
/** 마지막 백업 날짜(YYYY-MM-DD, 이 기기 날짜)로 안내 문구와 경고 여부를 만든다. */
export function backupAge(last: string | null, now = new Date()): { text: string; stale: boolean } {
  if (!last) return { text: '아직 이 기기에서 백업을 내려받지 않았어요', stale: true };
  const days = Math.max(0, Math.round((Date.parse(now.toLocaleDateString('sv-SE')) - Date.parse(last)) / 86_400_000));
  return { text: `마지막 백업 ${last} · ${days ? `${days}일 전` : '오늘'}`, stale: days >= BACKUP_STALE_DAYS };
}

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
