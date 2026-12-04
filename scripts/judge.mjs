#!/usr/bin/env node
// AI-RO 브릿지 디자인 하네스 판정 스크립트 (읽기전용 판정자, LLM 아님).
// 기준값은 rules/design-rules.json에서만 읽는다. 결과는 runs/<id>/review/05-review.json에만 쓴다.
// 사용: node scripts/judge.mjs runs/<id> [--gate G1|G2|G3|G4|G5|all]
//       node scripts/judge.mjs --self-test
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(SELF), '..');
const BASE_RULES = JSON.parse(fs.readFileSync(path.join(ROOT, 'rules/design-rules.json'), 'utf8'));
let R = BASE_RULES;

// docs/artifacts.md 의 파일 목록. 이 밖의 파일은 편집 폴더 위반.
const LAYOUT = ['state.json', '03-approval.md', 'plan/01-references.md', 'plan/01-analysis.md', 'plan/02-spec.md',
  'design/03-concepts.md', 'design/04-screen.json', 'review/05-review.json'];
const SPEC_HEADS = ['영역', '데이터 출처', '빈 상태', '오류 상태'];
const UIBOWL = /https?:\/\/(?:www\.)?uibowl\.io\/[^\s)>\]]+/g;
const FIGMA = /https?:\/\/(?:www\.)?figma\.com\/[^\s)>\]]+/g;

const read = (dir, f) => { const p = path.join(dir, f); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
const inRange = (n, [lo, hi]) => n >= lo && n <= hi;
const uniq = a => [...new Set(a)];
const v = (check, node, value, allowed) => ({ check, node: String(node), value: String(value), allowed: String(allowed) });
const result = (violations, hold = []) => ({ status: violations.length ? 'fail' : hold.length ? 'hold' : 'pass', violations, hold });

function walk(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join('/')];
  });
}
const PART_FILE = /^design\/04-screen-(\d+)\.json$/; // format 2 조각 (figma-export.js)
const checkLayout = dir => walk(dir).filter(f => !LAYOUT.includes(f) && !PART_FILE.test(f))
  .map(f => v('편집 폴더', f, '정해지지 않은 파일', 'docs/artifacts.md 목록'));

function validId(tok) {
  const m = /^([FU])(\d+)$/.exec(tok);
  return !!m && inRange(Number(m[2]), R.validIds[m[1]]);
}

