# #250 공고별 자기소개서 API 연동

US: 구직자로서 공고별 자기소개서를 서버에 저장하고 싶다. 새로고침하거나 다른 기기에서도 이어서 고치고 지원에 쓰기 때문이다.

선행: #247(서버 공고 ID). #247이 커밋되기 전에는 개발을 시작하지 않는다.

## AC

1. Given 저장한 자기소개서가 있다 / When 화면을 열거나 새로고침한다 / Then 로딩 후 저장한 문항이 순서대로 보인다. `EMPTY`면 `등록된 문항이 없습니다.`
2. Given 조회가 404 외 오류로 실패한다 / When `다시 시도`를 누른다 / Then 다시 조회한다. 조회 성공 전에는 편집기를 보이지 않는다(빈 배열로 덮어쓰기 방지). 404는 `공고를 찾을 수 없어요.`
3. Given 모든 문항·답변을 작성했다(답변 1,500자 이하) / When `저장`을 누른다 / Then 전체 문항을 순서대로 한 번 `PUT` 하고 `저장했어요.`를 보인다. 요청 중에는 버튼·문항 조작을 막는다.
4. Given 문항이 0개이거나, 빈 문항·답변, 1,500자 초과 답변, 열린 편집 폼(새 문항 포함, 모두 빈 새 폼도 해당)의 빈 칸이 있다 / When `저장`을 누른다 / Then 요청하지 않고 입력을 유지한 채 `문항과 답변을 모두 작성해주세요. 답변은 1,500자까지예요.`를 보인다. 문항이 0개면 `문항을 1개 이상 추가해주세요.`
5. Given 편집 폼이 열려 있고 내용이 모두 작성되었다 / When `저장`을 누른다 / Then 폼의 최신 값까지 포함해 저장하고, 성공하면 폼을 닫는다.
6. Given 저장이 실패한다 / When 응답을 받는다 / Then 입력과 편집 폼을 유지하고 `저장하지 못했어요. 다시 시도해주세요.`를 보인다. 다시 누르면 재시도한다.
7. Given 조회 응답 `status` / When 공고 상세를 연다 / Then `EMPTY`=미작성, `DRAFT`=작성 중, `FINAL`=작성 완료. 조회 중·실패 시에는 상태를 추정하지 않는다. 이때 공고 상세는 막지 않고 그대로 보이며, 자기소개서 행의 상태 배지만 숨긴다(서류 화면 사이드바와 같은 방식).
8. Given 저장에 성공했다 / When 다른 서류 탭에 갔다가 돌아온다 / Then 방금 저장한 문항이 보인다. 저장 중에는 서류 탭 이동을 막는다.

## API 연동

| 용도 | 메서드·경로                                     | 요청                                | 응답 `data`                                           |
| ---- | ----------------------------------------------- | ----------------------------------- | ----------------------------------------------------- |
| 조회 | `GET /api/job-postings/{postingPublicId}/essay` | -                                   | `{ status, hasFinal, items: [{ question, answer }] }` |
| 저장 | `PUT /api/job-postings/{postingPublicId}/essay` | `{ items: [{ question, answer }] }` | 위와 같음 (`status: FINAL`)                           |

- 근거: 서버 `WEIVER-SERVER` `b4e857f`의 `essay` 패키지. API 문서(`/v3/api-docs/weiver`)는 요약본으로 대조.
- `status`: 저장한 적 없으면 `EMPTY`(items `[]`), 임시저장본이 있으면 `DRAFT`(items는 임시저장본), 아니면 `FINAL`.
- 서버 검증: items 1개 이상, 문항·답변 공백만은 불가, 답변 1,500자(코드 포인트 기준). NUL·짝 없는 서로게이트 불가.
- 오류: 400 `VALIDATION_FAILED`·`ESSAY_ANSWER_TOO_LONG`, 404 `JOB_POSTING_NOT_FOUND`. 401은 `apiRequest` 재발급 흐름, PUT의 CSRF도 `apiRequest`가 처리.
- 문항 `id`는 서버에 없다. 화면에서 조회·저장 결과에 임시 ID를 부여하고 전송할 때 뺀다.
- 쓰지 않음: `PUT .../essay/draft`, 온보딩용 `/api/essay-answers`.
- 글자 수: 화면은 지금처럼 `length`(UTF-16) 기준. 서버보다 엄격해서 서버에서 거절되지 않는다.

## 설계

