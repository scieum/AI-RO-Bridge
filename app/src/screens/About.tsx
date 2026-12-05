import { useState } from 'react';
import { Link } from 'react-router-dom';
import './about.css';

const steps = [
  ['자료 넣기', '강원아이로 학생별 결과를 머리글과 함께 복사해요. 모의고사 등급은 붙여넣거나 엑셀로 넣고, 검토 표에서 학번과 값을 확인해요.'],
  ['단원 진단', '학년·반과 평가를 고르면 학급 평균과 학생별 정답률이 보여요. 같은 평가의 두 차수를 나란히 놓고 달라진 부분을 살펴봐요.'],
  ['수능최저 확인', '모집요강을 확인해 목표 전형의 기준을 입력해요. 모의고사 등급과 비교해 어느 영역에서 몇 등급을 보완할지 확인해요.'],
  ['상담카드 출력', '학생과 다음에 공부할 단원을 정하고 메모를 남겨요. 상담카드를 인쇄하거나 한글 문서로 저장하고, 처방 단원의 학습지도 만들어요.'],
];

const cases = [
  { label: '단원 진단', title: '수열을 한 번 더 살펴봐요', body: '김*민 학생은 같은 평가에서 1차보다 6%p 올랐어요. 두 차수의 결과를 펼쳐 보고, 어떤 문제에서 막혔는지 상담을 시작해요.', left: ['1차 정답률', '48%'], right: ['2차 정답률', '54%'] },
  { label: '수능최저', title: '목표 기준까지 수학 1등급이 남았어요', body: '예시 전형의 기준은 수학 3등급 이내예요. 현재 모의고사 수학은 4등급이어서, 상담카드에 보완할 영역과 차이를 함께 적어요.', left: ['모의고사 수학', '4등급'], right: ['가상 전형 기준', '3등급'] },
  { label: '학습 처방', title: '다음 상담까지 풀어 볼 문항을 골라요', body: '교사가 검토한 문항 중 수열 문제를 학습지에 담아요. 다음 평가 결과를 넣으면 처방 전후의 단원 정답률을 학생 화면에서 확인할 수 있어요.', left: ['처방 단원', '수열'], right: ['상담 뒤 제공', '학습지'] },
];

const questions = [
  ['자료가 없어도 써 볼 수 있나요?', '네. 기기 암호를 정한 뒤 자료 관리에서 샘플 자료 불러오기를 누르세요. 가상 학생 12명의 단원 평가, 모의고사, 목표 전형과 처방이 연결되어 있어요. 체험 후 같은 메뉴에서 샘플 자료만 지우기를 선택할 수 있어요.'],
  ['학생 자료는 어디에 저장되나요?', '사용 중인 기기의 브라우저에 암호화해 저장해요. 다른 기기로 옮기거나 브라우저 데이터를 지우기 전에는 자료 관리에서 백업을 내려받으세요. 내려받은 백업에는 학생 정보가 들어 있으므로 안전한 곳에 보관하세요.'],
  ['수능최저 기준은 어디에서 확인하나요?', '기준 라이브러리에서 U:NAVI 참고자료로 모집요강의 원문 쪽수를 찾을 수 있어요. 교사가 대학·전형별 기준을 확인해 입력한 뒤 학생에게 적용해요.'],
  ['백업을 다른 기기에서 불러오면 어떻게 되나요?', '자료 관리에서 백업 불러오기를 누르고 JSON 파일을 선택하세요. 학생 수와 평가 수를 확인하고 바꾸기를 누르면 이 기기의 자료가 백업 내용으로 바뀌어요. 현재 자료도 보관하려면 먼저 백업을 내려받으세요. 백업 파일에는 기기 잠금 암호가 적용되지 않아요.'],
];

function Start({ secondary = false }: { secondary?: boolean }) {
  return <Link className={'intro-start' + (secondary ? ' compact' : '')} to="/home">바로 사용하기 <span aria-hidden="true">→</span></Link>;
}

function ContentsLink({ id, label }: { id: string; label: string }) {
  return <button onClick={() => {
    const section = document.getElementById(id);
    section?.focus({ preventScroll: true });
    section?.scrollIntoView({ block: 'start' });
  }}>{label}</button>;
}

