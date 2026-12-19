# 코드 리뷰 — #254 Round 1

대상: `git diff`와 추적되지 않은 신규 파일(`src/lib/__tests__/home-api.test.ts`). 기준: `docs/plans/254-home-postings-api.md`(AC1~5), `docs/reviews/254-plan-review.md`. 단독 검토 1회, 다자토론 없음.

검증 실행: `pnpm typecheck` 통과, `pnpm test` 통과(62 files / 559 tests), `pnpm lint:check` 통과. e2e는 실행하지 않았고 코드만 읽어 검토했다.

## 판정: PASS

## AC 대조

- AC1: `toHomePostings`가 서버 순서를 그대로 두고 `slice(0, 3)`, `total = length`를 계산하며 `id·companyName·positionName`만 남긴다. 단위 테스트와 e2e(`preparation.spec.ts` 4개 → 카드 3개, `전체 보기 (4)`, `/api/job-postings` 1회, 상세 이동)로 검증한다.
- AC2·AC3: 신규 e2e가 빈 안내와 `공고 등록` 이동, 500 응답 후 alert, 이력서·포인트 섹션 유지, `다시 시도` 재조회(reads 2회)를 확인한다.
- AC4: `home/page.tsx`는 `UNAVAILABLE_POINTS` 상수를 넘기고 `onRetryPoints`를 넘기지 않는다. `reports/route.tsx`의 `ConnectedHeaderPoints`와 `loadHomePoints` import가 삭제됐다. 레이아웃 컴포넌트라 리포트 목록과 상세에 모두 적용된다. 뷰포트 조건은 유지된다.
- AC5: `grep -rn "api/home" src e2e` 결과 남은 것은 "0건이어야 한다"는 assertion 4곳뿐이다. 코드와 mock 핸들러에는 남아 있지 않다. `report-session.ts`의 catch-all은 등록되지 않은 경로에 404를 준다. 그래서 회귀가 생기면 `failures`에 잡힌다. `report-api.ts`의 제외 목록에서도 빠졌으므로 `requests`에 기록된다.

## 중점 확인 결과

- 공용 `JobPostingCard`: 리포트(`reports/page.tsx:91`)는 늘 `interviewCount={report.sessions.length}`(number)를 넘긴다. 그래서 행 구성과 `<dl>` 렌더는 이전과 같다. 지원 준비 목록은 다른 컴포넌트를 쓰므로 영향이 없다.
- e2e 의도 유지
  - 401 테스트: 401을 받는 요청이 포인트(부수 요청)에서 리포트 진입의 본 데이터 요청(`/api/job-postings`)으로 바뀌었다. 나중에 등록한 route가 우선하므로 401이 확실히 난다. 검증이 약해지지 않았고, 오히려 실제 흐름에 가깝다.
  - kakao-auth: `mockHomeApis`가 beforeEach에서 먼저 등록된다. 그래서 `fallback()`은 빈 배열 route로 이어진다. 이 fallback이 없으면 인증 헤더 assertion이 공고 요청에서 실패하므로 꼭 필요한 예외다.
  - report-session mock: `/api/home/points`가 빠지고 홈에 필요한 `/api/resumes/master`가 들어갔다. 이제 회귀가 404로 드러난다.
  - home-api.mock.spec: `/api/home/*` 0건 검증과 2xx 외 응답 0건 검증이 추가돼 이전보다 강해졌다.
- 개발 MSW에서 홈에 리포트 fixture 공고가 섞이는 것을 허용한 결정은 타당하다. 실서버는 목록이 하나이고, 이렇게 해야 홈의 `전체 보기 (N)`과 지원 준비 목록의 개수가 맞는다. fixture를 빼면 개발 리포트 화면이 비게 된다. 대가는 아래 Minor의 하드코딩 숫자다.
- 죽은 코드: `getPostingDocuments`, `toCoverLetterDocumentStatus` import가 정리됐다. `registeredJobPostings`, `essayOf`, `CoverLetterStatus`는 다른 핸들러에서 계속 쓴다. `ApplicationDocument`, `HomePoints`도 다른 곳에서 쓰이고 있다. 쓰이지 않는 export나 prop은 발견하지 못했다.

## Critical

- 없음

## Major

- 없음

## Minor

- e2e/home-api.mock.spec.ts:22,40,54 — `전체 보기 (4)`/`(5)`가 리포트 fixture 개수(4)에 묶여 있다. fixture를 추가하면 깨진다. `reportPostingFixtures.length`로 계산하거나 주석에 의존 관계를 적는 것을 권한다.
- src/lib/home-api.ts:60 — `loadHomePostings`의 명시적 반환 타입 `Promise<HomePostings>`가 빠졌다. 추론 결과는 같지만, 어댑터 계약을 보이도록 다시 적는 것을 권한다.
- src/lib/home-api.ts:8 — 주석 "#202 화면 연동 계약…"은 이제 이력서 API에만 해당한다. 공고는 `job-posting-api` 어댑터를 쓴다는 점이 드러나게 다듬으면 좋다.
- src/pages/home/\_types/home.ts:23 — `HomeJobPosting = JobPostingSummary`는 단순 별칭이다. 유지해도 되지만, 서버가 요약 필드를 주기 전까지는 `JobPostingSummary`를 직접 써도 된다.
- src/pages/home/home-view.stories.tsx:194 — `PointsNotConnected`는 기존 `Unavailable`과 포인트 검증이 일부 겹친다. 실제 홈 구성(포인트만 unavailable)을 대표하므로 유지해도 된다.
- src/pages/home/\_components/home-job-posting-card.test.tsx:27 — rerender에 같은 `posting`을 쓴다. 테스트 목적(onContinue가 없으면 비활성)은 충족하므로 문제는 없다.
