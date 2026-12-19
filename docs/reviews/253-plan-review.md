# US 리뷰 — #253 Round 1

대상: `docs/plans/253-report-api.md`
근거: API 스펙 추출본(`/api/interview-reports`, `/api/interviews/{id}/report`, `/api/interviews/{id}/transcript`), 서버 확인 사실, 열린 질문 결정 (1)~(5), 현재 코드

## 판정: 재작성 필요

Critical은 없다. 다만 Major 4건 가운데 2건은 이미 확정된 결정 (2)·(4)가 문서에 반영되지 않은 것이고, 1건은 AC6이 현재 동작(403/404 문구, 401 로그인 이동)과 충돌하는 것이라 고친 뒤 구현에 들어가야 한다.

범위 점검: 목록 단일 호출(AC1), 최신 세션으로 이동(AC2), 상세 점수·역량·컬처핏을 `/report`로(AC3), skill_tags(AC3), transcript 문답 연결(AC4)은 모두 들어 있고 범위를 넘는 항목도 없다. 범위 밖(공고 노트, 컬처 근거)도 적절하다.

필드 매핑 점검: `competencies[].percentage ÷ 20 → N/5`(스펙: ×20, 20/40/60/80/100), `axes[].percentage` 0~100에 `ScoreBar max` 1→100, `sub_traits` 이름 매칭, `top_two_axes`, `culturefit_style` null→미제공, `technical_accuracy.level` null→미평가+description은 스펙과 맞는다. `overall_score`를 스킬핏 점수 칸에만 쓰고 `매칭률`을 `미제공`으로 두는 것도 결정 (3)과 맞는다.

## Critical

- (없음)

## Major

- [ ] **결정 (2)와 충돌한다: 기술 정확성 근거의 출처.** 설계 요점에는 "원본 report는 사유 문장과 미완료 판정에만 쓴다. 숫자·스타일·근거는 모두 `/report`에서 읽는다"라고 적혀 있다. 그런데 스펙의 `technical_accuracy`에는 `evidence_question_codes`가 없다. 문서대로 구현하면 기술 정확성의 `AI 스크립트 확인하기`에서 현재 나오는 원본 인용문(`skill_analysis.evidence[]`, criterion=`technical_accuracy`)이 사라진다.
  - 수정안: 설계 요점의 원본 사용 범위에 "기술 정확성 근거 인용문(`evidence[].quote`)"을 추가한다. 매핑 표에 `기술 정확성 근거 | evidence[](criterion=technical_accuracy) | 그대로 유지` 행을 넣는다. AC4에 "Given 기술 정확성 / When AI 스크립트 확인하기 / Then 기존 원본 인용문을 보인다"를 붙이거나 AC4-b로 분리한다.
- [ ] **결정 (4)가 빠졌다: `skill_tags` 보조 문구.** "현재 프로필 기준" 문구가 AC3과 설계 요점에 없다. 향후 고려사항에 "과거 회차에도 같은 값"이라는 위험만 적혀 있다.
  - 수정안: AC3의 Then에 "기술스택 키워드(점수 패널·`보유 스킬 키워드`) 옆에 `현재 프로필 기준` 보조 문구를 보인다"를 추가한다. 이렇게 하면 향후 고려사항 첫 줄은 해소된 것으로 정리할 수 있다.
- [ ] **AC6의 "다른 오류"가 현재 동작과 충돌하고, 3개 호출 조합이 덜 정의돼 있다.** AC6을 문자 그대로 읽으면 `/report`의 403 `FORBIDDEN`, 404 `INTERVIEW_SESSION_NOT_FOUND`, 401도 모두 `리포트를 불러오지 못했어요.`+`다시 시도`로 처리된다. 현재 `SelectedSession`은 401/재발급 실패는 로그인으로, 403은 `이 리포트를 볼 권한이 없어요.`로, 404는 `리포트를 찾을 수 없어요.`로 나눠 처리하고 e2e(`e2e/report-session.spec.ts` 403/404 루프)가 이를 단언한다. `/transcript`의 401/재발급 실패도 정의돼 있지 않아 대화상자 안의 재시도로 처리될 위험이 있다. 하나의 AC에 세 조건이 섞여 있어 테스트를 나눠 쓰기도 어렵다.
  - 수정안: AC6을 세 개로 나눈다.
    - 6a: `/report` 404 `DETAIL_ANALYSIS_REPORT_NOT_FOUND`이면 `getReportStatusMessage(status)`를 보인다. 원본 `report`가 있어도 같다(경쟁 상태는 `/report` 기준). 이때 `/transcript`는 호출하지 않는다.
    - 6b: 원본 또는 `/report`가 실패하면 기존 분기를 그대로 쓴다. 401/재발급 실패는 로그인, 403은 권한 문구, 그 밖의 404는 `리포트를 찾을 수 없어요.`, 나머지는 `리포트를 불러오지 못했어요.`+`다시 시도`(재시도 시 두 호출 모두 다시 요청)이다.
    - 6c: `/transcript`가 실패하면 대화상자 안에서만 오류 문구와 `다시 시도`를 보이고 점수는 유지한다. 401/재발급 실패는 로그인으로 이동한다.
- [ ] **목록에서 sessions 시드를 없애면 생기는 회귀가 AC·검증에 드러나 있지 않다.** 지금은 카드의 `sessions`를 상세 회차 선택기에 시드해서 상세 진입 시 `/interviews`를 다시 부르지 않는다. 바뀐 뒤에는 상세에서 반드시 `/interviews`를 호출한다. `e2e/report-session.spec.ts` 첫 테스트(31행 `failSessions` 503 라우트, 73행 `sessionsApi` 1회 단언)는 이 시드를 전제로 해서, 계획대로 바꾸면 회차 선택기 대신 `면접 회차 조회에 실패했어요.`가 나온다.
  - 수정안: 영향 파일의 e2e를 패턴이 아니라 실제 파일명(`e2e/report-session.spec.ts`)으로 적고, "첫 테스트의 sessions 실패 라우트와 호출 횟수 단언을 새 흐름(목록 1회 `/api/interview-reports`, 상세 `/interviews` 1회)에 맞게 다시 쓴다"를 명시한다. AC2의 Then에 "상세의 회차 선택기는 `/interviews`로 조회한 모든 회차를 보인다"를 덧붙이면 테스트 기준이 분명해진다.

