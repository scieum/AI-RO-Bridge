import { renderToString } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { sampleData } from './domain/sample';
import { emptyData, type Data } from './domain/types';
import { Ctx } from './store/session';
import { Bank } from './screens/Bank';
import { Counsel } from './screens/Counsel';
import { Criteria } from './screens/Criteria';
import { Diagnosis } from './screens/Diagnosis';
import { Home } from './screens/Home';
import { Input } from './screens/Input';
import { Minimum } from './screens/Minimum';
import { Student } from './screens/Student';
import { Students } from './screens/Students';
import { UnitDiagnosis } from './screens/UnitDiagnosis';

/**
 * PRD 비기능 '성능': 학생 300명·평가 50개에서 각 화면이 1초 안에 그려진다.
 * 샘플 학급(12명)을 25개 반에 복제하고 반마다 평가 2개만 남긴다(300명·50개).
 * 서버 렌더로 화면 계산과 React 그리기 시간을 잰다(브라우저 그리기·레이아웃은 빠짐).
 */
function bigData(): Data {
  const d = emptyData(), now = new Date(2026, 11, 6);
  for (let c = 1; c <= 25; c++) {
    const s = sampleData(now, `3-${c}`);
    d.students.push(...s.students); d.mocks.push(...s.mocks); d.targets.push(...s.targets);
    d.prescriptions.push(...s.prescriptions); d.bank.push(...s.bank); d.criteria.push(...s.criteria);
    d.assessments.push(...s.assessments.slice(0, 2));
  }
  return d;
}

// 문항 은행·기준 라이브러리가 화면 폭을 window.matchMedia로 본다. node에는 없어서 PC 폭으로 답한다.
(globalThis as { window?: unknown }).window ??= { matchMedia: () => ({ matches: false }) };

const data = bigData(), noop = async () => {};
const session = {
  phase: { kind: 'open' }, data, preview: false, hasPassword: false,
  startPreview: () => data, endPreview() {}, retry() {}, setup: noop, lockNow: noop, cancelSetup() {},
  unlock: noop, wipe: noop, save: noop, replaceAll: noop, checkPassword: noop, changePassword: noop,
} as never;

const sid = '3-13-2';
const screens: [string, string, string, React.ReactNode][] = [
  ['처음 화면', '/home', '/home', <Home onData={() => {}} />],
  ['진단', '/diagnosis', '/diagnosis', <Diagnosis />],
  ['단원·난이도 진단', '/standards', '/standards', <UnitDiagnosis />],
  ['수능최저 차이', '/minimum', `/minimum?s=${sid}`, <Minimum />],
  ['학생 목록', '/students', '/students', <Students />],
  ['학생 화면', '/student/:sid?', `/student/${sid}`, <Student />],
  ['상담카드', '/counsel/:sid?', `/counsel/${sid}`, <Counsel />],
  ['기준 라이브러리', '/criteria', '/criteria', <Criteria />],
  ['문항 은행', '/bank', '/bank', <Bank />],
  ['자료 넣기', '/input', '/input', <Input onData={() => {}} />],
];

describe('성능: 학생 300명·평가 50개', () => {
  it('자료 크기', () => {
    expect(data.students).toHaveLength(300);
    expect(data.assessments).toHaveLength(50);
  });
  for (const [name, path, url, el] of screens) it(`${name} 1초 안`, () => {
    const render = () => renderToString(
      <Ctx.Provider value={session}><MemoryRouter initialEntries={[url]}><Routes><Route path={path} element={el} /></Routes></MemoryRouter></Ctx.Provider>);
    render(); // 첫 실행(모듈 준비) 제외
    const t = performance.now(), html = render(), ms = performance.now() - t;
    console.log(`${name}: ${ms.toFixed(1)}ms`);
    expect(html.length).toBeGreaterThan(200);
    expect(ms).toBeLessThan(1000);
  });
});
