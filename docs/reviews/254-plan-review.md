# US 리뷰 — #254 Round 1

대상: `docs/plans/254-home-postings-api.md` (단독 검토 1회, 다자토론 생략)

## 판정: 재작성 필요 (Major 1건. 영향 파일·e2e 수정 계획을 몇 줄 보완하면 되는 수준)

US는 사용자 유형("구직자")을 밝히고 있다. AC 5개 모두 Given/When/Then을 갖췄다. 이슈 범위(홈 공고 섹션 → `GET /api/job-postings`, 홈·리포트 헤더 포인트 호출 제거와 `준비 중` 표시, "홈과 리포트 헤더에 실패하는 요청이 없다")는 AC1~5가 빠짐없이 다룬다. 범위를 넘는 AC도 없다.
문서가 가리키는 코드(`home-api.ts`, `home/page.tsx`, `_types/home.ts`, `home-job-posting-card.tsx`, `components/common/job-posting-card.tsx`, `reports/route.tsx`, `mocks/handlers/home.ts`, `e2e/mocks/home-api.ts`, `home-view.stories.tsx`, `_storybook/fixtures.ts`, `loadJobPostings`)는 모두 존재하고 설명과도 맞다. AC 문구(`지원 공고 정보를 불러오지 못했어요.`, `다시 시도`, `포인트 준비 중`, `포인트 기능을 준비 중이에요.`)는 기존 `HomeSectionFeedback`·`HeaderPoints`의 출력과 일치한다.

검토 방법: 이 검토 환경에는 셸(rg/grep)이 없었다. 그래서 import를 따라가며 파일을 직접 읽어 사용처를 확인했다. 디렉터리 목록을 볼 수 없으므로 `*.mock.spec.ts`처럼 이름을 모르는 파일은 확인하지 못했을 수 있다. 구현 전에 문서 51행의 `rg`를 한 번 실행해야 한다.

## Critical

- 없음

## Major

- [ ] **수정이 필요한 e2e spec과 mock이 영향 파일에서 빠져 있다. 그중 하나는 테스트를 새로 설계해야 한다.**
  - `e2e/preparation.spec.ts`(`mockHomeApis`를 쓰는 spec)에 이 이슈로 깨지는 테스트가 3개 있다.
    1. 138행 `리포트 헤더에 포인트가 표시되는 너비에서만 잔액을 조회한다`: `/api/home/points` 호출 1회와 `보유 포인트 300P`를 검증한다. AC4와 정반대이므로, 넓은 화면에서 `포인트 준비 중`을 보이고 호출이 0회인지 확인하는 테스트로 바꿔야 한다.
    2. 314행 `홈에서 지원서류와 면접 횟수를 확인하고…`: `/api/home/postings`를 mock하고 `2/3 준비 완료`, `2회 진행`, `등록된 서류 없음`을 검증한다. AC1에 맞게 `/api/job-postings` 기반으로 다시 써야 한다(카드 3개 제한, `전체 보기 (N)`, 이동).
    3. 709행 `지원준비에서 리포트를 열 때 서버 세션이 만료되면 로그인으로 이동한다`: `/api/home/points`의 401을 로그인 이동의 계기로 쓴다. 포인트 호출이 없어지면 401이 나지 않아 테스트가 실패한다. 리포트 진입 때 호출되는 `**/api/job-postings`(또는 `/interviews`)가 401을 주도록 바꿔야 한다.
  - `e2e/mocks/report-api.ts` 59행의 제외 목록에 `'/api/home/points'`, `'/api/home/postings'`가 하드코딩되어 있다. 정리 대상이다. 그대로 두면, 나중에 `/api/home/*` 요청이 다시 생겨도 `requests`에 기록되지 않아 회귀를 잡지 못한다.
  - 수정안: 영향 파일의 "테스트·mock"에 `e2e/preparation.spec.ts`(위 3개 테스트와 바꿀 방향)와 `e2e/mocks/report-api.ts`를 적는다. AC5 검증 e2e를 이 spec에 추가한다는 것도 적는다.

