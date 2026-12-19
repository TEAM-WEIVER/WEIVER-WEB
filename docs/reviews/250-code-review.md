# 코드 리뷰 — #250 Round 1

## 판정: 수정 필요 (Critical 없음, Major 1건)

검증: `pnpm typecheck` 통과, `pnpm test` 61 files / 557 tests 통과, 변경 파일 대상 ESLint 통과.
(`pnpm lint:check` 전체 실패는 범위 밖 `.cmux/worktrees` 때문이다.)

### 중점 항목 확인 결과

- 공고 전환 시 이전 데이터 노출: `LoadResult.postingId === postingId` 비교로 막는다. 저장 결과는 `saved.base === base`(조회 결과 참조)일 때만 우선한다. 재조회나 공고 전환 뒤에는 자동으로 무효가 된다. 문제 없음.
- 늦은 PUT 응답: `current` ref(postingId·base)와 비교해 다른 공고나 재조회 결과에는 반영하지 않는다. 훅 테스트로 검증한다.
- 저장 중 잠금 해제: `requestWithDeadline`(20초)의 signal을 `apiRequest`까지 넘긴다. reject되면 에디터 `finally`가 `isSaving`을 해제한다. 문제 없음.
- PUT 바디의 임시 ID: `saveCoverLetter`가 `{ question, answer }`만 보낸다. 단위 테스트와 e2e `puts`로 검증한다.
- 1,500자·빈 값 검증: `isQuestionComplete`(trim, `length` ≤ 1500)와 `validateCoverLetter`를 쓴다. 모두 빈 새 폼도 검증 대상에 넣는다(`newQuestion` push). AC4 문구 두 개를 구분한다.
- 404·오류: 문서 라우트의 cover-letter 탭에서 essay 404는 `MissingPosting`을 보인다. 오류는 `PostingLoadState(subject="자기소개서")`와 재시도로 처리하고, 조회 성공 전에는 편집기를 렌더하지 않는다. 상세(AC7)는 막지 않고 배지만 숨긴다.
- 보안: `preparation-store`에서 `coverLetters`를 제거했다(`partialize`·`merge` 포함). 기존 sessionStorage 값은 복원하지 않으며 테스트로 확인한다. 클라이언트 스토어에 남는 민감 정보는 없다.
- 패턴 일관성: `use-job-posting.ts`와 같은 형태(`useApiResource`, `postingId` 태깅, `isJobPostingNotFound`)를 따른다.
- 테스트 ↔ AC: e2e가 AC1~AC8을 각각 시나리오로 검증한다. PUT 횟수·바디, 잠금, 재시도 횟수까지 단언한다.

## Critical

- 없음

## Major

- `src/pages/preparation/cover-letter/_components/question-form.tsx:108`, `cover-letter-editor.tsx:115` — 편집 폼이 열려 있으면 접근성 이름이 `저장`인 버튼이 2개다. 폼 버튼은 화면 안에서 문항만 확정하고, 하단 버튼은 서버에 PUT 한다. 동작이 다른데 이름이 같다. 스크린리더 사용자가 둘을 구분할 수 없다. 시각 사용자도 폼의 `저장`을 서버 저장으로 오인하고 화면을 떠나 입력을 잃을 수 있다(이탈 경고는 범위 밖). 이번 변경에서 하단 문구를 `임시 저장`→`저장`으로 바꾸면서 생긴 회귀다. 테스트도 `.at(-1)`/`.last()`로 우회하고 있다(`cover-letter-editor.stories.tsx:21`, `e2e/preparation.spec.ts:78`).
  - 수정안: 폼 제출 버튼 문구를 `문항 저장`으로 바꾼다(또는 `aria-label="문항 저장"`). 문구를 바꾸는 쪽을 권장한다. 그다음 stories와 e2e의 `footerSave` 우회를 `getByRole('button', { name: '저장', exact: true })`로 단순화한다. 기존 스토리 중 폼의 `저장`을 찾는 곳(AddingQuestion, QuestionActions 등)도 함께 고친다.

## Minor

- 의문점 (b) 판단: 화면을 떠난 뒤에도 PUT을 취소하지 않는 것은 타당하다. 서버 반영은 클라이언트 취소로 되돌릴 수 없으므로, 이탈 후 성공 토스트 `저장했어요.`는 사실이고 오히려 유용하다. 현행을 유지한다. 다만 이탈 후 실패하면 에디터가 언마운트되어 알림이 없다(`routes.tsx:233` onSave). 실패할 때도 토스트를 띄우는 것을 고려한다.
- `cover-letter-editor.tsx:136` — 오류 문구가 상단(헤더 아래)에 있고 저장 버튼은 하단에 있다. 문항이 많으면 시각적으로 보이지 않을 수 있다. `role="alert"`로 낭독은 되지만, 하단 버튼 근처에 두거나 스크롤하는 것을 고려한다.
- `cover-letter-editor.tsx:80` — 검증 오류 문구가 다음 저장 시도 전까지 남는다. 입력을 고친 뒤에도 오류가 계속 보인다.
- `cover-letter-editor.tsx:88` — 저장 성공 후 서버 응답이 아니라 로컬 draft로 화면을 유지한다. 서버가 값을 정규화하면 탭 재진입 전까지 차이가 날 수 있다(현재 서버 명세상 영향 없음).
- `posting-load-state.tsx:22,30` — `{subject}를`이 조사를 고정한다. 받침이 있는 subject가 들어오면 어색해진다. 현재 사용처(공고·자기소개서)는 문제없다.
- `src/mocks/handlers/home.ts:43` — `JSON.parse(sessionStorage…)`에 예외 처리가 없다. 개발 mock이므로 영향은 낮다.
- `use-cover-letter.ts:36` — `null as LoadResult | null` 대신 `useRef<{ postingId: string; base: LoadResult | null }>(…)` 제네릭을 쓰면 가독성이 좋아진다.
