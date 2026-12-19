# #254 홈 화면 공고 목록 API 연동

US: 구직자로서 홈에서 내가 등록한 공고를 바로 보고 싶다. 서버에 없는 임시 API 때문에 홈과 리포트 헤더에서 요청이 실패하면 안 되기 때문이다.

선행: #247(`GET /api/job-postings` 연동, 머지됨).

## AC

1. Given 등록한 공고가 있다 / When 홈을 연다 / Then `GET /api/job-postings` 한 번으로 `준비 중인 지원 공고`에 앞의 3개를 회사명·포지션명으로 보이고, `전체 보기 (N)`의 N은 전체 공고 수다. `이어서 준비하기`는 해당 공고 상세로 이동한다.
2. Given 등록한 공고가 없다 / When 홈을 연다 / Then `아직 준비 중인 지원 공고가 없어요.`와 `공고 등록` 버튼을 보인다.
3. Given 공고 목록 조회가 실패한다 / When 응답을 받는다 / Then 섹션에 `지원 공고 정보를 불러오지 못했어요.`와 `다시 시도`를 보이고, 누르면 다시 조회한다. 다른 섹션(이력서·포인트)은 영향받지 않는다.
4. Given 홈 또는 리포트 화면(목록 `/reports`·상세 `/reports/:id`, 헤더 포인트가 보이는 너비) / When 화면을 연다 / Then 포인트 API를 호출하지 않는다. 홈 헤더·리포트 헤더는 `포인트 준비 중`, 홈 포인트 카드는 `포인트 기능을 준비 중이에요.`를 보인다.
5. Given 로그인한 회원 / When 홈과 리포트 화면(목록·상세)을 연다 / Then `/api/home/*` 요청이 없고, 실패(4xx/5xx·501) 응답이 없다. 홈 이력서의 `GET /api/resumes/master`는 실서버에 있으므로 이 검증에 포함한다.

## API 연동

| 용도      | 메서드·경로             | 요청 | 응답 `data`                                                          |
| --------- | ----------------------- | ---- | -------------------------------------------------------------------- |
| 공고 목록 | `GET /api/job-postings` | -    | `[{ postingPublicId, companyName, positionName, description, url }]` |

- 정렬: 서버가 최근 등록순(`jobPostingId desc`)으로 준다. 클라이언트는 순서를 바꾸지 않는다.

- 근거: `https://api.weiverai.com/v3/api-docs`의 `ApplicantJobPostingResponseDTO`. 페이지네이션·정렬 파라미터 없음, 전체 배열 반환.
- 기존 어댑터 `loadJobPostings()`(`src/lib/job-posting-api.ts`)를 그대로 쓴다. 401은 `apiRequest` 재발급 흐름.
- 제거: `GET /api/home/postings`, `GET /api/home/points`(둘 다 Swagger에 없음, "home"·"point" 경로 자체가 없음).
- 홈 이력서 섹션의 `GET /api/resumes/master`는 실서버에 있으므로 코드는 그대로 두고 AC5 검증에만 포함한다.

### 기존 `/api/home/postings`와의 차이

| 값                                              | 기존 (`HomeJobPosting`)       | `GET /api/job-postings`  | 처리                                         |
| ----------------------------------------------- | ----------------------------- | ------------------------ | -------------------------------------------- |
| `id`, `companyName`, `positionName`             | 있음                          | 있음 (`postingPublicId`) | 그대로 매핑                                  |
| `total`                                         | 서버 계산                     | 없음                     | 배열 길이로 계산                             |
| 상위 3개                                        | 서버가 자름                   | 전체 반환                | 클라이언트에서 `slice(0, 3)`, 서버 순서 유지 |
| `documents` (이력서·자기소개서·포트폴리오 상태) | 있음 (`n/m 준비 완료`)        | 없음                     | 카드에서 `지원서류` 행 생략                  |
| `interviewCount`                                | 있음 (`AI 모의면접 N회 진행`) | 없음                     | 카드에서 `AI 모의면접` 행 생략               |

- 서류 상태·면접 횟수는 공고별 추가 호출(`.../essay`, `.../interviews`) 없이는 알 수 없다. 홈에서 공고 수만큼 요청이 늘어나므로 **표시를 생략**한다. 상세 화면에서 확인 가능.

## 설계 요점