- `src/lib/cover-letter-api.ts`: `loadCoverLetter(postingId, signal)`, `saveCoverLetter(postingId, questions, signal)`. `signal`은 `apiRequest`에 넘겨 시간 초과 시 fetch도 취소한다.
- 조회·저장 상태는 `src/hooks/use-cover-letter.ts`(`use-job-posting.ts`와 같은 형태)에서 관리한다. essay 404도 공고 404와 같은 `공고를 찾을 수 없어요.` 화면을 쓴다.
- 조회는 `useApiResource`를 쓴다. 공고를 바꾼 직후 이전 공고의 자기소개서가 보이지 않게 결과에 `postingId`를 담는다(`use-job-posting.ts`와 같은 방식).
- `PUT` 성공 시 응답을 해당 `postingId`의 저장 결과 state로 두고 조회 결과보다 우선해, 에디터 초기값과 배지에 쓴다. `useApiResource`에는 결과를 바꾸는 함수가 없고 `retry()`는 에디터를 내리므로 쓰지 않는다. 늦게 온 응답은 다른 공고에 반영하지 않는다.
- 저장 요청은 `requestWithDeadline`으로 감싸, 응답이 없어도 화면 잠금이 풀리게 한다.
- 서버가 원본이므로 `preparation-store`의 `coverLetters`·`saveCoverLetter`를 제거한다(`partialize`·`merge` 포함). sessionStorage에 남은 기존 값은 이전하지 않는다.
- `DocumentEditorLayout`의 하단 버튼 문구는 이력서·포트폴리오와 공용이다. 문구 prop(기본 `임시 저장`)을 추가해 자기소개서만 `저장`으로 바꾼다.
- 저장 흐름: `CoverLetterEditor`의 저장 prop은 `onSave(draft) => Promise<void>`다. 에디터가 `isSaving`을 관리하고 AC4 검증도 에디터에서 한다. 성공하면 편집 폼을 닫고, 실패(reject)하면 입력과 폼을 유지한다. 저장 중에는 문항 추가·수정·삭제와 폼 입력을 막는다.
- `DocumentEditorLayout`은 `isSaving`일 때 하단 버튼과 함께 사이드바 서류 탭 버튼도 비활성화한다(AC8).
- 상세 화면: 자기소개서 상태만 서버 `status`를 쓴다. 이력서·포트폴리오는 그대로. essay 조회 중·실패 시에도 상세는 막지 않고 자기소개서 상태 배지만 숨긴다(AC7).
- 서류 화면 사이드바의 자기소개서 배지도 서버 `status`를 따른다. 자기소개서 편집 중에는 기존처럼 화면 입력 기준 진행률을 보인다. 이력서·포트폴리오 탭의 배지용 조회가 실패해도 그 편집기는 막지 않는다.
- 조회 중·실패 시에는 자기소개서 배지를 숨긴다. 지금 `DocumentEditorLayout`은 상태가 없으면 `미작성`으로 그리므로 `상태 없음` 처리를 추가한다.

## 영향 파일

- 신규: `src/lib/cover-letter-api.ts`, `src/lib/__tests__/cover-letter-api.test.ts`, `src/hooks/use-cover-letter.ts`(+test)
- 수정: `src/pages/preparation/routes.tsx`, `cover-letter/cover-letter-editor.tsx`(+stories), `cover-letter/_model/cover-letter.ts`, `components/common/DocumentEditorLayout.tsx`(+stories), `_components/application-documents-summary.tsx`, `_components/posting-load-state.tsx`, `lib/preparation-documents.ts`, `store/preparation-store.ts`
- 테스트·mock: `store/__tests__/preparation-store.test.ts`, `lib/__tests__/auth-token.test.ts`, `e2e/preparation.spec.ts`, 신규 `e2e/mocks/cover-letter.ts`
- `src/mocks/handlers/home.ts`: 개발 mock에 essay `GET`·`PUT` 추가(탭 sessionStorage 보관), 홈 서류 상태의 자기소개서는 essay mock `status`로 계산
- `e2e/interview-preparation.spec.ts`: 공고 상세를 여는 시나리오에 essay mock 연결

검증: `pnpm lint:check`, `pnpm typecheck`, `pnpm test`, `pnpm test:storybook`, `pnpm test:e2e`, `pnpm build`

범위 밖: 임시저장 API, 이력서(#249)·포트폴리오 연동, 서류 최종 제출, 저장하지 않고 벗어날 때의 경고.

## 확인할 점

- 서류 탭 이동·새로고침 시 저장하지 않은 입력은 사라진다(지금은 `임시 저장`한 값이 남는다). 임시저장 API를 쓰지 않는 결정에 따른 것.
- 저장된 `DRAFT`는 웹에서 만들지 않지만, 있으면 임시저장본을 불러오고 공고 상세에는 `작성 중`으로 표시한다.
- 여러 탭·기기에서 저장하면 마지막 저장이 덮어쓴다(서버에 버전 검사 없음).
