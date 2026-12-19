# #251 공고별 포트폴리오 API 연동

US: 구직자로서 공고별 PDF 포트폴리오를 서버에 올리고 싶다. 새로고침하거나 다른 기기에서 접속해도 남아 있어야 지원에 쓸 수 있기 때문이다.

선행: #247(서버 공고 ID), #250(자기소개서 연동 패턴). 둘 다 머지됨.

## AC

1. Given 등록한 포트폴리오가 있다 / When 화면을 열거나 새로고침한다 / Then 로딩 후 제목, 파일명, 크기와 `다운로드`(`downloadUrl`, 새 탭) 링크가 보인다. `GET`이 404 `PORTFOLIO_NOT_FOUND`면 오류가 아니라 `등록한 포트폴리오가 없어요.`와 등록 폼이 보인다.
2. Given 조회가 실패한다 / When 응답을 받는다 / Then 404 `JOB_POSTING_NOT_FOUND`면 `공고를 찾을 수 없어요.`, 그 밖의 오류면 `다시 시도` 버튼을 보이고 누르면 다시 조회한다. 조회에 성공하기 전에는 편집기를 보이지 않는다.
3. Given 등록한 포트폴리오가 없다 / When 제목과 10MB 이하 PDF를 넣고 폼의 `저장`을 누른다 / Then `POST`(multipart: `requestDTO` + `portfolio`)를 한 번 보내고, 201이면 `GET`으로 다시 조회해 카드로 바꾸고 `저장했어요.`를 보인다. 하단 레이아웃 저장 버튼은 보이지 않는다.
4. Given 등록한 포트폴리오가 있다 / When `수정`에서 제목이나 파일을 바꾸고 `저장`을 누른다 / Then `PATCH`(`requestDTO`는 항상, `portfolio`는 파일을 바꿀 때만)를 보내고, 200이면 `GET`으로 다시 조회해 반영하고 `저장했어요.`를 보인다.
5. Given 등록한 포트폴리오가 있다 / When `삭제`를 누른다(확인 단계 없음) / Then `DELETE` 후 빈 상태와 등록 폼이 보인다.
6. Given PDF가 아닌 파일, 10MB 초과 파일, 등록 시 파일 없음, 또는 공백뿐인 제목 / When 파일을 고르거나 `저장`을 누른다 / Then 요청하지 않고 `PDF 파일을 선택해주세요.`, `10MB 이하의 PDF 파일을 선택해주세요.`, `제목을 입력해주세요.`를 보인다. 파일을 고를 때 제목이 비어 있으면 파일명(확장자 제외)으로 채운다.
7. Given 등록·수정·삭제가 실패한다(시간 초과 포함) / When 응답을 받는다 / Then 입력·선택 파일을 유지하고 오류 코드별 문구(아래 표)를 에디터 안 `role="alert"`로 보인다(삭제 실패 포함). 요청 중에는 저장·수정·삭제·취소 버튼, 제목 입력·파일 변경, 서류 탭 이동을 막는다. 요청 중 화면을 벗어난 뒤 실패하면 토스트로 알린다.
8. Given 포트폴리오 조회 결과 / When 공고 상세·서류 사이드바를 본다 / Then 등록돼 있으면 `작성 완료`, 404 `PORTFOLIO_NOT_FOUND`면 `미작성`. 조회 중·실패면 포트폴리오 배지만 숨기고 상세는 그대로 보인다(#250 자기소개서와 같은 방식).

## API 연동

서버 WEIVER-SERVER main `751f8e6`(`ApplicationPortfolioController/Service`, `PortfolioFileValidator`, `ErrorCode`)와 `/v3/api-docs`로 확인함.

| AC      | 메서드·경로 `/api/job-postings/{postingPublicId}/portfolio` | 요청                                                                                   | 응답                                                                                                                     |
| ------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| AC1·2·8 | `GET`                                                       | -                                                                                      | 200 `data: { portfolioPublicId, title, fileName, fileType("application/pdf"), fileSize(int64), downloadUrl(presigned) }` |
| AC3     | `POST` multipart                                            | `requestDTO`(`{ title }`, 필수) + `portfolio`(파일, 필수)                              | 201, `data` 없음                                                                                                         |
| AC4     | `PATCH` multipart                                           | `requestDTO`(`{ title }`), `portfolio` 각각 선택. 둘 다 없으면 400 `VALIDATION_FAILED` | 200, `data` 없음                                                                                                         |
| AC5     | `DELETE`                                                    | -                                                                                      | 200, `data` 없음                                                                                                         |

- `title`: `@NotBlank`, 최대 255자. 화면도 255자 제한.
- 파일: 확장자 `.pdf` + 파일 앞 `%PDF-` 시그니처, 최대 10MB. 화면은 서버처럼 `.pdf` 확장자와 10MB를 먼저 검사한다(MIME은 보지 않음).
- 쓰기 응답에 `data`가 없으므로 `POST`·`PATCH` 성공 후 `GET`으로 다시 조회한다(`downloadUrl`도 새로 받음). `DELETE` 성공 시 `null`로 둔다.
- 401은 `apiRequest` 재발급 흐름, 쓰기 요청의 CSRF도 `apiRequest`가 처리한다.

### 오류 코드 → 화면

| 상태  | 코드                                         | 화면                                                                                    |
| ----- | -------------------------------------------- | --------------------------------------------------------------------------------------- |
| 404   | `PORTFOLIO_NOT_FOUND`(GET)                   | 미등록 빈 상태 + 등록 폼(오류 아님)                                                     |
| 404   | `JOB_POSTING_NOT_FOUND`                      | `공고를 찾을 수 없어요.`                                                                |
| 409   | `PORTFOLIO_ALREADY_EXISTS`                   | `이미 등록된 포트폴리오가 있어요. 새로고침 후 다시 시도해주세요.`                       |
| 409   | `PORTFOLIO_FILE_LOCKED`                      | `포트폴리오를 분석하고 있어 파일을 바꿀 수 없어요. 잠시 후 다시 시도해주세요.`          |
| 413   | `PORTFOLIO_FILE_TOO_LARGE`                   | `10MB 이하의 PDF 파일을 선택해주세요.`                                                  |
| 400   | `PORTFOLIO_INVALID_FILE_TYPE`                | `PDF 파일을 선택해주세요.`                                                              |
| 그 외 | (400 `VALIDATION_FAILED`, 5xx, 시간 초과 등) | `저장하지 못했어요. 다시 시도해주세요.`(삭제는 `삭제하지 못했어요. 다시 시도해주세요.`) |

### multipart와 `apiRequest`

`src/lib/api-client.ts`로 가능하다.

- `body instanceof FormData`면 `Content-Type`을 지워 브라우저가 boundary를 붙이게 하고 그대로 보낸다. `GET`이 아니면 `X-XSRF-TOKEN`을 붙이고, 401 재시도도 같은 FormData를 다시 보낸다.
- `requestDTO`는 `new Blob([JSON.stringify({ title })], { type: 'application/json' })`으로, `portfolio`는 `File` 그대로(파일명 유지) 넣는다.
- 업로드 요청(`POST`·`PATCH`)은 `requestWithDeadline` 60초. 조회·삭제는 기본값.

## 설계

- `src/lib/portfolio-api.ts`: `loadPortfolio(postingId, signal)`(404 `PORTFOLIO_NOT_FOUND`면 `null` 반환), `createPortfolio(postingId, { title, file }, signal)`, `updatePortfolio(postingId, { title, file? }, signal)`, `deletePortfolio(postingId, signal)`, `toPortfolioDocumentStatus(portfolio | null)`, 오류 코드 → 문구 매핑. `cover-letter-api.ts`와 같은 형태.
- `src/hooks/use-portfolio.ts`: `use-cover-letter.ts`와 같은 형태. `useApiResource`로 조회, 결과에 `postingId`를 담아 공고 전환 직후 이전 결과를 숨긴다.
  - 등록·수정 함수는 쓰기 요청(60초) 후 `loadPortfolio`까지 직접 하고, `use-cover-letter`의 `saved` 방식(조회 결과 위의 저장 결과 우선)으로 반영한다. `loading`으로 돌아가지 않는다. 삭제 성공은 `null`로 반영한다. 늦게 온 응답은 다른 공고에 반영하지 않는다.
  - 쓰기 성공 후 재조회만 실패하면 성공으로 본다(토스트 `저장했어요.`). 같은 공고를 보고 있으면 `retry()`로 처음부터 다시 조회해 서버 상태로 맞춘다(잠깐 로딩 화면으로 바뀔 수 있음). 다른 공고로 바뀌었으면 다시 조회하지 않는다.
  - 함수는 반영이 끝난 뒤 resolve하고, 에디터는 그때 폼을 닫는다.
- `PortfolioEditor`를 공고당 1개로 바꾼다.
  - `items` 배열·`포트폴리오 추가` 버튼·`initialEditingItem`을 없애고 제어형 `portfolio: SavedPortfolio | null` 하나를 받는다. 에디터는 폼 상태(모드·제목·파일·isSaving·오류)만 가진다.
  - 표시는 서버 값(`title`·`fileName`·`fileSize`·`downloadUrl`)을 쓴다. `formatFileSize`는 그대로 쓴다.
  - 미등록이면 빈 문구와 등록 폼을 항상 보이고 `취소`는 숨긴다. 등록 후에는 카드 + `DocumentItemActions`(수정·삭제, 확인 단계 없음). 수정 폼이 열리면 카드 대신 폼을 보여 수정 중 삭제를 막고, `취소`는 수정 모드에서만 보인다. 수정 폼에서 파일은 선택 사항 — 현재 파일명을 보여주고 `파일 변경` 시에만 교체한다.
  - 제목 필수(공백만이면 요청 안 함), 255자 제한. 파일 선택 시 제목이 비어 있으면 파일명(확장자 제외)으로 채운다. placeholder도 이에 맞춘다.
  - `다운로드` 링크의 `aria-label`은 `${title} 다운로드`.
  - 오류 문구는 에디터 안 `role="alert"`에 보인다(삭제 실패 포함).
  - `onSave(draft) => Promise<void>`, `onDelete() => Promise<void>`. 에디터가 `isSaving`을 관리하고 실패(reject) 시 입력 유지.
- 하단 버튼: 포트폴리오 화면에서는 `DocumentEditorLayout` 하단 저장 버튼을 숨기고 폼 안 `저장`만 쓴다. 레이아웃에 `hideSaveButton` prop을 추가하고 `onSaveDraft`는 선택 prop으로 바꾼다. 숨기고 `footerActions`도 없으면 footer(구분선)도 그리지 않는다.
- 진행률: 등록돼 있으면 100, 없으면 0.
- `getPostingDocuments`는 `portfolios` 스토어 대신 `portfolioStatus?: DocumentStatus` 인자를 받는다(`undefined`면 배지 숨김).
- `preparation-store`의 `portfolios`·`savePortfolio`를 제거한다. 메모리 전용이라 이전할 데이터는 없다.
- `routes.tsx`: `PreparationDetailRoute`·`PreparationDocumentRoute`에서 `usePortfolio(postingId)`를 쓰고, 포트폴리오 탭은 `ready` 전 `PostingLoadState`(subject `포트폴리오`)를 보인다. `JOB_POSTING_NOT_FOUND`는 `MissingPosting`.
- 저장 중 이탈: #250의 `activeEditor`를 재사용해 이탈 후 실패하면 토스트로 알린다. 이탈 판정은 `activeEditor.current !== key || window.location.pathname !== 저장 시작 시 pathname`(React Router가 주소를 먼저 바꾸고 화면은 transition으로 늦게 바꿀 수 있음).

## 영향 파일

- 신규: `src/lib/portfolio-api.ts`(+`__tests__`), `src/hooks/use-portfolio.ts`(+test), `e2e/mocks/portfolio.ts`
- 수정: `src/pages/preparation/routes.tsx`, `portfolio/portfolio-editor.tsx`(+stories), `portfolio/portfolio-item-form.tsx`(10MB 안내·오류 문구, 제목 필수·자동 채움, 수정 시 파일 선택 사항), `portfolio/portfolio-file.ts`(상한 20MB→10MB, `.pdf` 확장자 기준), `lib/preparation-documents.ts`, `store/preparation-store.ts`(+test), `DocumentEditorLayout`(하단 버튼 숨김 prop)
- mock: `src/mocks/handlers/home.ts`의 `/api/home/postings`가 `getPostingDocuments`에 mock 포트폴리오 상태를 넘기도록 수정하고, portfolio `GET`(미등록 404 `PORTFOLIO_NOT_FOUND`)·`POST`(201, 중복 409)·`PATCH`·`DELETE`(메타데이터만 sessionStorage, `downloadUrl`은 더미)
- e2e: `e2e/preparation.spec.ts`, `e2e/interview-preparation.spec.ts`(공고 상세 진입 시 portfolio mock 연결)
- 재사용(변경 없음): `api-client.ts`, `request-with-deadline.ts`, `use-api-resource`, `_components/posting-load-state.tsx`, `_components/application-documents-summary.tsx`

검증: `pnpm lint:check`, `pnpm typecheck`, `pnpm test`, `pnpm test:storybook`, `pnpm test:e2e`, `pnpm build`

## 향후 고려사항

- 삭제 확인 단계(`window.confirm`/다이얼로그)는 이번에 넣지 않는다.
- 범위 밖: 여러 개 포트폴리오, PDF 미리보기, 업로드 진행률·취소, 이력서(#249) 연동, 저장하지 않고 벗어날 때 경고.
- `downloadUrl`은 presigned 임시 링크라 화면을 오래 열어 두면 만료될 수 있다. 이번에는 새로고침으로 해결하고 클릭 시 재조회는 하지 않는다.
- 다른 탭에서 먼저 삭제해 `PATCH`·`DELETE`가 404 `PORTFOLIO_NOT_FOUND`로 끝나면 기본 실패 문구가 뜨고 이전 카드가 남는다. 이 경우 다시 조회해 빈 상태로 맞추는 처리는 이번에 넣지 않는다.
- 여러 탭·기기 동시 변경은 마지막 요청이 이긴다. 다른 탭에서 먼저 등록했으면 `POST`가 409 `PORTFOLIO_ALREADY_EXISTS` 문구로 끝난다.
- 확장자는 `.pdf`지만 내용이 PDF가 아닌 파일은 서버 시그니처 검사(400)에서 걸린다.
- 서류 탭 이동·새로고침 시 저장하지 않은 폼 입력과 선택 파일은 사라진다.
- 한글 파일명 인코딩이 서버 응답에서 그대로 유지되는지 e2e/실서버에서 한 번 확인한다.