- `src/lib/home-api.ts`: `HOME_POINTS_API_PATH`·`HOME_POSTINGS_API_PATH`·`loadHomePoints` 삭제. `loadJobPostings` 결과를 `HomePostings`(`{ total, postings }`)로 바꾸는 순수 함수 `toHomePostings`를 두고, `loadHomePostings`는 `toHomePostings(await loadJobPostings(signal))`로 다시 정의한다(`useApiResource`에 넘길 안정된 함수).
- `HomeJobPosting`에서 `documents`·`interviewCount`를 **삭제**한다(`JobPostingSummary`와 같음). `HomeJobPostingCard`는 행 없이 회사·포지션·이동 버튼만 그린다. 공용 `components/common/job-posting-card.tsx`의 `interviewCount`는 선택값으로 바꾸고(리포트는 계속 넘김), 없으면 `AI 모의면접` 행을 생략한다. 행이 0개면 `<dl>` 자체를 렌더하지 않는다.
- 포인트: `useApiResource(loadHomePoints)` 대신 고정 `{ status: 'unavailable' }`를 넘긴다. `HeaderPoints`·`PointsSummary`·`HomeSectionFeedback`에 `unavailable` 표시가 이미 있으므로 UI 컴포넌트는 그대로. `onRetryPoints`는 넘기지 않는다.
- 리포트 헤더: `src/pages/reports/route.tsx`의 `ConnectedHeaderPoints`가 API 대신 `unavailable`을 렌더한다. 뷰포트 조건(`min-width: 40rem`)은 유지.
- mock 정리: `src/mocks/handlers/home.ts`의 `/api/home/points`·`/api/home/postings` 핸들러 삭제(미사용 import 정리). `e2e/mocks/home-api.ts`는 `/api/home/*` route를 지우고, 홈만 여는 spec(인증·가입·홈 흐름)이 실서버로 나가지 않도록 `GET **/api/job-postings` 빈 배열을 기본값으로 둔다. `mockJobPostingApis`를 나중에 등록하는 spec은 그 route가 우선한다.
- 개발 MSW 홈: 홈과 지원 준비 목록이 같은 `GET /api/job-postings`를 쓰므로 요청만으로 홈을 구분할 수 없다. 홈만 `registeredJobPostings()`로 돌리면 `전체 보기 (N)`과 지원 준비 목록의 개수가 어긋나고, 목록 API에서 리포트 fixture를 빼면 개발 리포트 화면이 비게 된다. 그래서 개발 MSW는 실서버 계약대로 하나의 목록(`allJobPostings()`, 직접 등록한 공고가 앞)을 쓰고, 홈에도 리포트 fixture 공고가 보이는 것을 허용한다. `e2e/home-api.mock.spec.ts`는 이에 맞게 고친다.
- 스토리: 홈 스토리 fixture(`src/pages/home/_storybook/fixtures`)와 `2/3 준비 완료` 등 서류 행 검증을 새 카드 형태로 고친다. 포인트 `ready` 스토리는 컴포넌트 스토리로 남겨도 된다(UI는 유지).

## 영향 파일

grep(`home/points|home/postings|api/home|loadHomePoints|loadHomePostings|HOME_POINTS|HOME_POSTINGS|interviewCount|HomeJobPosting`)으로 찾은 전체 사용처. 각 파일을 확인해 필요한 것만 고친다.

- 수정: `src/lib/home-api.ts`, `src/pages/home/page.tsx`, `src/pages/home/_types/home.ts`, `src/pages/home/_components/home-job-posting-card.tsx`, `src/components/common/job-posting-card.tsx`, `src/pages/reports/route.tsx`(`src/main.tsx`의 `ReportHeaderPoints` 사용은 그대로), `src/pages/reports/page.tsx`(`interviewCount` 계속 전달, 변경 없음 예상)
- 홈 UI 확인: `src/pages/home/home-view.tsx`, `_components/points-summary.tsx`(`unavailable` 표시 재사용, 변경 없음 예상)
- 스토리·fixture: `src/pages/home/home-view.stories.tsx`(서류·면접 행 검증 제거, `LongContent`의 `interviewCount` 제거), `src/pages/home/_storybook/fixtures.ts`, `src/pages/home/_components/home-job-posting-card.test.tsx`, `src/pages/reports/page.stories.tsx`(헤더 포인트 `unavailable`)
- 개발 mock: `src/mocks/handlers/home.ts`
- e2e mock: `e2e/mocks/home-api.ts`, `e2e/mocks/report-api.ts`(59행 제외 목록의 `/api/home/*` 삭제 → 회귀 시 요청이 기록되게), `e2e/mocks/report-session.ts`(`/api/home/points` 응답 삭제, `/api/resumes/master` 추가)
- e2e spec: `e2e/preparation.spec.ts`
  - 138행 리포트 헤더 포인트 → 넓은 화면에서 `포인트 준비 중`, `/api/home/*` 호출 0회
  - 314행 홈 공고 → `/api/job-postings` 기준 카드 3개·`전체 보기 (N)`·상세 이동
  - 709행 세션 만료 → 401 유도 대상을 `/api/home/points`에서 리포트 진입 시 호출되는 `/api/job-postings`로 변경
- e2e spec(보조): `e2e/home-flow.spec.ts`(`300P` → `포인트 기능을 준비 중이에요.`), `e2e/home-api.mock.spec.ts`(`/api/home/*` 기대 → `/api/job-postings`), `e2e/auth/kakao-auth.spec.ts`(`/api/home/` fallback → `/api/job-postings`), `e2e/auth/personal-auth.spec.ts`·`e2e/signup/individual-signup.spec.ts`(`mockHomeApis` 사용, 변경 없음 예상)
- 신규: `src/lib/home-api.test.ts`(`toHomePostings`), AC5 e2e(`e2e/report-session.spec.ts`: 홈·리포트 목록·상세에서 `/api/home/*` 0건, 4xx/5xx 0건)

## 검증

`pnpm typecheck`, `pnpm test`, `pnpm test:storybook`, `pnpm test:e2e`, `pnpm test:e2e:mock`, `pnpm build`, `pnpm lint:check`

- e2e: 홈·리포트 목록·리포트 상세 진입 시 `/api/home/` 요청 0건, 응답 status ≥ 400 0건을 확인하는 검증 추가(AC5).

## 향후 고려사항

- 서버가 목록에 서류 상태·면접 횟수 요약을 주거나 홈 요약 API를 Swagger에 추가하면 카드 행 복원.
- 정렬은 최근 등록순으로 확인됨. 최근 수정순 노출이 필요하면 백엔드 협의.
- 공고가 많아지면 전체 배열을 받아 3개만 쓰는 비용. 페이지네이션·`limit` 파라미터는 백엔드 협의.
- 포인트 API가 생기면 `unavailable` 대신 연동(`HeaderPoints`·`PointsSummary` UI 재사용).
