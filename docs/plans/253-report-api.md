# #253 역량 리포트 가공 API 적용

US: 구직자로서 역량 리포트 목록을 빨리 열고, 상세에서 빈칸 없이 점수·역량·컬처핏·근거 문답을 보고 싶다. 지금은 목록이 공고 수만큼 API를 부르고, 상세의 일부 값이 `미제공`으로 보이기 때문이다.

## AC

1. Given 리포트가 있는 공고가 있다 / When `/reports`를 연다 / Then `GET /api/interview-reports`를 **한 번만** 호출하고(`/api/job-postings`, `/interviews` 호출 없음) 응답 순서대로 카드를 보인다. 카드의 면접 횟수는 `interview_count`이고, 빈 배열이면 `아직 확인할 역량 리포트가 없어요.`
2. Given 목록 카드 / When `리포트 확인하기`를 누른다 / Then `/reports/{latest_interview_session_id}`로 이동한다. 상세의 회차 선택기는 `/api/job-postings/{id}/interviews`로 조회한 모든 회차를 보인다(상세 진입 시 1회 호출).
   3a. Given 리포트가 있는 세션 / When 상세(점수 패널·스킬핏 탭)를 연다 / Then 스킬핏 점수(`overall_score` 정수 그대로, null→`미제공`)·역량 6개 점수(`percentage ÷ 20`→`N/5점`, 빠진 역량은 `미평가`)·기술 정확성(`level`·`description`)이 `/report` 응답과 일치한다. 기술스택 키워드(점수 패널·`보유 스킬 키워드`)는 `skill_tags`를 `현재 프로필 기준` 보조 문구와 함께 보이고, 빈 배열이면 `미제공`. `매칭률`은 `미제공`.
   3b. Given 리포트가 있는 세션 / When 상세(점수 패널·컬처핏 탭)를 연다 / Then 컬처핏 스타일·상위 2축(`top_two_axes`)·4축 퍼센트·하위 가치 퍼센트가 `/report` 응답과 일치한다. 빠진 값은 `미제공`.
3. Given 근거 질문 코드가 있는 역량 / When `AI 스크립트 확인하기`를 누른다 / Then `transcript.skill`에서 같은 `question_code`의 질문·답변을 `evidence_question_codes` 순서대로 보인다. 코드가 없거나 일치하는 문답이 없으면 기존 빈 문구를 보인다.
   4b. Given 기술 정확성 / When `AI 스크립트 확인하기`를 누른다 / Then 기존처럼 원본 report의 인용문(`skill_analysis.evidence[]`, criterion=`technical_accuracy`)을 보인다.
4. Given 목록 조회가 실패한다 / When 응답을 받는다 / Then `역량 리포트를 불러오지 못했어요.`와 `다시 시도`를 보이고, 누르면 다시 조회한다. 401·재발급 실패는 로그인으로 이동한다.
   6a. Given `/report`가 404 `DETAIL_ANALYSIS_REPORT_NOT_FOUND` / When 응답을 받는다 / Then 원본 `report`가 있어도 회차 상태 문구(`getReportStatusMessage`)를 보이고 `/transcript`는 호출하지 않는다.
   6b. Given 원본(`GET /api/interviews/{id}`) 또는 `/report`가 다른 오류로 실패한다 / When 응답을 받는다 / Then 기존 분기를 쓴다: 401·재발급 실패는 로그인, 403은 `이 리포트를 볼 권한이 없어요.`, 그 밖의 404는 `리포트를 찾을 수 없어요.`, 나머지는 `리포트를 불러오지 못했어요.`+`다시 시도`(재시도 시 두 호출 모두 다시 요청).
   6c. Given `/transcript`가 실패한다 / When 근거 대화상자를 연다 / Then 대화상자 안에서만 `근거를 불러오지 못했어요.`+`다시 시도`를 보이고 점수는 유지한다. 로딩 중에는 `근거를 불러오고 있어요.`. 401·재발급 실패는 로그인으로 이동한다.

## API·필드 매핑

| 용도      | 지금                                                                       | 바꾼 뒤                                                                            |
| --------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 목록      | `GET /api/job-postings` + 공고마다 `GET /api/job-postings/{id}/interviews` | `GET /api/interview-reports` 한 번                                                 |
| 상세 점수 | `GET /api/interviews/{id}`의 원본 `report`                                 | `GET /api/interviews/{id}/report`(같은 세션 메타·사유는 원본 계속 사용, 아래 참고) |
| 근거      | 원본 `skill_analysis.evidence[].quote`                                     | `GET /api/interviews/{id}/transcript`의 `skill[]`                                  |

