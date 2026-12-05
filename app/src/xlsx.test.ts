import { describe, expect, it } from 'vitest';
import { Workbook } from 'exceljs';
import { parseTable } from './domain/importer';
import { xlsxToText } from './xlsx';

const book = async (rows: unknown[][], formula = false) => {
  const wb = new Workbook(), ws = wb.addWorksheet('등급');
  rows.forEach(r => ws.addRow(r));
  if (formula) ws.getCell('B3').value = { formula: 'B2+0', result: 3 } as never;
  return await wb.xlsx.writeBuffer() as ArrayBuffer;
};

describe('모의고사 엑셀 읽기', () => {
  it('첫 시트를 붙여넣기와 같은 표로 읽는다', async () => {
    const text = await xlsxToText(await book([['번호', '이름', '국어', '수학', '영어', '한국사', '탐구1', '탐구2'], ['3-1-1', '가가가', 3, 4, 2, 1, 3, 4], ['3-1-2', '나나나', 2, 2, 3, 2, 4, 3]]));
    const p = parseTable(text, 'mock');
    expect(p.ok && p.rows.length).toBe(2);
  });
  it('수식 칸이 있으면 막는다', async () => {
    await expect(xlsxToText(await book([['번호', '국어'], ['3-1-1', 3], ['3-1-2', 0]], true))).rejects.toThrow('formula');
  });
  it('엑셀이 아니면 열지 못한다', async () => {
    await expect(xlsxToText(new TextEncoder().encode('not xlsx').buffer as ArrayBuffer)).rejects.toThrow('open');
  });
});
