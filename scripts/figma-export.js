// use_figma에 그대로 넘기는 고정 코드. 고치지 않는다 (docs/verification.md).
// 'S4-화면' 페이지의 최상위 프레임을 design/04-screen.json 형식(format 2)으로 뽑아 반환한다.
// 반환이 약 48KB를 넘지 않게 조각(part)으로 나눈다. 같은 코드를 parts번 다시 실행하면 다음 조각이 나온다.
// 반환값 전체를 수정 없이 저장한다: part 1 → design/04-screen.json, part k → design/04-screen-k.json.
// 조각을 다 뽑을 때까지 Figma를 고치지 않는다 (모든 조각의 exportId가 같아야 판정이 통과한다).
const LIMIT = 40000; // 바이트. use_figma 반환 한도(약 48KB)보다 여유를 둔다
const hex = c => '#' + [c.r, c.g, c.b].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
const solid = paints => (Array.isArray(paints) ? paints : [])
  .filter(p => p.type === 'SOLID' && p.visible !== false).map(p => hex(p.color));
const radiusOf = n => {
  if (!('cornerRadius' in n)) return null;
  if (typeof n.cornerRadius === 'number') return n.cornerRadius;
  return Math.max(n.topLeftRadius, n.topRightRadius, n.bottomLeftRadius, n.bottomRightRadius);
};
const num = x => (typeof x === 'number' ? x : null);
const nil = a => (a.length ? a : null);
const bytes = s => { let b = 0; for (const ch of s) b += ch.charCodeAt(0) < 128 ? 1 : 3; return b; };

const target = figma.root.children.find(p => p.name === 'S4-화면');
if (!target) return { error: "'S4-화면' 페이지 없음" };
await figma.setCurrentPageAsync(target);

// 스타일(종류·모서리·색·그림자·글꼴)은 표로 한 번만 적고 노드는 번호로 가리킨다.
// styles[i] = [type, radius, fills, strokes, effects, fontFamily, fontWeight, letterSpacing]
// nodes[i]  = [name, frame, height, style, text]   (text는 있을 때만)
const frames = [], styles = [], styleIdx = new Map(), nodes = [];
for (const f of target.children.filter(n => n.type === 'FRAME')) {
  const fi = frames.length;
  frames.push({ id: f.id, name: `${target.name}/${f.name}`, width: f.width, height: f.height });
  for (const n of [f, ...f.findAll(c => c.visible !== false)]) {
    const t = n.type === 'TEXT';
    const st = [n.type, radiusOf(n), nil(solid(n.fills)), nil(solid(n.strokes)),
      nil((Array.isArray(n.effects) ? n.effects : []).filter(e => e.visible !== false).map(e => e.type)),
      t ? (n.fontName === figma.mixed ? 'MIXED' : n.fontName.family) : null,
      t ? num(n.fontWeight) : null,
      t ? (n.letterSpacing === figma.mixed ? null : n.letterSpacing.value) : null];
    const key = JSON.stringify(st);
    if (!styleIdx.has(key)) { styleIdx.set(key, styles.length); styles.push(st); }
    // btn/ chip/ name/ 같은 앞머리 노드는 안쪽 글자를 모아 둔다 (판정 칩·이름 검사용)
    const text = t ? n.characters
      : (n.name.includes('/') && 'findAll' in n) ? n.findAll(c => c.type === 'TEXT').map(c => c.characters).join(' ') : null;
    const row = [n.name, fi, Math.round(n.height * 100) / 100, styleIdx.get(key)];
    if (text) row.push(text);
    nodes.push(row);
  }
}

// 조각 나누기: frames와 styles는 조각마다 다 넣고, nodes만 나눈다.
const head = bytes(JSON.stringify({ frames, styles })) + 200;
const chunks = [[]];
let used = head;
for (const row of nodes) {
  const b = bytes(JSON.stringify(row)) + 1;
  if (used + b > LIMIT && chunks[chunks.length - 1].length) { chunks.push([]); used = head; }
  chunks[chunks.length - 1].push(row); used += b;
}

// 몇 번째 조각을 낼지는 파일 안 기록(sharedPluginData)으로 이어 간다. 첫 조각에서 exportId를 새로 정한다.
const KEY = 'airo-export';
let st = null;
try { st = JSON.parse(figma.root.getSharedPluginData('airo', KEY) || 'null'); } catch (e) { st = null; }
if (!st || st.parts !== chunks.length || st.next > chunks.length) st = { id: new Date().toISOString(), next: 1, parts: chunks.length };
const part = st.next;
figma.root.setSharedPluginData('airo', KEY, part < chunks.length ? JSON.stringify({ ...st, next: part + 1 }) : '');
return { source: 'figma', format: 2, exportId: st.id, exportedAt: new Date().toISOString(),
  part, parts: chunks.length, frames, styles, nodes: chunks[part - 1] };