| 화면 값                   | 지금 출처(원본 `report`)                                | 새 출처                                                         | 비고                                                                                             |
| ------------------------- | ------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 카드 회사·포지션          | `/api/job-postings` `companyName`·`positionName`        | `company_name`·`position_name`                                  | snake_case로 바뀜                                                                                |
| 카드 면접 횟수            | `sessions.length`(모든 상태 세션)                       | `interview_count`(리포트 있는 세션만)                           | **의미 변경**                                                                                    |
| 카드 이동 대상            | `sessions[0]`(가장 최근 세션, 리포트 없을 수 있음)      | `latest_interview_session_id`                                   | 리포트 있는 최신 세션                                                                            |
| 스킬핏 점수(점수 패널)    | `skill_analysis.overall_score`                          | `skill_fit.overall_score`(20~100, null→`미제공`)                | 정수 그대로 표시, `매칭률`은 `미제공`                                                            |
| 역량 6개 점수             | `criteria_summary[key].score`(1~5)                      | `competencies[].percentage`(20~100) ÷ 20 → `N/5점`              | 없는 역량은 응답에서 빠짐 → `미평가`                                                             |
| 기술 정확성               | `criteria_summary.technical_accuracy.score`·`rationale` | `technical_accuracy.level`·`description`                        | `level` null이면 `미평가` + `description`(측정 못한 이유), `description` null→`평가 사유 미제공` |
| 기술 정확성 근거          | `evidence[]`(criterion=technical_accuracy)의 `quote`    | 그대로 유지(원본)                                               | `/report`에 근거 코드 없음                                                                       |
| 역량 근거                 | `evidence[]`(active, criterion 일치)의 `quote`          | `competencies[].evidence_question_codes` → `transcript.skill[]` | 인용문 → 질문·답변                                                                               |
| 기술스택·보유 스킬 키워드 | 없음(고정 `미제공`)                                     | `skill_tags`                                                    | 지원자 현재 값 → `현재 프로필 기준` 문구                                                         |
| 컬처핏 스타일             | `culture_axis` x·y 좌표로 계산                          | `culture_fit.culturefit_style`(null→`미제공`)                   | `getCultureFitStyle` 제거                                                                        |
| 상위 2축                  | `culture_axis_scores` 정렬 상위 2                       | `top_two_axes`                                                  |                                                                                                  |
| 4축 퍼센트                | `culture_axis_scores[key]`(0~1)                         | `axes[].percentage`(0~100)                                      | `ScoreBar max` 1→100                                                                             |
| 하위 가치                 | `extracted_culturefit[이름]`(0~1)                       | `axes[].sub_traits[]` `name`→`percentage`                       | 빠진 하위 가치 → `미제공`                                                                        |
| AI 요약·역량 카드 사유    | `criteria_summary[key].rationale`                       | **새 응답에 없음**                                              | 원본 유지(아래)                                                                                  |

## 설계 요점

- `src/lib/reports-api.ts`: `loadReportSummaries(signal)` → `{ postingPublicId, companyName, positionName, interviewCount, latestSessionId }[]`. zod로 검증하고 항목이 깨지면 그 항목만 버린다. `loadPostingReports`는 제거, `loadPostingInterviews`는 상세 회차 선택기용으로 남긴다.
- 목록 카드 선택 시 `selectReport`에는 공고 이름만 넘긴다. `createPostingLookup`은 `posting`만 시드하고 `sessions`는 상세에서 `/interviews`로 조회한다(회차 선택기는 기존처럼 모든 회차).
- 상세 로드: `SelectedSession`에서 `GET /api/interviews/{id}`와 `GET .../report`를 병렬 호출한다. `/report`의 404 `DETAIL_ANALYSIS_REPORT_NOT_FOUND`는 `null`로 바꾸고, 그 외 오류는 전체 재시도 대상. `interview_session_id` 불일치·스키마 불일치는 404 처리(기존 방식).
- 원본 `report`는 **사유 문장(AI 요약, 역량 카드 사유), 스킬핏 미완료 판정(`status` partial/failed), 기술 정확성 근거 인용문(`evidence[].quote`)** 에만 쓴다. 숫자·스타일·역량 근거는 `/report`·`/transcript`에서 읽는다.
- 빈 상태: 스킬핏은 `/report` 역량이 모두 없고 `technical_accuracy.level`이 null이면 `이 회차의 스킬핏 분석이 없습니다.`, 컬처핏은 스타일·상위 축·4축·하위 가치가 모두 없으면 `이 회차의 컬처핏 분석이 없습니다.`
- 신규 `src/lib/report-view-api.ts`: `loadReportView(id, signal)`, `loadReportTranscript(id, signal)` + 화면용 타입(camelCase). 역량은 키 기준으로 고정 6개를 만들고 응답에 없는 키는 `score: null`.
- `/transcript`는 스킬핏 탭이 열릴 때 조회한다. `Tabs.Content key={tab}`가 탭마다 다시 마운트하므로, 로더는 `SelectedSession`에서 세션마다 `reuseResult`로 감싸 만들고 성공 결과를 탭 왕복에 재사용한다. 실패해도 점수 표시는 막지 않는다. `EvidenceDialog`는 `{ question, answer }[]`와 로딩(`근거를 불러오고 있어요.`)·오류·재시도를 받도록 바꾼다.
- 컬처핏 탭의 근거 대화상자는 이번 범위 밖(기존 빈 문구 유지).

