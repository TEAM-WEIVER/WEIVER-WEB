# 기획 리뷰 — #251 공고별 포트폴리오 API 연동

대상: `docs/plans/251-portfolio-api.md` (1회 검토, 다자토론 없음)

## 판정: 재작성 필요 (Critical 0, Major 3)

US는 사용자 유형(구직자)이 명확하고, AC 8개 모두 Given/When/Then을 갖췄다. 이슈 범위(공고당 1개, multipart `requestDTO`+`portfolio`, `downloadUrl`·파일명·크기 표시, 상세 상태 반영, 등록·제목 수정·파일 교체·삭제)는 빠짐없이 들어 있고, 범위 밖 항목도 향후 고려사항으로 잘 분리했다. `api-client.ts`의 FormData 처리(Content-Type 제거, CSRF, 401 재시도 시 같은 body 재전송)는 문서 설명과 코드가 일치한다. 다만 아래 Major 3건은 구현 전에 문서에서 정해야 한다.

## Critical

- 없음

## Major

- [ ] **저장 후 반영 경로가 정해져 있지 않음(#250의 저장 중 잠금·폼 닫기 문제가 다시 생길 수 있음).** 설계에는 "등록·수정 성공 시 재조회"라고만 적혀 있다. `useApiResource.retry()`로 다시 조회하면 상태가 `loading`이 되고, 라우트가 편집기 대신 `PostingLoadState`를 그리므로 편집기가 언마운트된다. 이러면 화면이 깜빡이고, 진행 중인 `onSave`/`isSaving`이 언마운트된 컴포넌트에서 끝난다. 쓰기는 성공했는데 재조회가 실패하면 `저장했어요.`와 `다시 시도` 오류 화면이 함께 뜬다. 또 prop 이름이 `initialPortfolio`(초기값)인데 `key={postingId}`는 저장 후에도 그대로라서, 에디터가 이 값을 state로 복사하면 재조회 결과가 화면에 반영되지 않는다.
  - 수정안: `use-portfolio`의 `save`/`remove`가 쓰기(60초) → `loadPortfolio`를 직접 수행하고, `use-cover-letter`의 `saved`(base 기준 덮어쓰기) 패턴으로 결과를 반영한다. 이때 `loading`으로 돌아가지 않는다. 삭제는 `null`로 반영한다. `onSave`는 반영까지 끝난 뒤 resolve하고, 에디터는 resolve되면 폼을 닫는다. 쓰기 성공 후 재조회만 실패하면 성공으로 처리하고 `retry()`로 넘긴다(문서에 한 줄 명시). prop은 `portfolio: SavedPortfolio | null`(제어형)로 바꾸고, 에디터에는 폼 상태(모드·제목·파일·isSaving·오류)만 둔다.
- [ ] **AC5와 설계의 "삭제 확인(기존 동작)"이 실제 코드에 없음.** `src/pages/preparation/_components/document-item-actions.tsx`의 `삭제` 버튼은 `onDelete`를 바로 호출할 뿐 확인 단계가 없다. 따라서 AC5의 When을 그대로 테스트할 수 없다.
  - 수정안: 둘 중 하나를 고른다. (a) AC5를 "`삭제`를 누른다"로 고치고 확인 단계는 향후 고려사항으로 둔다. (b) 서버 파일 삭제는 되돌릴 수 없으므로 확인 단계(`window.confirm` 등)를 이번 범위에 넣고 AC·영향 파일에 적는다. 간단함을 우선하면 (a)가 맞다.
- [ ] **미등록 상태에서 등록 폼의 `취소`를 누르면 다시 폼을 열 방법이 없음.** 현재 폼에는 `취소`가 있고, 설계는 `포트폴리오 추가` 버튼을 없앤다. 그러면 취소 후 `등록한 포트폴리오가 없어요.`만 남고 등록할 수단이 사라진다. AC1도 "빈 문구와 등록 폼이 보인다"고 했으므로 폼이 닫히면 안 된다.
  - 수정안: 등록 모드(미등록)에서는 폼을 항상 보이고 `취소`를 숨긴다. `취소`는 수정 모드에서만 보인다. 이 내용을 설계에 한 줄 추가한다.

## Minor

- [ ] 10MB 상한은 `portfolio/portfolio-file.ts`의 `MAX_PDF_SIZE`(현재 20MB)에 있는데 영향 파일에 빠져 있다. 폼 안내 문구 `(최대 20MB)`와 오류 문구 `20MB 이하…`도 같이 바꿔야 한다.
- [ ] 제목 입력 placeholder `입력하지 않으면 파일명으로 자동 입력됩니다.`가 "제목 필수 + 파일 선택 시 자동 채움"과 맞지 않는다. 문구를 바꾼다.
- [ ] `src/mocks/handlers/home.ts`의 `/api/home/postings`도 `getPostingDocuments(state, …)`를 호출한다. 시그니처를 바꿀 때 mock portfolio 상태를 넘기도록 함께 고쳐야 한다. 그 밖의 호출부(테스트 포함)도 점검한다.
- [ ] 요청 중 잠금 대상에 폼 입력(제목·`파일 변경`·`취소`)도 포함하면 #250 `QuestionForm disabled`와 같아진다. AC7은 저장·수정·삭제 버튼과 탭만 적었다.
- [ ] 저장 중 `공고 상세`(BackButton)로 벗어날 수 있으므로, #250 라우트의 `activeEditor` 토스트 대체 처리를 포트폴리오에도 재사용한다고 명시한다.
- [ ] 오류 문구를 보이는 위치(에디터 안 `role="alert"`)를 적는다. 삭제 실패 문구도 같은 위치에 둔다.
- [ ] `hideSaveButton`을 쓸 때 `onSaveDraft`는 선택 prop이 되어야 하고, 빈 footer(구분선)도 숨길지 정한다.
- [ ] 버튼 이름 중복: 하단 버튼을 숨기면 `저장`은 하나만 남아 괜찮다. `다운로드` 링크는 `aria-label`을 `${title} 다운로드`로 해서 `DocumentItemActions`의 `${title} 수정/삭제`와 규칙을 맞춘다.
- [ ] 수정 폼이 열려 있을 때 카드를 폼으로 바꿀지(자기소개서 방식), 아니면 카드를 두고 삭제를 막을지 정한다. 현재 코드는 수정 중에도 삭제가 가능하다.
- [ ] `isPortfolioPdf`는 `type === 'application/pdf'`이면 확장자가 없어도 통과시킨다. 서버는 `.pdf` 확장자를 요구하므로 "확장자·MIME 모두 검사"인지 문서와 코드를 맞춘다(서버 400이 결국 막으므로 Minor).
- [ ] 여러 파일을 드롭할 때의 기존 문구 `한 항목에 PDF 파일 하나만 첨부할 수 있어요.`를 유지할지, `파일 하나만…`으로 다듬을지 정한다.
