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