## 빠진 영향 파일(실제 코드 확인)

- `src/pages/reports/_storybook/fixtures.ts`: `PostingReport`/`ReportSessionSummary`로 `sampleReports`를 만든다. 타입을 바꾸면 깨진다.
- `src/pages/reports/page.stories.tsx`: `2회 진행`(`sessions.length`), `onOpenReport(sampleReports[0])`를 단언한다.
- `src/pages/reports/detail/summary.stories.tsx`: `ReportSessionView`에 `detail.report`만 넘기고 점수 패널의 `77`·`전략적 수호자`·`미제공` 3개를 단언한다. 새 `/report` props가 필요하다.
- `src/pages/reports/detail/skill-fit-panel.stories.tsx`, `src/pages/reports/detail/culture-fit-panel.stories.tsx`: `ReportAnalysisPanelProps`(`report`)를 쓰고 인용문 2개, 빈 근거, Empty/Incomplete를 단언한다. 문서의 "상세 패널 stories"를 실제 파일명으로 바꿔 적는다.
- `src/lib/__tests__/reports-api.test.ts`: `loadPostingReports` 테스트 3건을 제거하고 `loadReportSummaries` 테스트로 바꿔야 한다.
- `src/lib/__tests__/report-analysis.test.ts`: `getCultureFitStyle` 테스트(좌표 4건, 비정상 좌표)와 `getSkillFitScore` 테스트가 이 파일에 함께 있다. `report-culture-style.test.ts`는 따로 없으므로 `report-culture-style.ts`를 제거할 때 이 파일을 수정해야 한다.
- `src/lib/__tests__/report-detail-api.test.ts`: 문서에는 "관련"으로만 적혀 있다. 원본·`/report` 병렬 조회 위치에 따라 수정이 필요하다.
- `src/mocks/fixtures/report-analysis.ts`, `src/mocks/fixtures/report-postings.ts`: 문서의 `report-*.ts` 패턴이 가리키는 실제 파일이다. 가공 응답·transcript fixture를 여기에 추가할지 새 파일로 둘지 적는다.
- (변경 불필요, 참고) `src/mocks/handlers/home.ts`: `/api/job-postings/:id/interviews` mock이 있고 맨 끝에 `*/api/*` 501 catch-all이 있다. `browser.ts`에서 `reportDetailHandlers`가 먼저 등록되므로 새 핸들러를 `report-detail.ts`에 두는 계획은 문제없다.
- (확인 불가) `e2e/mocks/report-api.ts`(`mockReportApis`)를 쓰는 spec 파일명은 디렉터리를 볼 수 없어 찾지 못했다. 이름을 추측해 확인한 파일은 모두 없었다. 이 spec도 `/api/job-postings` + `/interviews` 2단계 호출을 전제로 하니 실제 파일명을 영향 파일에 적어야 한다.

## Minor

- [ ] `/transcript`를 "스킬핏 탭이 열릴 때 `useApiResource`로 한 번 조회(탭 왕복 시 재사용)"한다고 했지만, `session-view.tsx`의 `Tabs.Content key={tab}`가 탭마다 패널을 다시 마운트한다. 그래서 패널 안에서 `useApiResource`를 쓰면 탭을 다시 열 때마다 재요청한다. 리소스를 `Tabs.Content` 바깥(예: `SelectedSession`/`ReportSessionView`)에 두거나 `posting-resources.ts`의 `reuseResult`처럼 감싼다고 적는다.
- [ ] `/transcript` 로딩 중 대화상자에 보일 문구(예: `근거를 불러오고 있어요.`)가 없다.
- [ ] 스킬핏 탭의 `empty` 판정 기준이 없다. 지금은 원본 `criteria_summary`로 판정한다. `/report`로 바꾼 뒤 `competencies` 빈 배열 + `level` null일 때 `이 회차의 스킬핏 분석이 없습니다.`를 보일지 정한다.
- [ ] 컬처핏 탭의 빈 상태 판정(`이 회차의 컬처핏 분석이 없습니다.`)을 `/report` 기준으로 무엇으로 할지 정하지 않았다(예: `culturefit_style` null + `axes` 퍼센트 모두 없음).
- [ ] 매핑 표 `스킬핏 점수`의 비고 "척도 다를 수 있음"이 모호하다. "정수 그대로 표시(20~100), null→미제공"으로 확정한다.
- [ ] `technical_accuracy.description`이 null일 때 보일 문구(기존 `평가 사유 미제공`)를 적는다.
- [ ] AC3이 한 Then에 값 9종을 나열한다. 읽기 전용이라 허용할 수 있지만, 스킬핏(점수·역량·기술 정확성·skill_tags)과 컬처핏(스타일·상위 2축·4축·하위 가치)으로 나누면 테스트를 1:1로 대응시키기 쉽다.
- [ ] mock `/api/interview-reports`는 `reportPostingFixtures`에서 `REPORT_COMPLETED` 세션만 세어 만들어야 한다. 모래소프트 프론트엔드처럼 최신 세션이 `FINISHED`인 공고가 AC2(`latest_interview_session_id` = 리포트 있는 최신 세션)를 검증하는 좋은 사례이므로 fixture 설명에 남긴다.
