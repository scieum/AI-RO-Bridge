# 게이트

판정 결과는 `통과` / `실패` / `보류` 3가지. 보류가 1건이라도 있으면 완료가 아니고 사람에게 넘긴다.
규칙 값은 [rules/design-rules.json](../rules/design-rules.json)에만 둔다. 사람 승인은 G3 한 곳뿐.

| 게이트 | 위치 | 통과 조건 | 실패하면 |
|---|---|---|---|
| G1 | S1 → S2 | `ui_url` 3~9개 · 반영 항목 3~5개 · 항목마다 `ui_url` 1개 이상 + 유효 ID(rules `validIds` 범위의 F·U 번호) 1개 이상 | S1 다시 1회, 그래도 실패하면 사람에게 |
| G2 | S2 → S3 | `02-spec.md`에 `## 영역`·`## 데이터 출처`·`## 빈 상태`·`## 오류 상태` 4개 제목 · 데이터 출처는 `stores` 8개 이름만 | S2 |
| G3 (사람) | S3 끝 | 안 2~3개 각각 Figma 링크 · `03-approval.md`에 `선택: 안N` + `날짜: YYYY-MM-DD`, 또는 `거절: <사유>` | 거절 → S2 |
| G4 | S4 → S5 | `04-screen.json`이 파싱되고 `requiredFrames`(390x844, 1440x900) 프레임이 모두 있음 | S4 |
| G5 | S5 (완료) | 아래 검사 모두 0건 | S4로 최대 3회, 넘으면 사람에게 |

## G5 세부 검사

| 검사 | 조건 |
|---|---|
| 프레임 | 크기가 `frames`에 있음 |
| 글꼴 / 굵기 / 자간 | `fonts` / `fontWeights` / `letterSpacing` 값만 |
| 모서리 | `radius` 목록(현재 0만) 안의 값만. 알약·둥근 모서리는 실패 |
| 색 / 강조색 / 그림자 | `colors` 안의 값만(비면 보류) · `accent` 채움은 프레임당 `accentMaxPerFrame` 이하 · 그림자는 `seg-active/`만 |
| 터치 높이 | 레이어 이름이 `btn/`·`input/`으로 시작하면 높이 ≥ `minTouchHeight` |
| 판정 칩 | 레이어 이름이 `chip/`으로 시작하면 글자가 `chipLabels` 중 하나이고 `chipSymbols` 중 하나를 포함 |
| ★ N1 | 모든 글자 노드에 `bannedText` 0건 |
| ★ N2-a | 레이어 이름이 `name/`으로 시작하면 글자가 `nameMask` 형식(예: `김*찬`)만. Figma도 서버이므로 실제 이름 0건 |
| ★ N2-b | 모든 글자 노드에 `bannedServerText` 0건 |

레이어 앞머리 규칙(`btn/`, `input/`, `chip/`, `name/`)은 S4 작업 에이전트가 반드시 지킨다. N2-b 금지 문구는 PRD에 없는 제안값이다.
