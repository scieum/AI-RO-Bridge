# 핸드오프 — AI-RO 브릿지 앱 (2026-12-05 기준)

이 문서는 앱 개발을 이어받는 사람(또는 다음 세션)을 위한 것이다. 기준 커밋: `51da1d3` (main, https://github.com/scieum/AI-RO-Bridge).

## 한 줄 요약

화면 11개 중 **10개를 만들었고** 성취기준 진단 1개가 남았다. 문항 파일은 2026-12-05에 만들고 브라우저로 확인했다. 성취기준 진단은 강원아이로 결과 화면에 성취기준 자료가 없어 실제 시험 결과가 생길 때까지 미룬다. '검수된 기준' 탭은 P2라 흐림 처리만 했다.

## 화면 상태

| 화면 | 경로 | 상태 | 스펙 |
|---|---|---|---|
| 기기 잠금 | (앱 첫 화면) | 완료 | `runs/2026-12-04-기기잠금` |
| 처음 화면 | `/` | 완료 | `runs/2026-12-04-처음화면` |
| 자료 관리(서랍) | 상단 '자료 관리' | 완료 | `runs/2026-12-04-자료관리` |
| 자료 넣기 | `/input` | 완료, 브라우저 확인함 | `runs/2026-12-04-자료넣기` |
| 진단 | `/diagnosis` | 완료, 브라우저 확인함 | `runs/2026-12-04-진단화면` |
| 수능최저 차이 | `/minimum` | 완료, 브라우저 확인함 | `runs/2026-12-04-최저차이` |
| 학생 | `/student/:sid` | 완료, 브라우저 확인함 | `runs/2026-12-04-학생화면` |
| 상담카드 | `/counsel/:sid` | 완료 | `runs/2026-12-04-상담카드` |
| **기준 라이브러리** | `/criteria` | 완료, 브라우저 확인함 | `runs/2026-12-04-기준라이브러리` |
| 성취기준 진단 | `/standards` | 미착수 (Pending 화면) | `runs/2026-12-04-성취기준진단` |
| **문항 파일** | `/bank` | 완료, 브라우저 확인함 (PC) | `runs/2026-12-04-문항은행` |

각 화면의 근거는 `runs/<id>/plan/02-spec.md`(영역·빈 상태·오류 상태)와 `03-approval.md`(승인한 시안)다.

## 구조

- 스택: Vite 8 + React 19 + TypeScript 5.9 + Dexie(IndexedDB) + react-router `HashRouter` + vitest.
- 자료는 이 기기 브라우저(IndexedDB)에만 AES-GCM으로 암호화해 저장한다. 잠금 화면에서 암호로 연다. 설정(`mask`, `lastClass`, `paper`)은 localStorage.
- `app/src/domain/` — 화면과 무관한 계산. 판정·차이(`minimum.ts`), 신호(`signals.ts`), 학생 묶음(`student.ts`), 붙여넣기 읽기(`importer.ts`), 기준 라이브러리(`criteria.ts`), 백업(`backup.ts`), 샘플(`sample.ts`). 테스트는 같은 폴더 `*.test.ts`.
- `app/src/screens/` — 화면 하나에 파일 하나. 공통 조각은 `app/src/ui.tsx`(`Name`, `Chip`, `Unchecked`, `Section`, `Confirm` 등).
- `app/src/store/session.tsx` — `useData()`로 읽고 `useSession().replaceAll(next)`로 통째로 저장한다.
- 데이터 모델은 `app/src/domain/types.ts`. 이번에 `criteria`를 `SavedCriterion[]`로 정했다(출처 = U:NAVI 근거 또는 교사가 적은 글자).
- U:NAVI 수능최저 참고자료(2028학년도, draft, 218곳, 13MB)는 `app/public/data/minimum-references/`에 들어 있다. 옆 프로젝트 `jinhak_gwe/app/public/data/`에서 복사했다. 앱은 고른 대학 파일만 같은 출처에서 읽고 외부로 요청하지 않는다. 자료가 바뀌면 다시 복사해 배포한다.

## 이번에 정한 디자인 결정 (사용자 결정, 2026-12-05)

모두 `docs/design.md`·`docs/prd.md`·`rules/design-rules.json`에 반영했고, `node scripts/judge.mjs --self-test`는 통과한다.

1. **줄바꿈** — 두 문장이 두 줄이 되면 문장 경계에서 줄을 바꾼다. 코드에서는 문구 안에 `\n`을 넣고 `white-space: pre-line`으로 보인다. 어절 중간에서 끊지 않는다(`word-break: keep-all`). 버튼·태그·라벨은 한 줄 고정.
2. **음의 자간 허용** — 설명·캡션·작은 본문은 `-0.5px`. 규칙 값 `letterSpacing: [0, 1, -0.5]`.
3. **화면 폭** — 양옆을 다 쓴다(여백 3vw, 24~64px, 최대 2400px). 2단 화면은 같은 비율의 `fr`로 늘어난다.
4. **잠금 암호 4자 이상** — 8자는 길다는 사용자 결정. `app/src/store/vault.ts`의 `MIN_LENGTH`. (`runs/2026-12-04-기기잠금/plan/02-spec.md`에는 아직 '8자'로 남아 있다)
5. **강조 파스텔** — 신호 태그와 판정 칩의 바탕만. 빨강 `#f8dce5`(낮음·미충족), 노랑 `#fbefc5`(서두름 의심·근접), 보라 `#e8e0f5`(미응시·자료 부족), 초록 `#dcefdf`(충족). 글자는 늘 `ink`, 기호·글자로도 뜻을 전한다.

## 임시로 정한 것 (스펙의 '확인 필요')

- **학생에게 기준 넣기의 순위**: PRD에 없다(확인 필요 ③). 지금은 같은 대학·모집단위 목표가 있으면 기준만 바꾸고, 없으면 다음 순위로 붙인다. 목표가 이미 3개면 건너뛴다. (`app/src/domain/criteria.ts`의 `applyTo`)
- **기준 숫자 범위**(개수·등급 합 상·하한): PRD에 없어 검사하지 않는다(확인 필요 ⑤).
- **U:NAVI '미적용' 상태**: 모집단위에 이어진 규칙이 모두 `not_required`이면 '미적용'으로 보인다.
- 다른 반 자료를 합칠 때 원래 평가의 반 ID를 유지한다. 최근 자료 목록은 평가일 순.
- 종합 결과·학생 상세 형식은 아직 읽지 못한다(자료 넣기에서 'P1 예정'). 학습수준은 '양식 확인 중'.
- 학생 화면의 성취기준 영역은 항상 빈 상태(성취기준 진단 화면이 생기면 채운다).
- 처음 화면 카드 문구 '서두름'은 스펙의 '서두름 의심'과 다르다.
- 모바일(390px)은 아직 브라우저로 확인하지 않았다.
- **문항 파일**: 원본 PDF는 저장하지 않는다(같은 이름 파일을 다시 올리면 경계를 다시 고칠 수 있다). 문항 그림은 JPEG(0.85, 폭 최대 900px). 문항 경계는 글자 위치 규칙(`app/src/domain/bank.ts`의 `findBoxes`)이라 모든 문항이 '검토 필요'로 시작한다. 스캔본(글자 없는 쪽)은 상자를 직접 그린다.
- 문항 파일에서 뺀 것: '문항 아님' 흐림 표시, 단원·성취기준 추천(방법 미정이라 추천 줄 숨김), 시안의 예시 메모.

## 다음 할 일

1. 넓어진 폭·파스텔 색·자간이 화면마다 어색하지 않은지 PC·모바일로 훑기.
2. 문항 파일의 일괄 고치기·파일 지우기·모바일 보기를 브라우저로 확인(나누기·합치기·되돌리기·손잡이 끌기·검토 끝남은 확인함).
3. **성취기준 진단**(`/standards`) — 강원아이로에 실제 결과가 생기면 결과 양식부터 확인하고 `runs/2026-12-04-성취기준진단/plan/02-spec.md`를 읽는다.

## 검증 방법

```
cd app
npx tsc -b --noEmit      # 타입 검사
npx vitest run           # 테스트 28개
npx vite --host ::1 --port 5179 --strictPort   # 개발 서버
cd .. && node scripts/judge.mjs --self-test     # 하네스 규칙을 고쳤을 때
```

## 환경 주의

- 테스트 브라우저(Chrome, `http://[::1]:5179`)의 잠금 암호는 `1234`(테스트 값, 샘플 자료만 들어 있음). 강원대 춘천 간호학과 기준 1개를 이*연·윤*아에게 넣어 둔 상태.

- `app/node_modules`는 `jinhak_gwe/app/node_modules`를 가리키는 정션이다. 지금 셸 환경은 `NODE_TLS_REJECT_UNAUTHORIZED=0`이 걸려 있고 npm 설치가 실패하므로 `npm install`을 돌리지 않는다(정션이 지워진 적이 있다. 그러면 `New-Item -ItemType Junction`으로 다시 만든다).
- eslint는 설치되어 있지 않다.
- PDF는 `pdfjs-dist`(6.5.438, 정션 안 node_modules에 있음)로 기기 안에서 연다. 정션의 실제 경로가 Vite `server.fs.allow` 밖이라 worker를 못 불러오던 문제를 `app/vite.config.ts`에서 `realpathSync('node_modules')`를 허용해 풀었다.
- 개발 서버가 꺼진 상태에서 잠금을 풀면 로고가 글자 '강원아이로'로 대신 나온다(이미지는 잠금을 푼 뒤 불러온다). 서버를 켜고 새로 고치면 된다.
- 디자인 하네스 규칙(`CLAUDE.md`): `runs/<id>/plan/`, `design/`은 직접 쓰지 않는다. 규칙 숫자는 `rules/design-rules.json`에만 둔다.