## 빠진 영향 파일

- `e2e/preparation.spec.ts`: 138행·314행·709행의 3개 테스트. 문서에는 "+이를 쓰는 e2e spec"으로만 적혀 있다.
- `e2e/mocks/report-api.ts`: 59행 제외 목록.
- (선택) `src/pages/reports/page.stories.tsx`: decorator에서 `HeaderPoints`를 `ready 300`으로 렌더한다. 동작에는 영향이 없지만, 실제 화면과 맞추려면 `unavailable`로 바꾼다. 문서의 "리포트 헤더 스토리(있으면)"가 이 파일이다.
- 확인 못 함: `*.mock.spec.ts`(MSW 기반) 중 홈 공고나 포인트를 검증하는 파일이 있는지.

## 공용 `JobPostingCard` 영향

- 사용처는 `src/pages/home/_components/home-job-posting-card.tsx`와 `src/pages/reports/page.tsx` 두 곳이다. 리포트는 늘 `interviewCount={report.sessions.length}`를 넘기므로 선택값으로 바꿔도 표시가 그대로다(`reports/page.stories.tsx`·e2e의 `N회 진행` 검증 유지).
- 지원 준비 목록(`src/pages/preparation/list/page.tsx`)은 별도 컴포넌트 `src/pages/preparation/_components/job-posting-card.tsx`를 쓴다. 따라서 영향이 없다.
- 주의: 홈 카드에서 두 행을 모두 생략하면 `rows`가 빈 배열이 된다. 이때 회색 `<dl>` 박스가 빈 채로 렌더된다. 설계에 "행이 없으면 `<dl>`을 렌더하지 않는다"를 한 줄 넣어야 한다(아래 Minor).

## Minor

- [ ] `JobPostingCard`의 행이 0개일 때 빈 `<dl>`(배경·패딩)이 남는다. `rows.length === 0`이면 `dl`을 생략한다고 적는다.
- [ ] `HomeJobPosting`의 `documents`·`interviewCount`를 "빼거나 선택값"으로 열어 두었다. 서버에 값이 없으므로 빼는 쪽으로 정하면 카드 분기가 사라져 더 단순하다.
- [ ] `e2e/mocks/home-api.ts`에 `**/api/job-postings`를 추가할 필요는 없다. 쓰는 쪽(`mockMember`)이 이미 `mockJobPostingApis`를 나중에 등록해서 그 route가 우선한다. 두 route만 지우면 된다.
- [ ] AC4·AC5의 "리포트 화면"에 상세(`/reports/:id`)도 포함된다는 점을 적는다. `ReportHeaderPoints`는 레이아웃에 있어 목록과 상세 모두에 보인다.
- [ ] AC5 "실패 응답이 없다"는 범위 밖으로 둔 `GET /api/resumes/master`까지 포함한다. 이 경로가 실제 서버에 있는지 확인하거나, AC5를 "이 이슈가 다루는 요청" 기준으로 좁힌다.
- [ ] 개발 MSW의 `/api/job-postings`는 `allJobPostings()`(직접 등록한 공고 + 리포트 fixture)를 돌려준다. 그래서 dev mock 홈에 예시 리포트 공고가 함께 보인다. 기존 홈 mock은 `registeredJobPostings()`만 썼다. 의도한 변화인지 한 줄 적는다.
- [ ] 검증 목록에 `pnpm test:e2e:mock`(MSW 핸들러 변경분 확인)을 추가하면 좋다.
- [ ] 홈 스토리의 `Failed`·`ZeroPoints`·`LongContent`는 포인트 `ready`·`error`를 그대로 쓴다. 남겨도 된다는 문서 판단과 맞으나, `LongContent`의 `interviewCount: 1234`는 타입에서 빼면 함께 지워야 한다.
