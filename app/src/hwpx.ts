import mimetype from './hwpx/mimetype?raw';
import version from './hwpx/version.xml?raw';
import settings from './hwpx/settings.xml?raw';
import container from './hwpx/META-INF/container.xml?raw';
import containerRdf from './hwpx/META-INF/container.rdf?raw';
import manifest from './hwpx/META-INF/manifest.xml?raw';
import contentHpf from './hwpx/Contents/content.hpf?raw';
import header from './hwpx/Contents/header.xml?raw';
import prvText from './hwpx/Preview/PrvText.txt?raw';

/**
 * 상담카드 HWPX 내보내기(F12). 학교 양식 파일이 없어 앱이 만든 서식표를 쓴다(사용자 결정 2026-12-05).
 * 패키지 파일은 hwpx 스킬 base 템플릿, header.xml은 report 템플릿에서 글꼴을 모두 함초롬돋움으로 바꾼 것.
 * 긴 칸은 자간을 줄이지 않고(condense 0) 칸 안에서 다음 줄로 흘린다(PRD F12).
 */
export interface CardDoc { title: string; rows: [label: string, lines: string[]][]; foot: string }

// report 템플릿 header.xml의 스타일 번호
const CH = { body: 0, title: 7, label: 9, small: 11 }, PA = { center: 20, cellCenter: 21, cell: 22 }, BF = { line: 3, shade: 4 };
const BODY_W = 42520, LABEL_W = 8504, ROW_H = 2400; // A4 본문폭(좌우 여백 30mm), 항목 칸 1/5

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function cardSection(doc: CardDoc): string {
  let id = 1000000001;
  const p = (text: string, para: number, char: number) =>
    `<hp:p id="${id++}" paraPrIDRef="${para}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${char}">${text ? `<hp:t>${esc(text)}</hp:t>` : '<hp:t/>'}</hp:run></hp:p>`;
  const cell = (col: number, row: number, w: number, bf: number, paras: string) =>
    `<hp:tc name="" header="0" hasMargin="1" protect="0" editable="0" dirty="1" borderFillIDRef="${bf}">`
    + `<hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${paras}</hp:subList>`
    + `<hp:cellAddr colAddr="${col}" rowAddr="${row}"/><hp:cellSpan colSpan="1" rowSpan="1"/><hp:cellSz width="${w}" height="${ROW_H}"/>`
    + '<hp:cellMargin left="510" right="510" top="283" bottom="283"/></hp:tc>';
  const trs = doc.rows.map(([label, lines], r) => `<hp:tr>${cell(0, r, LABEL_W, BF.shade, p(label, PA.cellCenter, CH.label))}`
    + `${cell(1, r, BODY_W - LABEL_W, BF.line, (lines.length ? lines : ['']).map(l => p(l, PA.cell, CH.body)).join(''))}</hp:tr>`).join('');
  const table = `<hp:p id="${id++}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${CH.body}">`
    + `<hp:tbl id="${id++}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="${doc.rows.length}" colCnt="2" cellSpacing="0" borderFillIDRef="${BF.line}" noAdjust="0">`
    + `<hp:sz width="${BODY_W}" widthRelTo="ABSOLUTE" height="${ROW_H * doc.rows.length}" heightRelTo="ABSOLUTE" protect="0"/>`
    + '<hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>'
    + '<hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:inMargin left="510" right="510" top="141" bottom="141"/>'
    + `${trs}</hp:tbl></hp:run></hp:p>`;
  return SECTION_HEAD + p(doc.title, PA.center, CH.title) + p('', 0, CH.body) + table + p('', 0, CH.body) + p(doc.foot, 0, CH.small) + '</hs:sec>';
}

export async function cardHwpx(doc: CardDoc): Promise<Uint8Array> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file('mimetype', mimetype.trim(), { compression: 'STORE' }); // 첫 엔트리, 압축 없이(HWPX 규칙)
  zip.file('version.xml', version);
  zip.file('Contents/header.xml', header);
  zip.file('Contents/section0.xml', cardSection(doc));
  zip.file('Contents/content.hpf', contentHpf);
  zip.file('settings.xml', settings);
  zip.file('Preview/PrvText.txt', prvText);
  zip.file('META-INF/container.xml', container);
  zip.file('META-INF/container.rdf', containerRdf);
  zip.file('META-INF/manifest.xml', manifest);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

// base 템플릿 section0.xml의 첫 문단(쪽 설정 secPr). 줄 배치 캐시(linesegarray)는 뺐다.
const SECTION_HEAD = `<?xml version='1.0' encoding='UTF-8'?>
<hs:sec xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf/" xmlns:ooxmlchart="http://www.hancom.co.kr/hwpml/2016/ooxmlchart" xmlns:hwpunitchar="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar" xmlns:epub="http://www.idpf.org/2007/ops" xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0">`
+ '<hp:p id="3121190098" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="0">'
+ '<hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" tabStopVal="4000" tabStopUnit="HWPUNIT" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0">'
+ '<hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/><hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/>'
+ '<hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/>'
+ '<hp:lineNumberShape restartType="0" countBy="0" distance="0" startNumber="0"/>'
+ '<hp:pagePr landscape="WIDELY" width="59528" height="84186" gutterType="LEFT_ONLY"><hp:margin header="4252" footer="4252" gutter="0" left="8504" right="8504" top="5668" bottom="4252"/></hp:pagePr>'
+ '<hp:footNotePr><hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/><hp:noteLine length="-1" type="SOLID" width="0.12 mm" color="#000000"/><hp:noteSpacing betweenNotes="283" belowLine="567" aboveLine="850"/><hp:numbering type="CONTINUOUS" newNum="1"/><hp:placement place="EACH_COLUMN" beneathText="0"/></hp:footNotePr>'
+ '<hp:endNotePr><hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/><hp:noteLine length="14692344" type="SOLID" width="0.12 mm" color="#000000"/><hp:noteSpacing betweenNotes="0" belowLine="567" aboveLine="850"/><hp:numbering type="CONTINUOUS" newNum="1"/><hp:placement place="END_OF_DOCUMENT" beneathText="0"/></hp:endNotePr>'
+ ['BOTH', 'EVEN', 'ODD'].map(t => `<hp:pageBorderFill type="${t}" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER"><hp:offset left="1417" right="1417" top="1417" bottom="1417"/></hp:pageBorderFill>`).join('')
+ '</hp:secPr><hp:ctrl><hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="1" sameSz="1" sameGap="0"/></hp:ctrl></hp:run><hp:run charPrIDRef="0"><hp:t/></hp:run></hp:p>';
