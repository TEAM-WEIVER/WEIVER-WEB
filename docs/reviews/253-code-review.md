# 코드 리뷰 — #253 Round 1

범위: `feat/#253` 미커밋 변경(`git diff` + 미추적 신규 파일). 기준: `docs/plans/253-report-api.md` AC 1~6c, 서버 스펙(`/api/interview-reports`, `/report`, `/transcript`).

## 판정: PASS

Critical·Major 없음. 아래 Minor는 사람이 판단해 반영 여부를 정한다.

## AC 확인

| AC                                                                   | 결과 | 근거                                                                                                                          |
| -------------------------------------------------------------------- | ---- | ----------------------------------------------------------------------------------------------------------------------------- |
| 1 목록 단일 API·순서·`interview_count`·빈 문구                       | 충족 | `src/lib/reports-api.ts:51-77`(서버 순서 유지, 깨진 항목만 제외), `src/pages/reports/page.tsx:91`                             |
| 2 `latest_interview_session_id` 이동, 상세에서 `/interviews` 1회     | 충족 | `src/pages/reports/route.tsx:44`, `detail/posting-resources.ts:23`(시드 없이 `reuseResult`, 같은 공고 안 회차 전환 시 재사용) |
| 3a 스킬핏 점수·역량(÷20)·기술 정확성·skill_tags·매칭률               | 충족 | `src/lib/report-view-api.ts:92-118`, `detail/summary.tsx:78-141`, `detail/skill-fit-panel.tsx:87-165`                         |
| 3b 컬처핏 스타일·상위 2축·4축·하위 가치                              | 충족 | `src/lib/report-view-api.ts:120-145`, `detail/culture-fit-panel.tsx`                                                          |
| 3/4b 역량 근거(transcript)·기술 정확성 근거(원본 인용)               | 충족 | `report-view-api.ts:217-226`, `detail/skill-analysis.ts:49-57`                                                                |
| 4 목록 실패·재시도·401 로그인                                        | 충족 | `src/pages/reports/route.tsx:37`                                                                                              |
| 6a `DETAIL_ANALYSIS_REPORT_NOT_FOUND` → 상태 문구, transcript 미호출 | 충족 | `report-view-api.ts:171-180`, `detail/session-view.tsx:51-57`(view null이면 분석 본문 미마운트)                               |
| 6b 401/403/404/재시도(두 호출 모두)                                  | 충족 | `detail/route.tsx:133-159`                                                                                                    |
| 6c transcript 로딩·오류·재시도는 대화상자 안, 401 로그인             | 충족 | `detail/analysis-body.tsx:23-34`, `detail/analysis-shared.tsx:44-90`                                                          |

경쟁 상태: `SelectedSession`은 `key={interviewSessionId}`로 회차마다 다시 마운트되고 `useApiResource`가 이전 요청을 abort하므로 늦게 온 응답이 새 회차를 덮지 않는다. transcript 로더는 세션별로 `load` 안에서 만들어 회차 간 공유되지 않고, abort된 결과는 `reuseResult`에 캐시되지 않는다. 응답의 `interview_session_id` 불일치도 404로 막는다(`report-view-api.ts:148-153, 190-201`).

null 처리: `text`/`percentage`/`level`이 `.nullable().catch(null)`, 배열은 `parseEach`/`textList`로 비배열·깨진 항목을 버린다. `overall_score`·`technical_accuracy` 누락, `skill_tags` null 모두 안전하다.

## Critical

- 없음

## Major

- 없음

## Minor

- `src/pages/reports/detail/route.tsx:133-136` — `Promise.all`은 먼저 실패한 쪽의 오류만 반영한다. 원본이 404/403인데 `/report`가 먼저 500으로 실패하면 `리포트를 찾을 수 없어요.` 대신 재시도 문구가 나오고, 남은 요청도 계속 진행된다. 수정안: `Promise.allSettled`로 받아 401 > 403 > 404 > 기타 순으로 우선순위를 정하거나, 한쪽이 실패하면 내부 `AbortController`로 다른 쪽을 취소한다(현재 동작도 AC 위반은 아님).
- `src/pages/reports/detail/analysis-body.tsx:23-24` — 스킬핏 결과가 `incomplete`/`empty`이거나 근거 코드가 있는 역량이 없어도 탭에 들어오면 `/transcript`를 항상 호출한다. 수정안: `readSkillAnalysis` 결과가 `ready`이고 `evidenceQuestionCodes`가 있는 역량이 하나라도 있을 때만 로드하거나, 대화상자를 처음 열 때 로드한다.
- `src/pages/reports/detail/analysis-shared.tsx:53-63` — transcript 403/404(세션 불일치 포함)에도 `다시 시도`가 보이지만 재시도해도 결과가 같다. 수정안: `ApiError` 403/404이면 재시도 버튼 없이 안내만 보인다.
- `src/pages/reports/route.tsx:11` — 목록 라우트가 `./detail/needs-login`을 가져온다. 목록과 상세가 함께 쓰므로 `src/pages/reports/needs-login.ts`나 `src/lib`로 옮기는 편이 디렉터리 의도에 맞다.
- `src/pages/reports/route.tsx:3-9` — `react-router`·`@/lib/auth-paths` import가 기존 묶음 사이에 끼어 있다. 외부 패키지 → `@/` → 상대 경로 순으로 정리한다.
- `src/lib/reports-api.ts:12` — 타입 `ReportSummary`가 `detail/summary.tsx`의 컴포넌트 `ReportSummary`와 이름이 같다. 지금은 한 파일에서 같이 쓰지 않지만 혼동 소지가 있다. 수정안: `ReportListItem` 또는 `ReportCardSummary`로 이름을 바꾼다.
- `src/pages/reports/detail/summary.tsx:116-139`, `detail/skill-fit-panel.tsx:87-104` — 기술스택 태그 목록과 `현재 프로필 기준` 문구 마크업이 두 곳에 중복돼 있다(`aria-label="기술스택 키워드 목록"`도 같아 한 화면에 같은 이름의 목록이 두 개 생긴다). 수정안: 공용 `SkillTagList` 컴포넌트로 합치고, 스킬핏 패널 쪽 `aria-label`은 `보유 스킬 키워드 목록`처럼 구분한다.
- `src/lib/reports-api.ts:42-48` — `latest_interview_session_id`를 UUID로 검증하지 않아 형식이 깨진 항목도 카드로 보이고, 눌렀을 때 상세에서 404가 된다. 수정안: `z.guid()`로 검증해 목록 단계에서 버린다.