function Paper() {
  return <figure className="intro-paper"><figcaption><span>학생 상담카드</span><small>예시 자료</small></figcaption>
    <div className="paper-student"><strong>김*민</strong><span>3학년 1반 · 개별 상담</span></div>
    <dl><div><dt>취약 단원</dt><dd>수학 · 수열</dd></div><div><dt>모의고사 수학</dt><dd>4등급</dd></div>
      <div><dt>목표 기준</dt><dd>수학 3등급 이내</dd></div><div><dt>모자란 등급</dt><dd><b>1등급</b></dd></div></dl>
    <div className="paper-rx"><span>처방 단원</span><strong>수열</strong></div>
  </figure>;
}

export function About() {
  const [selected, setSelected] = useState(0);
  const example = cases[selected];
  return <div className="intro">
    <header className="intro-header"><div className="intro-wrap"><span className="intro-brand">AI-RO 브릿지</span>
      <nav aria-label="소개 페이지 목차"><ContentsLink id="intro-process" label="사용 방법" /><ContentsLink id="intro-case" label="상담 사례" /><ContentsLink id="intro-faq" label="자주 묻는 질문" /></nav>
      <Start secondary /></div></header>
    <main>
      <section className="intro-hero"><div className="intro-wrap hero-columns">
        <div><p className="intro-label">교사를 위한 학급 진단·진학 상담</p>
          <h1>강원아이로 평가에서<br /><em>학생 상담카드</em>까지</h1>
          <p className="intro-lead">단원 평가와 모의고사 등급을 한곳에서 살펴보세요.<br />학생마다 어느 단원을 보완할지, 목표 전형까지 몇 등급이 남았는지 상담 한 장에 담아요.</p>
          <Start /></div><Paper />
      </div></section>
      <section className="intro-section intro-wrap" id="intro-process" tabIndex={-1}>
        <h2>상담카드를 만드는 과정</h2><ol className="intro-steps">{steps.map(([name, detail]) => <li key={name}><h3>{name}</h3><p>{detail}</p></li>)}</ol>
      </section>
      <section className="intro-case" id="intro-case" tabIndex={-1}><div className="intro-wrap intro-section">
        <p className="intro-label">상담 사례 · 가상 학생</p><h2>김*민 학생의 상담을 따라가 보세요</h2>
        <div className="intro-select" role="group" aria-label="상담 사례 단계">{cases.map((c, i) => <button key={c.label} aria-pressed={i === selected} onClick={() => setSelected(i)}>{c.label}</button>)}</div>
        <div className="intro-example" aria-live="polite"><div><h3>{example.title}</h3><p>{example.body}</p></div>
          <dl>{[example.left, example.right].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></div>
      </div></section>
      <section className="intro-wrap intro-section intro-outputs">
        <h2>상담 뒤 건네는 두 가지 자료</h2>
        <div className="output-grid"><article><span className="output-format">A4 · PDF · HWPX</span><h3>학생 상담카드</h3>
          <p>모의고사 등급, 목표 전형과의 차이, 처방 단원, 상담 메모를 한 장에 모아요. 인쇄해 학생과 함께 보거나, HWPX로 내려받아 한글에서 상담 기록을 이어 쓰세요.</p>
          <blockquote><small>예시 상담 메모</small>다음 상담까지 등차수열의 합을 다시 풀고, 합을 구한 과정을 설명해 보기.</blockquote>
        </article><article><span className="output-format">A4 학습지</span><h3>처방 단원 학습지</h3>
          <p>교사가 가진 PDF에서 문항 경계를 확인하고 단원을 붙여요. 검토를 마친 문항이 상담카드의 처방 단원과 연결되면 학생에게 줄 학습지를 인쇄할 수 있어요.</p>
          <blockquote><small>예시 문항 · 수열</small>첫째항이 3이고 공차가 2인 등차수열의 첫 10개 항의 합을 구하시오.</blockquote>
        </article></div>
      </section>
      <section className="intro-wrap intro-section intro-faq" id="intro-faq" tabIndex={-1}>
        <h2>자주 묻는 질문</h2><div>{questions.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </section>
      <section className="intro-bottom"><div className="intro-wrap"><div><h2>샘플 학급으로 먼저 둘러보세요</h2>
        <p>앱을 열고 기기 암호를 설정한 뒤, 자료 관리에서 ‘샘플 자료 불러오기’를 선택하세요.</p></div><Start /></div></section>
    </main>
  </div>;
}