function section(md, title) {
  const lines = md.split(/\r?\n/);
  const i = lines.findIndex(l => l.trim() === `## ${title}`);
  if (i < 0) return null;
  const rest = lines.slice(i + 1);
  const j = rest.findIndex(l => /^##\s/.test(l));
  return (j < 0 ? rest : rest.slice(0, j)).join('\n');
}

function g1(dir) {
  const out = [];
  const refs = read(dir, 'plan/01-references.md');
  const ana = read(dir, 'plan/01-analysis.md');
  if (refs == null) out.push(v('G1 레퍼런스', 'plan/01-references.md', '없음', '파일 필요'));
  else {
    const n = uniq(refs.match(UIBOWL) || []).length;
    if (!inRange(n, R.refCount)) out.push(v('G1 레퍼런스 수', 'plan/01-references.md', n, R.refCount.join('~')));
  }
  if (ana == null) out.push(v('G1 분석', 'plan/01-analysis.md', '없음', '파일 필요'));
  else {
    const items = ana.split(/\r?\n/).filter(l => /^\s*[-*]\s+/.test(l));
    if (!inRange(items.length, R.analysisItems)) out.push(v('G1 반영 항목 수', 'plan/01-analysis.md', items.length, R.analysisItems.join('~')));
    items.forEach((l, i) => {
      if (!(l.match(UIBOWL) || []).length) out.push(v('G1 항목 레퍼런스', `항목 ${i + 1}`, 'uibowl 링크 없음', '1개 이상'));
      if (!(l.match(/\b[FU]\d+\b/g) || []).some(validId))
        out.push(v('G1 항목 ID', `항목 ${i + 1}`, '유효 ID 없음', `F${R.validIds.F.join('~F')}, U${R.validIds.U.join('~U')}`));
    });
  }
  return result(out);
}

function g2(dir) {
  const spec = read(dir, 'plan/02-spec.md');
  if (spec == null) return result([v('G2 설계서', 'plan/02-spec.md', '없음', '파일 필요')]);
  const out = SPEC_HEADS.filter(h => section(spec, h) == null).map(h => v('G2 제목', 'plan/02-spec.md', `## ${h} 없음`, SPEC_HEADS.join(', ')));
  const src = section(spec, '데이터 출처');
  if (src != null) {
    const toks = [...src.matchAll(/`([^`]+)`/g)].map(m => m[1]);
    if (!toks.length) out.push(v('G2 데이터 출처', 'plan/02-spec.md', '저장소 이름 없음', R.stores.join(', ')));
    toks.filter(t => !R.stores.includes(t)).forEach(t => out.push(v('G2 데이터 출처', 'plan/02-spec.md', t, R.stores.join(', '))));
  }
  return result(out);
}

function g3(dir) {
  const out = [], hold = [];
  const concepts = read(dir, 'design/03-concepts.md');
  // 안 하나 = '- 안N:' 줄 하나 (모바일·PC 링크 2개가 한 줄에 있음). 링크가 없는 줄은 세지 않는다.
  const n = concepts == null ? 0 : uniq(concepts.split(/\r?\n/).filter(l => /^- 안\d+:/.test(l) && l.match(FIGMA)).map(l => /^- 안(\d+)/.exec(l)[1])).length;
  if (!inRange(n, R.conceptCount)) out.push(v('G3 안 수', 'design/03-concepts.md', n, R.conceptCount.join('~')));
  const appr = read(dir, '03-approval.md');
  if (appr == null) hold.push(v('G3 승인 대기', '03-approval.md', '없음', '"안N로 승인" 또는 "거절: 사유"'));
  else {
    const rej = /^거절:\s*(\S.*)$/m.exec(appr);
    const sel = /^선택:\s*안(\d+)\s*$/m.exec(appr);
    const date = /^날짜:\s*\d{4}-\d{2}-\d{2}\s*$/m.test(appr);
    if (rej) out.push(v('G3 거절', '03-approval.md', rej[1], '선택: 안N'));
    else if (!sel || !date) out.push(v('G3 승인 형식', '03-approval.md', '선택/날짜 줄 없음', '선택: 안N + 날짜: YYYY-MM-DD'));
    else if (!inRange(Number(sel[1]), [1, n])) out.push(v('G3 승인 안 번호', '03-approval.md', sel[1], `1~${n}`));
  }
  return result(out, hold);
}

// format 2(figma-export.js): 스타일 표 + 노드 배열, 조각 여러 개. 합쳐서 예전 노드 객체 모양으로 편다.
const STYLE_KEYS = ['type', 'radius', 'fills', 'strokes', 'effects', 'fontFamily', 'fontWeight', 'letterSpacing'];
function expand(p) {
  return p.nodes.map(([name, frame, height, si, text]) => {
    const o = { name, frame, height };
    STYLE_KEYS.forEach((k, i) => { const x = (p.styles[si] || [])[i]; if (x != null) o[k] = x; });
    if (text != null) o.text = text;
    return o;
  });
}
function loadScreen(dir) {
  const t = read(dir, 'design/04-screen.json');
  if (t == null) return { err: '없음' };
  let s;
  try { s = JSON.parse(t); } catch { return { err: 'JSON 파싱 실패' }; }
  if (s.format !== 2) return { s };
  const parts = [s];
  for (let k = 2; k <= s.parts; k++) {
    const f = `design/04-screen-${k}.json`, x = read(dir, f);
    if (x == null) return { err: `조각 ${k}/${s.parts} 없음 (${f})` };
    try { parts.push(JSON.parse(x)); } catch { return { err: `${f} JSON 파싱 실패` }; }
  }
  const bad = parts.findIndex((p, i) => p.part !== i + 1 || p.parts !== s.parts || p.exportId !== s.exportId);
  if (bad >= 0) return { err: `조각 ${bad + 1}의 part/parts/exportId가 맞지 않음` };
  const extra = walk(dir).map(f => PART_FILE.exec(f)).filter(m => m && Number(m[1]) > s.parts);
  if (extra.length) return { err: `남는 조각 ${extra.map(m => m[0]).join(', ')}` };
  return { s: { ...s, nodes: parts.flatMap(expand) } };
}
const size = f => `${Math.round(f.width)}x${Math.round(f.height)}`;

function g4(dir) {
  const { s, err } = loadScreen(dir);
  if (err) return result([v('G4 화면 파일', 'design/04-screen.json', err, 'figma-export.js 결과')]);
  const have = (s.frames || []).map(size);
  return result(R.requiredFrames.filter(r => !have.includes(r))
    .map(r => v('G4 필수 프레임', 'design/04-screen.json', have.join(', ') || '없음', r)));
}

function g5(dir) {
  const { s, err } = loadScreen(dir);
  if (err) return result([v('G5 화면 파일', 'design/04-screen.json', err, 'figma-export.js 결과')]);
  const out = [], hold = [];
  const P = R.layerPrefixes;
  const has = (n, list) => list.some(p => (n.name || '').startsWith(p));
  const colors = R.colors.map(c => c.toLowerCase());
  const accent = R.accent.toLowerCase();
  const accentCount = {};
  if (!colors.length) hold.push(v('색', '-', 'colors 비어 있음', '디자인 토큰 값 필요'));

  for (const f of s.frames || [])
    if (!R.frames.includes(size(f))) out.push(v('프레임', f.name, size(f), R.frames.join(', ')));

  for (const n of s.nodes || []) {
    const id = n.name || n.id;
    const text = n.text || '';
    if (n.type === 'TEXT') {
      if (!R.fonts.includes(n.fontFamily)) out.push(v('글꼴', id, n.fontFamily, R.fonts.join(', ')));
      if (!R.fontWeights.includes(n.fontWeight)) out.push(v('글꼴 굵기', id, n.fontWeight, R.fontWeights.join(', ')));
      const ls = [].concat(R.letterSpacing);
      if (!ls.includes(n.letterSpacing ?? ls[0])) out.push(v('자간', id, n.letterSpacing, ls.join(', ')));
      R.bannedText.filter(b => text.includes(b)).forEach(b => out.push(v('N1 합격 표현', id, b, '0건')));
      R.bannedServerText.filter(b => text.includes(b)).forEach(b => out.push(v('N2-b 서버 문구', id, b, '0건')));
    }
    const r = n.radius;
    // 알약(높이 절반 모서리)도 허용 목록에 없으면 실패 — 2026-12-04 '둥근 것 줄이기' 결정
    if (typeof r === 'number' && !R.radius.includes(r)) out.push(v('모서리', id, r, R.radius.join(', ')));
    if (has(n, P.touch) && n.height < R.minTouchHeight) out.push(v('터치 높이', id, n.height, `≥ ${R.minTouchHeight}`));
    if (has(n, P.chip)) {
      const syms = R.chipSymbols.filter(c => text.includes(c));
      const label = R.chipSymbols.reduce((a, c) => a.split(c).join(''), text).trim();
      if (syms.length !== 1 || !R.chipLabels.includes(label))
        out.push(v('판정 칩', id, text, `기호 1개(${R.chipSymbols.join('')}) + ${R.chipLabels.join('/')}`));
    }
    if (has(n, P.name) && !new RegExp(R.nameMask).test(text.trim())) out.push(v('N2-a 이름', id, text, '김*찬 형식'));
    const paints = [...(n.fills || []), ...(n.strokes || [])].map(c => c.toLowerCase());
    if (colors.length) paints.filter(c => !colors.includes(c)).forEach(c => out.push(v('색', id, c, 'design-rules colors')));
    if ((n.fills || []).some(c => c.toLowerCase() === accent)) accentCount[n.frame] = (accentCount[n.frame] || 0) + 1;
    if ((n.effects || []).includes('DROP_SHADOW') && !has(n, R.shadowAllowedPrefixes)) out.push(v('그림자', id, 'DROP_SHADOW', '없음'));
  }
  for (const [f, c] of Object.entries(accentCount))
    if (c > R.accentMaxPerFrame) out.push(v('강조색 수', f, c, `≤ ${R.accentMaxPerFrame}`));
  return result(out, hold);
}

const GATES = { G1: g1, G2: g2, G3: g3, G4: g4, G5: g5 };

function runGate(dir, g) {
  const r = GATES[g](dir);
  return result([...r.violations, ...checkLayout(dir)], r.hold);
}

function report(g, r) {
  console.log(`${g}: ${r.status}`);
  const rows = [...r.violations, ...r.hold];
  if (rows.length) console.log('  검사 | 노드 | 값 | 허용값');
  rows.slice(0, 5).forEach(x => console.log(`  ${x.check} | ${x.node} | ${x.value} | ${x.allowed}`));
  if (rows.length > 5) console.log(`  … 외 ${rows.length - 5}건`);
}

function main(dir, gateArg) {
  if (!fs.existsSync(dir)) { console.error(`run 폴더 없음: ${dir}`); process.exit(1); }
  const gates = gateArg === 'all' ? Object.keys(GATES) : gateArg.split(',');
  const bad = gates.filter(g => !GATES[g]);
  if (bad.length) { console.error(`알 수 없는 게이트: ${bad.join(', ')}`); process.exit(1); }
  const res = {};
  for (const g of gates) res[g] = { ...runGate(dir, g), at: new Date().toISOString() };
  const outFile = path.join(dir, 'review/05-review.json');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const prev = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};
  fs.writeFileSync(outFile, JSON.stringify({ ...prev, ...res }, null, 2));
  Object.entries(res).forEach(([g, r]) => report(g, r));
  console.log(`결과: ${path.relative(ROOT, outFile)}`);
  const st = Object.values(res).map(r => r.status);
  process.exit(st.includes('fail') ? 1 : st.includes('hold') ? 2 : 0);
}

function applyPatch(dir, p) {
  const f = path.join(dir, p.file);
  if (p.delete) return fs.rmSync(f, { force: true });
  if (p.write != null) { fs.mkdirSync(path.dirname(f), { recursive: true }); return fs.writeFileSync(f, p.write); }
  const t = fs.readFileSync(f, 'utf8');
  if (!t.includes(p.find)) throw new Error(`패치 대상 없음: ${p.file} :: ${p.find}`);
  fs.writeFileSync(f, t.replace(p.find, p.replace));
}

function selfTest() {
  const fx = path.join(ROOT, 'scripts/fixtures');
  const spec = JSON.parse(read(fx, 'cases.json'));
  let bad = 0;
  const src = fs.readFileSync(SELF, 'utf8');
  const lits = spec.forbiddenLiterals.filter(n => new RegExp(`\\b${n}\\b`).test(src));
  console.log(`${lits.length ? 'FAIL' : 'ok  '} 숫자 리터럴 0건 ${lits.length ? lits.join(', ') : ''}`);
  if (lits.length) bad++;
  const fails = spec.cases.filter(c => c.expect === 'fail').length;
  console.log(`${fails >= spec.minFailCases ? 'ok  ' : 'FAIL'} 실패 샘플 ${fails}개 (최소 ${spec.minFailCases})`);
  if (fails < spec.minFailCases) bad++;
  for (const c of spec.cases) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'judge-'));
    try {
      // fs.cpSync는 이 PC(한글 OneDrive 경로)에서 메시지 없이 프로세스를 끝낸다. 파일 단위로 복사한다.
      for (const f of walk(path.join(fx, 'pass'))) {
        fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true });
        fs.copyFileSync(path.join(fx, 'pass', f), path.join(tmp, f));
      }
      (c.patch || []).forEach(p => applyPatch(tmp, p));
      R = { ...BASE_RULES, ...(c.rules || {}) };
      const r = runGate(tmp, c.gate);
      const hit = !c.check || [...r.violations, ...r.hold].some(x => x.check.startsWith(c.check));
      const ok = r.status === c.expect && hit;
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${c.name} → ${r.status}${ok ? '' : ` (기대 ${c.expect}${c.check ? ' / ' + c.check : ''}) ${JSON.stringify(r.violations.slice(0, 2))}`}`);
      if (!ok) bad++;
    } catch (e) {
      console.log(`FAIL ${c.name} → ${e.message}`); bad++;
    } finally {
      R = BASE_RULES;
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
  console.log(bad ? `self-test 실패 ${bad}건` : 'self-test 통과');
  process.exit(bad ? 1 : 0);
}

const args = process.argv.slice(2);
if (args.includes('--self-test')) selfTest();
else if (!args[0]) { console.error('사용: node scripts/judge.mjs runs/<id> [--gate G1..G5|all] | --self-test'); process.exit(1); }
else {
  const gi = args.indexOf('--gate');
  main(path.resolve(args[0]), gi >= 0 ? args[gi + 1] : 'all');
}
