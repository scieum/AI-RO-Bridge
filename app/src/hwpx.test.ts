import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { cardHwpx, type CardDoc } from './hwpx';

const doc: CardDoc = {
  title: '상담 카드',
  rows: [['학생', ['정*우 3-1-5']], ['취약 단원', ['01 수열 35%', '02 함수의 극한 40%']], ['메모', ['<꺾쇠> & "따옴표"']], ['처방 단원', []]],
  foot: '교사 입력·미검수',
};

describe('상담카드 HWPX', () => {
  it('mimetype이 첫 엔트리, 압축 없음', async () => {
    const bytes = await cardHwpx(doc);
    // ZIP 첫 로컬 헤더: 압축 방식(8번째 바이트) 0 = STORE, 파일 이름 'mimetype'
    expect(bytes[8]).toBe(0);
    expect(new TextDecoder().decode(bytes.slice(30, 38))).toBe('mimetype');
  });
  it('표 행·열 수와 글자 이스케이프', async () => {
    const zip = await JSZip.loadAsync(await cardHwpx(doc));
    const sec = await zip.file('Contents/section0.xml')!.async('string');
    expect(sec).toContain('rowCnt="4" colCnt="2"');
    expect(sec).toContain('&lt;꺾쇠&gt; &amp; &quot;따옴표&quot;');
    expect((sec.match(/<hp:tc /g) ?? []).length).toBe(8);
    expect(await zip.file('Contents/header.xml')!.async('string')).not.toContain('함초롬바탕');
  });
});
