# #247 지원 공고 목록·등록·상세 API 연동

US: 구직자로서 등록한 공고를 새로고침하거나 다른 기기에서도 보고 싶다. 공고를 기준으로 서류와 면접을 준비하기 때문이다.

## AC

1. Given 내 공고가 있다 / When 목록을 연다 / Then 로딩 후 서버 순서(최근순)로 보인다. 없으면 빈 안내.
2. Given 목록·상세 조회가 실패한다 / When `다시 시도`를 누른다 / Then 다시 요청해 화면을 표시한다.
3. Given 필수값을 입력했다(회사명·포지션명 255자 이하) / When 등록한다 / Then 한 번 전송하고 새 상세로 이동한다.
4. Given 등록이 실패한다 / When 등록한다 / Then 입력값을 유지하고 실패 문구를 보인다.
5. Given 내 공고 ID / When 상세를 열거나 새로고침한다 / Then 사이드바 목록과 상세가 보인다. URL이 없으면 원문 링크를 숨긴다.
6. Given 없거나 남의 공고 ID / When 상세·서류·마스터본(`?postingId`)·면접 준비를 연다 / Then 로딩 뒤 `공고를 찾을 수 없어요.`
7. Given 서류·마스터본·면접 준비 화면의 공고 조회가 404 외 오류 / When 화면을 연다 / Then 오류와 `다시 시도`를 보인다.
8. Given 상세 화면 / When 버튼을 본다 / Then 수정·삭제는 비활성이고 `준비 중` 문구가 화면에 보인다.
9. Given 수정 주소를 직접 연다 / When 진입한다 / Then 상세로 이동한다.
10. Given 재발급이 401·403으로 실패한다 / When 지원 준비를 연다 / Then 로그인으로 이동한다.

## API 연동

| 용도          | 메서드·경로                               | 요청                                                    | 응답                                                                        |
| ------------- | ----------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------- |
| 목록·사이드바 | `GET /api/job-postings`                   | -                                                       | `postingPublicId`, `companyName`, `positionName`, `description`, `url` 배열 |
| 상세          | `GET /api/job-postings/{postingPublicId}` | -                                                       | 위와 같은 항목, 404 `JOB_POSTING_NOT_FOUND`                                 |
| 등록          | `POST /api/job-postings`                  | `companyName`_, `positionName`_, `description`\*, `url` | `postingPublicId`                                                           |

변환: `id`↔`postingPublicId`, `content`↔`description`, `sourceUrl`↔`url` (빈 값은 생략, 응답에 없으면 빈 문자열)

## 영향 파일

- 신규 `src/lib/job-posting-api.ts`
- `src/pages/preparation/routes.tsx`, `resume/master-resume-route.tsx`, `interview/preparation/page.tsx`, `schemas/job-posting.ts`
- `src/store/preparation-store.ts`: 공고 데이터와 `saveResume`의 공고 존재 검사 제거
- mock·테스트: `mocks/handlers/{home,report-detail}.ts`, `preparation-store.test.ts`, `auth-token.test.ts`, `e2e/{preparation,interview-preparation}.spec.ts`

검증: `pnpm lint:check`, `pnpm typecheck`, `pnpm test`, `pnpm build`

범위 밖: 공고 수정·삭제, 홈 카드(#254), 면접 이력(#252), 브라우저에만 저장된 기존 공고 이전
