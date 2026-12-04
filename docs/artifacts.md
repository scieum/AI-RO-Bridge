# 산출물

실행마다 폴더 하나: `runs/<YYYY-MM-DD>-<화면>/` (예: `runs/2026-12-04-최저차이/`). 역할별 편집 폴더는 [roles.md](roles.md).

```
runs/<id>/
├─ state.json            오케스트레이터 (현재 단계, 되돌아간 횟수)
├─ 03-approval.md        오케스트레이터 (G3 사람 승인 기록)
├─ plan/                 planner
│  ├─ 01-references.md
│  ├─ 01-analysis.md
│  └─ 02-spec.md
├─ design/               designer
│  ├─ 03-concepts.md
│  ├─ 04-screen.json
│  └─ 04-screen-2.json …   화면이 커서 export가 조각으로 나뉠 때만 (docs/verification.md)
└─ review/               judge
   └─ 05-review.json
```

| 단계 | 파일 | 판정 스크립트가 세는 것 |
|---|---|---|
| S1 | `plan/01-references.md`, `plan/01-analysis.md` | `ui_url` 개수, 반영 항목 개수, 항목마다 붙은 `F`/`U` ID |
| S2 | `plan/02-spec.md` | 영역 목록, 데이터 출처, 빈 상태·오류 상태 칸 |
| S3 | `design/03-concepts.md`(안마다 Figma 노드 링크), `03-approval.md` | 안 개수, 승인 기록(고른 안, 날짜, 거절 시 사유) |
| S4 | `design/04-screen.json` | Figma 화면에서 뽑은 노드 목록: 프레임 크기, 색, 글꼴, 모서리, 높이, 글자, 레이어 이름 |
| S5 | `review/05-review.json` | 위반 목록. 0건이면 완료 |

판정 스크립트는 Figma를 직접 열지 않는다. S4가 Figma 화면을 `04-screen.json`으로 뽑아 두고, 스크립트는 그 파일만 센다.

## 규칙 SSOT

[rules/design-rules.json](../rules/design-rules.json) 하나. 가이드·N1·N2 규칙과 게이트 숫자 기준은 여기에만 둔다.

- 값의 근거는 [design.md](design.md). `colors`가 비면 색 검사는 보류로 기록하고 완료 판정을 내리지 않는다.
- PRD의 U:NAVI 문장(IBM Plex Sans KR·각진 모서리) 대신 design.md 값(Pretendard, 0/16/24/알약)을 쓴다.

## 재개

`state.json`에 현재 단계를 적는다. 다시 시작하면, 출력 파일이 있고 판정을 통과한 단계는 건너뛴다.
