import type { PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { Box, TextPiece } from './domain/bank';

/** PDF를 이 기기 브라우저 안에서만 연다(PRD F18: 파일은 기기 밖으로 보내지 않는다). */
export async function openPdf(bytes: ArrayBuffer): Promise<PDFDocumentProxy> {
  const pdf = await import('pdfjs-dist');
  pdf.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdf.getDocument({ data: bytes }).promise;
}

/** 쪽 글자 조각을 쪽 비율 좌표(왼쪽 위 기준)로. */
export async function pageText(doc: PDFDocumentProxy, n: number): Promise<TextPiece[]> {
  const page = await doc.getPage(n), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent();
  return tc.items.flatMap(it => {
    if (!('str' in it) || !it.str.trim()) return [];
    const [x, yBase] = vp.convertToViewportPoint(it.transform[4], it.transform[5]);
    const h = Math.abs(it.height || it.transform[3]);
    return [{ str: it.str, x: x / vp.width, y: (yBase - h) / vp.height, w: it.width / vp.width, h: h / vp.height }];
  });
}

// 쪽 그림은 이번 세션에만 들고 있는다.
const pages = new Map<string, Promise<HTMLCanvasElement>>();
export function pageCanvas(doc: PDFDocumentProxy, key: string, n: number): Promise<HTMLCanvasElement> {
  const k = `${key}|${n}`;
  if (!pages.has(k) && pages.size >= 3) pages.delete(pages.keys().next().value!);
  if (!pages.has(k)) pages.set(k, (async () => {
    const page = await doc.getPage(n), vp = page.getViewport({ scale: 2 });
    const c = document.createElement('canvas');
    c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    await page.render({ canvas: c, canvasContext: c.getContext('2d')!, viewport: vp }).promise;
    return c;
  })());
  return pages.get(k)!;
}
export const forgetPages = (key: string) => { for (const k of pages.keys()) if (k.startsWith(key + '|')) pages.delete(k); };

/** 이미지형 2단 문제집의 단 왼쪽에 반복되는 짧은 색 번호 표식을 찾는다. */
export function colorIndexBoxes(canvas: HTMLCanvasElement): Box[] {
  const thumb = document.createElement('canvas');
  thumb.width = 720;
  thumb.height = Math.round(canvas.height * thumb.width / canvas.width);
  const ctx = thumb.getContext('2d')!;
  ctx.drawImage(canvas, 0, 0, thumb.width, thumb.height);
  const { data } = ctx.getImageData(0, 0, thumb.width, thumb.height);
  const h = thumb.height;
  const columns = [0, 360].map(start => {
    const marks: { x: number; y: number }[] = [];
    let top = 0, left = 720;
    for (let y = 1; y < h * 0.97; y++) {
      let min = 720, max = -1, count = 0;
      for (let x = start + 5; x < start + 105; x++) {
        const i = (y * 720 + x) * 4;
        if (data[i+1] - data[i] < 18 || data[i+2] - data[i] < 12) continue;
        min = Math.min(min, x); max = x; count++;
      }
      if (count >= 2 && max - min < 36) {
        if (!top) top = y;
        left = Math.min(left, min);
      } else if (top) {
        if (y - top >= 4 && y - top <= 18) marks.push({ x: left, y: top });
        top = 0; left = 720;
      }
    }
    return marks.filter(m => marks.some(other => Math.abs(other.x - m.x) <= 4 && Math.abs(other.y - m.y) > h * 0.06));
  });
  if (columns.some(col => col.length < 2)) return [];
  return columns.flatMap((marks, col) => marks.map((m, i): Box => {
    const x = Math.max(col * 0.5, m.x / 720 - 0.012), y = m.y / h - 0.004;
    const end = marks[i + 1] ? marks[i + 1].y / h - 0.005 : 0.99;
    return [x, y, (col + 1) * 0.5 - 0.006 - x, end - y];
  }));
}

/** 상자 영역을 잘라 JPEG 글자열로(문항 은행에 이미지로 담는다, 확인 필요 12 기본값). */
export function crop(c: HTMLCanvasElement, [x, y, w, h]: Box): string {
  const sx = x * c.width, sy = y * c.height, sw = Math.max(1, w * c.width), sh = Math.max(1, h * c.height);
  const scale = Math.min(1, 900 / sw);
  const out = document.createElement('canvas');
  out.width = Math.round(sw * scale); out.height = Math.round(sh * scale);
  const g = out.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height);
  g.drawImage(c, sx, sy, sw, sh, 0, 0, out.width, out.height);
  return out.toDataURL('image/jpeg', 0.85);
}
