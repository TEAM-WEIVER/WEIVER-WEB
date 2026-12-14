# US 리뷰 — #250 Round 1

대상: `docs/plans/250-cover-letter-api.md` (단독 검토, 다자토론 생략)

## 판정: 재작성 필요 (Major 2건. 둘 다 설계·AC 문구 몇 줄 보완 수준)

US 형식(사용자 유형 "구직자"), AC 8개의 Given/When/Then 모두 갖춰져 있고, 이슈 범위(GET/PUT essay, `임시 저장`→`저장`,
미작성/1,500자 검증, status 반영, 새로고침 후 유지)는 AC1·3·4·7과 설계로 빠짐없이 다룬다. 범위를 넘는 AC는 없다.
참조한 코드 심볼(`routes.tsx`, `cover-letter-editor.tsx`, `_model/cover-letter.ts`, `DocumentEditorLayout`,
`preparation-store`, `use-job-posting.ts`, `useApiResource`, `requestWithDeadline`, `apiRequest`,
`preparation-documents.ts`, `mocks/handlers/home.ts`)는 모두 있고 설명과 맞다.
API 문서(`/v3/api-docs`)는 이 검토 환경에서 가져오지 못해 응답 구조는 대조하지 못했다(서버 커밋 근거를 따름).

## Critical

- 없음

## Major

- [ ] **저장 중 잠금·성공 후 폼 닫기(AC3·5·8)를 구현할 설계가 빠져 있다.**
  - `CoverLetterEditor`의 `onSaveDraft: (draft) => void`는 동기 함수라서, 에디터가 요청 중인지와 성공 여부를 알 수 없다. 그래서
    AC3(요청 중 버튼·문항 조작 막기), AC5(성공하면 폼 닫기), AC6(실패하면 폼 유지)를 지금 설계대로는 구현할 수 없다.
  - `DocumentEditorLayout`은 `isSaving`일 때 하단 버튼만 비활성화한다. 사이드바의 서류 탭 버튼(`onDocumentChange`)은
    `isSaving`을 보지 않으므로 AC8의 "저장 중 서류 탭 이동 막기"도 레이아웃을 고쳐야 가능하다. 설계에는 문구 prop과 `상태 없음`
    처리만 적혀 있다.
  - 제안: 설계에 한 줄씩 추가한다. (a) `CoverLetterEditor`의 저장 prop을 `onSave(draft) => Promise<void>`로 바꾸고, 에디터가
    `isSaving`을 관리하며 성공하면 `editing`을 비운다. 실패하면 reject를 받아 입력을 유지한다. 클라이언트 검증(AC4)도 에디터에서 한다.
    (b) `DocumentEditorLayout`에서 `isSaving`이면 서류 탭 버튼도 비활성화한다.
    이력서·포트폴리오 동작에 영향이 없는지는 stories로 확인한다.

- [ ] **AC7과 설계가 다르다: 조회 실패 시 공고 상세 전체를 막는지 AC에서 알 수 없다.**
  - 설계(41행)는 공고 상세에서 essay 조회 중이면 상세 전체를 로딩으로, 실패하면 기존 `다시 시도` 화면으로 보낸다. 그러면 자기소개서
    API 하나가 실패해도 공고 본문과 면접 시작까지 볼 수 없다. AC7에는 "상태를 추정하지 않는다"만 있어서, 테스트 작성자는 배지만
    숨기는 쪽(서류 화면 사이드바 방식, 43행)과 상세 전체를 막는 쪽 중 하나를 골라야 한다.
  - 제안: 둘 중 하나로 정하고 AC7 Then에 적는다. 권장안은 서류 화면과 같은 방식이다. 상세는 그대로 보이고, 자기소개서 행만
    상태 배지를 숨기거나 `불러오지 못했어요` 표시를 한다. 지금 설계를 유지할 거라면 "조회에 실패하면 공고 상세 대신 `다시 시도`
    화면을 보이고, 누르면 공고·essay를 다시 조회한다"를 AC7에 넣고, `onRetry`에 essay `retry`를 추가한다는 것도 설계에 적는다.

## Minor

- [ ] `saveCoverLetter(postingId, items)`에 `signal` 인자가 없다. `requestWithDeadline(operation(signal), controller, timeoutMs)`가 시간 초과로 abort해도 fetch는 취소되지 않는다. `signal`을 받아 `apiRequest`에 넘기도록 시그니처를 바꾸는 게 좋다.
- [ ] AC4의 "작성 중인 새 문항의 빈 칸"은 지금 `handleSaveDraft`와 다르다. 지금은 질문·답변이 모두 빈 새 폼을 무시한다. 모두 빈 새 폼도 오류로 볼지 한 줄로 정해두면 테스트가 명확해진다.
- [ ] AC4는 조건 4개와 문구 2개를 한 AC에 담고 있다. 문항 0개만 따로 떼면 읽기 쉽다(선택).
- [ ] `preparation-store` 정리 범위: `partialize`·`merge`의 `coverLetters`도 함께 제거한다고 명시하면 좋다.
- [ ] `mocks/handlers/home.ts`의 홈 서류 상태에서 `coverLetters` 의존을 제거한 뒤 자기소개서 상태를 무엇으로 계산할지(essay mock 상태 또는 고정값)를 적어두면 좋다.
- [ ] AC2 끝의 404 문구는 기존 `MissingPosting`(공고 404)과 겹친다. essay 404도 같은 화면을 쓴다고 적으면 충분하다.
