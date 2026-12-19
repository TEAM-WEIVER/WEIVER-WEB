# #262 지원 공고 수정 API 연동

## User Story

US: 구직자로서 등록한 지원 공고의 회사명·포지션명·URL·본문을 고치고 싶다. 잘못 입력했거나 공고가 바뀌어도 다시 등록하지 않고 같은 공고에서 서류와 면접 준비를 이어가야 하기 때문이다.

## Acceptance Criteria

### AC1. 상세에서 수정 화면 진입

- Given: 내 공고 상세(`/preparation/:postingId`)가 열려 있다
- When: `수정` 버튼을 누른다
- Then: `/preparation/:postingId/edit`로 이동하고, 공고 조회 후 등록 폼과 같은 폼이 `수정` 모드(제목 `지원 공고 수정`, 뒤로 버튼 `공고 상세`, 버튼 `변경사항 저장`, `취소`)로 보이며 회사명·포지션명·URL·본문에 현재 값이 채워져 있다.
- 참고(상세 상태): 상세의 `수정`은 활성, `삭제`는 계속 비활성(`title="준비 중"`)이고 안내 문구는 `삭제는 준비 중이에요.`로 바뀐다.

### AC2. 바뀐 항목만 저장하고 상세로 복귀

- Given: 수정 화면에서 일부 항목을 바꿨다(필수값 입력, 회사명·포지션명 255자 이하)
- When: `변경사항 저장`을 누른다
- Then: 바뀐 항목만 담아 `PATCH /api/job-postings/{postingPublicId}`를 한 번 보낸다(`content`→`description`, `sourceUrl`→`url`). 성공하면 상세로 이동하고 상세와 사이드바에 바뀐 내용이 보인다.

### AC3. URL을 비우면 삭제

- Given: URL이 있던 공고의 수정 화면이다
- When: URL 칸을 비우고 저장한다
- Then: 요청 본문에 `url: null`을 보내고, 성공 후 상세에서 원문 링크가 사라진다.

### AC4. 바뀐 항목이 없으면 요청하지 않음

- Given: 수정 화면에서 아무것도 바꾸지 않았다(앞뒤 공백만 바뀐 경우 포함)
- When: `변경사항 저장`을 누른다
- Then: API를 호출하지 않고 상세로 이동한다.

### AC5. 필수 입력 누락

- Given: 회사명·포지션명·본문 중 하나를 비웠거나 URL 형식이 잘못됐다
- When: 저장한다
- Then: 요청을 보내지 않고 등록 폼과 같은 필드 오류 문구를 보인다.

### AC6. 저장 실패 시 입력 유지

- Given: 수정 API가 실패한다(400 `VALIDATION_FAILED`, 404 `JOB_POSTING_NOT_FOUND`, 5xx, 네트워크 오류)
- When: 저장한다
- Then: 화면에 머물며 입력값을 유지하고 `변경사항을 저장하지 못했어요. 입력한 내용을 확인하고 다시 시도해주세요.`를 `role="alert"`로 보인다. 저장 중에는 입력과 버튼이 비활성이라 중복 전송되지 않는다.

### AC7. 수정 화면 진입 시 공고 조회 실패

- Given: 수정 주소의 공고가 없거나 남의 공고(404)이거나, 조회가 그 외 오류로 실패한다
- When: `/preparation/:postingId/edit`를 연다
- Then: 404면 `공고를 찾을 수 없어요.`와 목록 링크를, 그 외 오류면 오류 안내와 `다시 시도`를 보인다. 폼은 보이지 않는다.

### AC8. 취소

- Given: 수정 화면이다
- When: `취소` 또는 뒤로 버튼을 누른다
- Then: 요청 없이 공고 상세로 돌아간다.

