/**
 * 모의고사 등급표 .xlsx(F11)를 이 기기 안에서 읽는다. U:NAVI(jinhak_gwe) `readSheetRows`와 같은 규칙:
 * 첫 시트만, 값만(수식이 있으면 막음), 큰 표는 막음. 결과는 탭으로 나뉜 글자라 붙여넣기와 같은 검토 표로 간다.
 */
export async function xlsxToText(buf: ArrayBuffer): Promise<string> {
  const { Workbook } = await import('exceljs');
  const wb = new Workbook();
  try { await wb.xlsx.load(buf); } catch { throw new Error('open'); }
  const sheet = wb.worksheets[0];
  if (!sheet || !sheet.rowCount) throw new Error('empty');
  if (sheet.rowCount > 1001 || sheet.columnCount > 100) throw new Error('size');
  const lines: string[] = [];
  sheet.eachRow(row => {
    const cells: string[] = [];
    for (let c = 1; c <= sheet.columnCount; c++) {
      const cell = row.getCell(c);
      if (cell.formula) throw new Error('formula');
      cells.push(cell.text.replace(/[\t\r\n]+/g, ' ').trim());
    }
    if (cells.some(Boolean)) lines.push(cells.join('\t'));
  });
  return lines.join('\n');
}

export const XLSX_ERRORS: Record<string, string> = {
  type: '.xlsx 파일만 읽을 수 있어요',
  open: '파일을 열지 못했어요\n엑셀에서 .xlsx로 다시 저장해 주세요',
  empty: '첫 시트에 표가 없어요',
  size: '표가 너무 커요\n첫 시트를 1,000줄 안으로 줄여 주세요',
  formula: '수식이 든 칸이 있어요\n값으로 붙여넣은 파일을 올려 주세요',
  big: '10MB 이하 파일만 올릴 수 있어요',
};
