# 검증과 리뷰

## 판정 스크립트 자체 검증

`node scripts/judge.mjs --self-test` 가 아래를 모두 만족해야 통과.

- `scripts/fixtures/pass/`(통과하는 run 폴더 1개) + `scripts/fixtures/cases.json`(통과 폴더를 고쳐 만드는 샘플, 실패 12개 이상). 샘플마다 예상 결과(통과·실패·보류)와 걸려야 할 검사를 적어 두고 전부 일치.
- `judge.mjs` 안의 숫자 리터럴 `44`·`1440`·`900`·`390`·`844` 0건. 기준값은 [rules/design-rules.json](../rules/design-rules.json)에서만 읽는다.

## 04-screen.json 형식 고정

`scripts/figma-export.js` 한 파일이 Figma 화면을 `04-screen.json`으로 뽑는다. designer는 이 코드를 `use_figma`에 그대로 넘기고 고치지 않는다.

형식 2(2026-12-04): 스타일을 표(`styles`)로 한 번만 적고 노드는 `[name, frame, height, style, text]` 배열로 적는다. 반환 한도(약 48KB) 때문에 40KB가 넘으면 조각으로 나눈다. 같은 코드를 `parts`번 실행하면 조각이 차례로 나오고, part 1은 `design/04-screen.json`, part k는 `design/04-screen-k.json`에 그대로 저장한다. judge는 조각을 합쳐 판정하고, 조각이 빠지거나 `exportId`가 다르거나 남는 조각이 있으면 G4·G5를 실패시킨다. 예전 형식(노드 객체 목록) 파일도 그대로 읽는다.

## 첫 시험 실행

"수능최저 차이 화면"(U3)으로 S1~G5를 끝까지 한 번 돌린다. G3은 사람이 승인한다.

## 만들 파일

| 파일 | 내용 |
|---|---|
| `CLAUDE.md` | 오케스트레이터 |
| `.claude/agents/planner.md` | S1·S2, `plan/`에만 씀 |
| `.claude/agents/designer.md` | S3·S4, `design/`과 Figma `S3-안N`·`S4-화면` 페이지에만 씀 |
| `scripts/judge.mjs` | G1~G5, 편집 폴더 검사, `--self-test` |
| `scripts/figma-export.js` | `04-screen.json` 추출 고정 코드 |
| `scripts/fixtures/` | `pass/` + `cases.json` (36개: 통과 7, 실패 27, 보류 2. 조각 형식 6개 포함) |