> 인증 만료(재발급 401·403)는 기존 `api-client` 공통 동작(로그인 이동)을 따른다(#247 AC10).

## API 연동

| AC           | 메서드 | 엔드포인트                            | 요청                                                                                                                                                 | 응답                                                                                                 |
| ------------ | ------ | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| AC1, AC7     | GET    | `/api/job-postings/{postingPublicId}` | -                                                                                                                                                    | `postingPublicId`, `companyName`, `positionName`, `description`, `url` / 404 `JOB_POSTING_NOT_FOUND` |
| AC2~AC3, AC6 | PATCH  | `/api/job-postings/{postingPublicId}` | `ApplicantJobPostingUpdateRequestDTO` `{ companyName?(1~255자), positionName?(1~255자), description?(공백만 불가), url?: string \| null(URL 형식) }` | 200 `{ data: { postingPublicId, jdVersion } }`                                                       |
| AC2          | GET    | `/api/job-postings`                   | -                                                                                                                                                    | 사이드바 목록(상세 복귀 시 다시 조회)                                                                |

- PATCH 규칙(스펙 설명): 생략한 항목은 유지, `url: null`이면 삭제. 회사명·포지션명·본문이 바뀌면 서버가 JD 버전을 1 올린다. 응답의 `jdVersion`은 이번 범위에서 화면에 쓰지 않는다.
- 변경 판단: 폼 값과 조회한 공고 값을 **둘 다 trim한 뒤** 항목별로 비교한다(`trim(form) === trim(current)`). URL은 빈 문자열 ↔ 없음(`null`/생략)을 같게 본다.
- 에러 코드(서버 main 확인 완료): `{}`·공백만 있는 문자열·NUL 포함 값 → 400 `VALIDATION_FAILED`. `url: null`이면 삭제, 생략하면 유지. 없거나 남의 공고 → 404 `JOB_POSTING_NOT_FOUND`. 잠금·상태 충돌(409 등) 등 다른 제약 없음. 응답 `{ postingPublicId, jdVersion }`. 401·403은 공통 인증·인가 동작을 따른다.

## 컴포넌트 스펙

- 사용할 컴포넌트: 기존 `JobPostingForm`(`mode="edit"`, `initialValues`, `onCancel`, `key={posting.id}`), `BackButton`, `SectionHeading`, `PostingLoadState`, `Button`. 신규 shadcn/ui 컴포넌트 없음.
- 상태 관리: 전역 스토어 불필요. 수정 라우트에서 `useJobPosting(postingId)`로 조회, 저장 중 상태는 폼 내부(`isSaving`). 저장 응답 전에 화면을 벗어나면 이동시키지 않는다(`PreparationNewRoute`의 `mounted` 패턴).
- 접근성: 폼 오류는 기존 `role="alert"`·`aria-invalid`·`aria-describedby` 유지. 저장 중 `aria-busy`, `fieldset disabled`. 상세의 `삭제` 버튼은 `disabled` + `title="준비 중"` 유지. 수정 화면 `h1`은 `지원 공고 수정`.

## 영향 파일

- `src/lib/job-posting-api.ts`: `updateJobPosting(id, current, values)` 추가, 바뀐 항목만 담는 순수 함수 `toJobPostingUpdateBody(current, values)`(변경 없으면 `null`) 분리
- `src/lib/preparation-paths.ts`: `postingEditPath(postingId)` 추가
- `src/pages/preparation/routes.tsx`: `PreparationEditRoute`를 `Navigate`에서 실제 수정 화면으로 교체(로딩·오류·404 처리), `PreparationDetailRoute`에 `onEdit` 연결
- `src/pages/preparation/edit/page.tsx`: 수정 페이지(제목·뒤로 버튼 `공고 상세` + 기존 `JobPostingForm` edit 모드 재사용). 이미 있는 UI 페이지를 그대로 쓰고 라우트에서 연결한다. `new/page.tsx`는 일반화하지 않는다(결정, 변경 없음).
- `src/pages/preparation/detail/page.tsx`: 준비 중 문구를 `onDelete`만 없을 때 `삭제는 준비 중이에요.`로 분기
- Stories: 기존 `src/pages/preparation/edit/page.stories.tsx`에 AC5(회사명 누락)·AC8(취소·뒤로) play 보강, `detail/page.stories.tsx`(onEdit만 있고 onDelete 없는 스토리), `_components/job-posting-form.stories.tsx`(edit 모드 스토리가 없으면 추가)
- 유닛 테스트: 기존 `src/lib/__tests__/job-posting-api.test.ts`에 추가
- MSW: `src/mocks/handlers/home.ts`에 상세 `GET`과 `PATCH */api/job-postings/:postingPublicId` 추가(맨 끝 `http.all('*/api/*')` 501 catch-all보다 앞). `src/mocks/fixtures/job-postings.ts`에 `updateJobPosting` 추가 — 본문을 해당 공고에 병합(`url: null`이면 `url` 제거), 고정 fixture 공고도 sessionStorage 덮어쓰기로 수정 가능, 없는 ID는 404 `JOB_POSTING_NOT_FOUND`, `{}`·공백 문자열은 400 `VALIDATION_FAILED`
- e2e: `e2e/mocks/job-postings.ts`의 `**/api/job-postings/*` 라우트에 PATCH 처리 — 요청 본문을 `updated[]`에 기록하고 `postings` 배열의 해당 항목에 병합(`url: null`이면 `url` 제거), 없는 ID는 404 `JOB_POSTING_NOT_FOUND`. 실패 주입은 테스트에서 `page.route`로 덮어쓴다.
- 기존 e2e 영향(`e2e/preparation.spec.ts`)
  - `AC5·AC8 상세는 새로고침해도 보이고 ...`: 수정·삭제 단언 두 줄과 안내 문구만 바꾼다(`수정` 활성, `삭제는 준비 중이에요.`). 새로고침 유지·원문 링크 검증은 유지.
  - `AC9 수정 주소를 직접 열면 상세로 이동한다`: 새 AC1 케이스로 대체.
  - `없는 공고는 편집기나 마스터본으로 진입하지 않는다`: `/preparation/missing/edit`가 `MissingPosting`(h1)을 보이므로 유지 확인.

## 테스트 계획

유닛(`src/lib/__tests__/job-posting-api.test.ts`)

- `toJobPostingUpdateBody`: 회사명만 바뀜 → `{ companyName }`만 / 본문 변경 → `description` 키 / URL 비움 → `url: null` / URL 새로 입력·변경 → `url` 문자열 / 변경 없음(공백 차이 포함) → `null` / 조회 값에 앞뒤 공백이 있어도 trim 후 같으면 → `null`
- `updateJobPosting`: `PATCH /api/job-postings/{encoded id}`로 본문 전송, 변경 없으면 요청하지 않음

Storybook play

- edit 페이지: 초기값 표시, `변경사항 저장` 시 `onSubmit` 호출, reject 시 오류 문구·입력 유지
- edit 페이지 AC5: 회사명을 비우고 저장 → 필드 오류 문구, `onSubmit` 미호출
- edit 페이지 AC8: `취소` 클릭 → 취소 콜백 호출, `onSubmit` 미호출
- detail: `수정` 활성 + `삭제` 비활성 + `삭제는 준비 중이에요.`

e2e(`e2e/preparation.spec.ts`)

- AC1·AC2: 상세 → 수정 → 회사명 변경 저장 → PATCH 본문이 `{ companyName }`뿐 → 상세·사이드바에 새 회사명
- AC3: URL 있는 공고에서 URL 비우고 저장 → 본문 `url: null` → 원문 링크 사라짐
- AC4: 변경 없이 저장 → PATCH 0회, 상세 이동
- AC6: PATCH 500 주입 → 오류 문구, 입력 유지, 주소 그대로
- AC5: 회사명 비우고 저장 → 필드 오류, PATCH 0회
- AC7: 없는 ID로 `/edit` 직접 진입 → `공고를 찾을 수 없어요.`와 목록 링크
- AC7(404 외 오류): 기존 `AC7 ${path}의 공고 조회 실패는 오류와 다시 시도를 보인다` 경로 목록에 `/preparation/posting-1/edit` 추가
- AC8: `취소` 클릭 → 상세 URL, PATCH 0회

검증: `pnpm lint:check`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm build-storybook`, e2e

## 향후 고려사항

- 저장하지 않은 변경이 있을 때 이탈 확인(뒤로가기·사이드바 이동·새로고침)
- 수정 저장 직후 상세/목록 캐시 즉시 반영(현재는 복귀 시 재조회에 의존)
- 다른 탭·기기에서 동시에 수정한 경우의 덮어쓰기(경쟁 조건)
- 저장 응답 전 화면 이탈 시 실패 토스트(자기소개서 #257과 같은 패턴)
- `jdVersion` 증가에 따른 JD 분석 상태·면접 가능 여부 재조회/안내
- 오류 코드별 문구 분기(404면 "공고를 찾을 수 없어요"로 전환 등)
- 공고 삭제 API 연동(서버 API 생성 후 별도 이슈)
- NUL 문자 등 클라이언트가 막지 않는 값은 서버 400 → AC6 일반 오류로 처리된다(전용 문구 미제공)
