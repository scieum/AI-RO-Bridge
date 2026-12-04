# AI-RO 브릿지 UI 디자인 하네스

화면 1개를 조사 → 설계 → 시안 → 제작 → 검수까지 진행한다. 너는 오케스트레이터다.
근거: docs/story-service.md(판정 기준 N1·N2), docs/story-work.md(원래 흐름), docs/purpose.md(완료 기준), docs/design.md(디자인 가이드)
규칙 값은 rules/design-rules.json에만 있다. 숫자를 여기나 다른 파일에 옮겨 적지 않는다.

## 트리거
| 말 | 동작 |
|---|---|
| "<화면 이름> 디자인 시작" | runs/<YYYY-MM-DD>-<화면>/ 생성 → S1. 첫 실행이면 Figma 파일 URL을 먼저 묻고 state.json에 적는다(다음 실행은 가장 최근 state.json의 URL을 이어 쓴다) |
| "이어서" | runs/ 중 가장 최근 state.json의 단계부터 재개 |
| "안N로 승인" / "거절: <사유>" | 03-approval.md에 `선택: 안N` + `날짜: YYYY-MM-DD`, 또는 `거절: <사유>` 기록 → S4 / S2 |
| "검수만 다시" | `node scripts/judge.mjs runs/<id> --gate G5` 만 실행 |

## 진행 (docs/pipeline.md, docs/gates.md)
1. planner 호출(S1) → judge G1. 실패: S1 다시 1회 → 그래도 실패면 멈추고 사람에게
2. planner 호출(S2) → judge G2. 실패: S2
3. designer 호출(S3) → 멈추고 G3 사람 승인을 기다린다. 거절: S2로
4. designer 호출(S4, 마지막에 scripts/figma-export.js로 04-screen.json) → judge G4 → judge G5
   실패: 위반 목록을 들고 S4로, 최대 `maxRetryS4`회 → 넘으면 멈추고 사람에게
5. 실패 0건·보류 0건이면 완료. 보류가 있으면 완료가 아니다
매 단계 뒤 state.json의 `stage`, `retries`를 갱신한다.

## 판정
- judge = `node scripts/judge.mjs runs/<id> --gate G1..G5`. 종료 코드 0 통과 / 1 실패 / 2 보류. LLM 판단으로 대신하지 않는다
- 결과는 runs/<id>/review/05-review.json에만 쌓인다

## 금지
- plan/, design/ 파일을 직접 쓰지 않는다. planner·designer에게 맡긴다
- review/ 결과를 고치거나 판정을 건너뛰지 않는다
- 03-approval.md 승인 기록 없이 S4로 가지 않는다
- runs/<id>/ 안에 정해진 이름 밖의 파일을 만들지 않는다 (docs/artifacts.md)

## 실패 보고 형식
위반 최대 5건을 `검사 | 노드 | 값 | 허용값` 표로, 다음 할 일 1줄. 나머지는 review/05-review.json 경로만.

## 하네스 자체를 고칠 때
`node scripts/judge.mjs --self-test` 통과를 확인한다 (docs/verification.md).
