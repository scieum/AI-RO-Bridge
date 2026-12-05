import type { BankItem } from './types';

/** 문항 파일 올리기(F18) 계산 — runs/2026-12-04-문항은행/plan/02-spec.md. 좌표는 모두 쪽 크기에 대한 0~1 비율, 왼쪽 위 기준. */
export type Box = [x: number, y: number, w: number, h: number];
export interface TextPiece { str: string; x: number; y: number; w: number; h: number }

const PAD = 0.008;
const MARK = /^(\d{1,2})\s*[.)]/;
const INDEX = /^(\d{3})(?=\s|$)/;
const clamp = ([x, y, w, h]: Box): Box => {
  const x0 = Math.max(0, x), y0 = Math.max(0, y);
  return [x0, y0, Math.min(1, x + w) - x0, Math.min(1, y + h) - y0];
};

/**
 * 쪽 글자에서 문항 경계를 찾는다. 단(段) 왼쪽 끝에서 '1.'·'2)'처럼 시작하는 글자를 문항 머리로 보고,
 * 다음 머리(또는 단의 끝 글자)까지를 한 문항으로 자른다. 2단 편집은 머리가 양쪽 반에 다 있으면 2단으로 본다.
 * shortcut: 글자 위치만 쓰는 규칙이라 공통 지문·그림만 있는 문항은 교사가 고친다(모든 문항이 '검토 필요'로 시작하는 이유).
 */
export function findBoxes(pieces: TextPiece[]): { no: number; box: Box }[] {
  // 숫자만 있는 조각('2', '- 2 -')은 쪽 번호로 보고 경계 계산에서 뺀다(가운데 아래 쪽 번호가 왼단 상자를 세로줄까지 늘렸다).
  const indices = pieces.filter(p => INDEX.test(p.str.trim()) && p.y < 0.95 && (p.x < 0.15 || (p.x >= 0.5 && p.x < 0.65)));
  const indexed = indices.length >= 2 && new Set(indices.map(p => INDEX.exec(p.str.trim())![1])).size === indices.length;
  const mark = indexed ? INDEX : MARK;
  const text = pieces.filter(p => p.str.trim() && (!/^[-–\s\d]+$/.test(p.str.trim()) || (indexed && indices.includes(p))));
  const heads = indexed ? indices : text.filter(p => MARK.test(p.str.trim()));
  const two = heads.some(p => p.x >= 0.5) && heads.some(p => p.x < 0.5);
  const cols: [number, number][] = two ? [[0, 0.5], [0.5, 1]] : [[0, 1]];
  const out: { no: number; box: Box }[] = [];
  let last = 0;
  for (const [a, b] of cols) {
    const inCol = text.filter(p => p.x >= a && p.x < b);
    if (!inCol.length) continue;
    const left = Math.min(...inCol.map(p => p.x)), bottom = Math.max(...inCol.map(p => p.y + p.h));
    // 번호가 앞 문항보다 크지 않으면 선지·각주의 '1)'로 보고 머리에서 뺀다(그 줄은 앞 문항 안에 남는다).
    const hs = heads.filter(p => inCol.includes(p) && p.x - left < 0.06).sort((p, q) => p.y - q.y)
      .map(p => ({ p, no: Number(mark.exec(p.str.trim())![1]) }))
      .filter(h => (h.no > last ? (last = h.no, true) : false));
    if (!hs.length) continue;
    // 오른쪽 끝은 첫 문항 아래 글자로만 잰다(위쪽 머리글은 빼고), 상자는 단 경계(가운데 세로줄)를 넘지 않는다.
    const ends = inCol.filter(p => p.y >= hs[0].p.y - PAD).map(p => p.x + p.w).filter(r => r <= b);
    const edge = Math.min(b - (two ? PAD / 2 : 0), (ends.length ? Math.max(...ends) : b) + PAD);
    hs.forEach(({ p, no }, i) => {
      const top = p.y - PAD, end = i + 1 < hs.length ? hs[i + 1].p.y - PAD : bottom + PAD;
      out.push({ no, box: clamp([left - PAD, top, edge - (left - PAD), end - top]) });
    });
  }
  return out;
}

/** 상자 안 높이 y(쪽 비율)에서 위아래 둘로 나눈다. y가 상자 밖이면 null. */
export function splitBox([x, y, w, h]: Box, at: number): [Box, Box] | null {
  if (at <= y + 0.01 || at >= y + h - 0.01) return null;
  return [[x, y, w, at - y], [x, at, w, y + h - at]];
}

/** 두 상자를 감싸는 상자 하나. */
export function mergeBoxes(a: Box, b: Box): Box {
  const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]);
  return [x, y, Math.max(a[0] + a[2], b[0] + b[2]) - x, Math.max(a[1] + a[3], b[1] + b[3]) - y];
}

/** 손잡이 끌기: 고칠 변(l·t·r·b 조합)을 (dx, dy)만큼 옮긴다. 너무 작아지지 않게 막는다. */
export function dragBox([x, y, w, h]: Box, edges: string, dx: number, dy: number): Box {
  let l = x, t = y, r = x + w, b = y + h;
  if (edges.includes('l')) l = Math.min(l + dx, r - 0.02);
  if (edges.includes('r')) r = Math.max(r + dx, l + 0.02);
  if (edges.includes('t')) t = Math.min(t + dy, b - 0.02);
  if (edges.includes('b')) b = Math.max(b + dy, t + 0.02);
  return clamp([l, t, r - l, b - t]);
}

/** 출처 시험 이름 기본값: 파일 이름에서 확장자를 떼고 밑줄을 띄어쓰기로(확인 필요 6 기본값). */
export const sourceFromFile = (name: string) => name.replace(/\.pdf$/i, '').replace(/_/g, ' ').trim();

/**
 * 단원 제안(확인 필요 2, 사용자 결정 2026-12-05): 같은 파일에서 바로 앞 문항(쪽·번호 순)에 붙은 단원.
 * 문항 파일은 보통 단원 순서로 묶여 있어서 맞을 때가 많고, 스캔본에도 쓸 수 있다. 앞 문항이 없으면 null.
 */
export function suggestUnit(bank: BankItem[], b: BankItem): string | null {
  const key = (x: BankItem) => (x.page ?? 0) * 1000 + x.no;
  const before = bank.filter(x => x.file === b.file && x.id !== b.id && x.unit && key(x) <= key(b)).sort((p, q) => key(p) - key(q));
  return before.at(-1)?.unit ?? null;
}

/** 검토 끝남으로 표시하려면 출처와 단원이 있어야 한다(결정: 출처·단원 필수). */
export const canFinish = (b: BankItem) => !!b.source.trim() && !!b.unit.trim();