## 영향 파일

- 수정: `src/lib/reports-api.ts`, `src/lib/report-detail-api.ts`, `src/lib/report-analysis.ts`(`getSkillFitScore` 제거), `src/lib/report-culture-style.ts`(제거), `src/pages/reports/{route,page,report-navigation}.tsx`, `src/pages/reports/detail/{route,posting-resources,session-view,summary,analysis-body,skill-fit-panel,skill-analysis,culture-fit-panel,analysis-shared,skill-radar}.ts(x)`
- 신규: `src/lib/report-view-api.ts`(+`src/lib/__tests__/report-view-api.test.ts`)
- mock: `src/mocks/handlers/report-detail.ts`(`/api/interview-reports`·`/report`·`/transcript` 추가, 목록은 `REPORT_COMPLETED` 세션만 센다), `src/mocks/fixtures/report-analysis.ts`(가공 응답·스크립트 fixture 추가), `src/mocks/fixtures/report-postings.ts`(모래소프트 프론트엔드는 최신 세션이 `FINISHED`라 `latest_interview_session_id`가 이전 회차를 가리키는 AC2 사례)
- unit: `src/lib/__tests__/{reports-api,report-analysis,report-detail-api}.test.ts`, `src/pages/reports/{page,route}.test.tsx`, `src/pages/reports/detail/*.test.ts(x)`, `src/mocks/handlers/report-detail.test.ts`
- stories: `src/pages/reports/_storybook/fixtures.ts`, `src/pages/reports/page.stories.tsx`, `src/pages/reports/detail/{summary,skill-fit-panel,culture-fit-panel}.stories.tsx`
- e2e: `e2e/mocks/report-api.ts`(목록 단일 API, 사용처 `e2e/preparation.spec.ts`), `e2e/mocks/report-session.ts`(`/api/interview-reports`·`/report`·`/transcript` 응답), `e2e/report-session.spec.ts`(첫 테스트의 sessions 503 라우트·호출 1회 단언을 새 흐름 — 목록 `/api/interview-reports` 1회, 상세 `/interviews` 1회 — 으로 재작성, 6a~6c 추가), `e2e/report-analysis-flow.mock.spec.ts`, `e2e/report-analysis-transition.spec.ts`, `e2e/report-analysis.storybook.spec.ts`

검증: `pnpm typecheck`, `pnpm test`, `pnpm test:storybook`, `pnpm test:e2e`, `pnpm build`, `pnpm lint:check`

범위 밖: 공고 노트 API, 컬처 면접(`transcript.culture`) 근거 연결.

## 향후 고려사항

- `skill_tags`는 지원자 현재 값이라 과거 회차에도 같은 값이 보인다(`현재 프로필 기준` 문구로 안내).
- `evidence_question_codes`에 계획에 없던 질문만 있으면 빈 배열 → 근거 없음으로 보인다.
- 목록 이동 후 회차 선택기에는 리포트 없는 회차도 계속 보인다(`interview_count`와 개수가 다를 수 있음).
- 세션 상세와 `/report`가 한쪽만 늦게 생성되는 경쟁 상태(원본 `report` 있음 + `/report` 404 등)는 `/report` 기준으로 처리.
- 매칭률·AI 종합 평가·유형 설명은 여전히 `미제공`.
