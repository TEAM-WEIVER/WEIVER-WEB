# 코드 리뷰 — #251 Round 1

대상: `git diff` + untracked 신규 파일(feat/#251). 기준: `docs/plans/251-portfolio-api.md` AC1~8, `docs/reviews/251-plan-review.md`. 1회 검토, 다자토론 없음.
검증: `pnpm typecheck` 통과, `pnpm test` 63 files / 578 tests 통과, `pnpm lint:check` 통과. (e2e·storybook은 실행하지 않음)

## 판정: 수정 필요 (Critical 0, Major 1)

AC1~8은 모두 구현됐고 테스트도 있다. 자세한 확인 결과는 아래와 같다.

- multipart: `requestDTO`는 JSON Blob이고, `portfolio`는 등록 시 항상, 수정 시 파일을 고른 경우에만 넣는다. 업로드는 60초다.
- 404 구분: `loadPortfolio`가 `PORTFOLIO_NOT_FOUND`를 `null`로 바꾸고, 남은 404는 `notFound`로 처리한다.
- 오류 문구: 코드별 문구 표와 일치한다. `.pdf`·10MB 검증이 있고, 요청 중 입력·버튼·탭이 잠긴다.
- 이탈 후 실패 시 `activeEditor`와 pathname을 비교해 토스트를 띄운다.
- 저장 결과는 `saved.base === base`일 때만 우선해서, 늦은 응답이 공고를 바꾼 뒤에 반영되지 않는다.

회귀도 없다.

- 이력서는 원래 route의 `save()` 헬퍼나 오류 표시를 쓰지 않았다. `draftSaved`만 유지하므로 영향이 없다.
- `DocumentEditorLayout`은 기본값이 `hideSaveButton=false`라 이력서·자기소개서 하단 버튼이 그대로 있다.
- `portfolios`는 원래 partialize 대상이 아니어서 persist merge를 이전할 필요가 없다. 테스트도 `not.toHaveProperty('portfolios')`로 확인한다.
- 민감 정보는 스토어에 저장하지 않는다.

## Critical

- 없음

## Major

- src/hooks/use-portfolio.ts:76-84 — 등록(POST 201)은 성공했는데 재조회만 실패한 경우를 처리하지 않는다. 이때 `save`가 그냥 resolve하면 다음 일이 차례로 일어난다.
  1. 에디터가 폼을 비운다.
  2. `저장했어요.` 토스트가 뜬다.
  3. 화면은 계속 `portfolio: null`(빈 등록 폼)이다. 서버 상태와 화면이 어긋난다.
  4. 사용자가 다시 등록하면 409 `PORTFOLIO_ALREADY_EXISTS`가 난다. 사용자는 이미 저장된 것을 모른 채 오류만 본다.

  수정의 경우도 제목·파일명이 이전 값으로 남는다. 다만 카드는 있으므로 덜 심각하다.
  - 수정안(권장): 재조회 실패 시 `retry()`를 호출한다. 조건은 `current.current.postingId === target`일 때로 한다. 화면은 잠깐 `PostingLoadState`로 바뀌었다가 카드나 `다시 시도`로 수렴한다. 이 시점에는 쓰기가 끝났으므로 언마운트해도 문제없다. 에디터의 `run`은 `mounted` 가드가 있고, 토스트 `저장했어요.`도 사실과 맞는다.
  - 고칠 곳: `use-portfolio.test.tsx:78`의 "기존 화면 유지" 테스트를 바꾸고, 기획 문서의 해당 한 줄("백그라운드 `retry()`는 하지 않고")도 고친다.
  - 대안: 등록이 409 `PORTFOLIO_ALREADY_EXISTS`로 실패하면 재조회해서 반영한다. 다만 이렇게 하면 실패 문구 처리까지 바꿔야 해서 더 복잡하다. 첫 번째 방법이 더 간단하다.

## Minor

- src/pages/preparation/portfolio/portfolio-editor.tsx:139-154 — `Button asChild`의 `disabled`는 `<a>`에서 효과가 없다. 그래서 요청 중에도 `다운로드` 링크가 활성 상태다. AC 범위 밖이라 문제는 없지만, 막을 생각이 없으면 `disabled` prop을 빼서 오해를 없앤다.
- src/hooks/use-portfolio.ts:38 — `isJobPostingNotFound`는 코드를 보지 않고 모든 404를 `notFound`로 처리한다. 지금 서버 계약에서는 문제없다. 예상하지 못한 404 코드도 "공고를 찾을 수 없어요"가 되지만, #250과 같은 방식이다.
- src/lib/portfolio-api.ts:23-30 — 다른 탭에서 먼저 삭제해 PATCH·DELETE가 404 `PORTFOLIO_NOT_FOUND`로 끝나면, 기본 문구가 뜨고 오래된 카드가 남는다. 향후 고려사항(동시 변경)에 한 줄 추가한다.
- src/pages/preparation/routes.tsx:43-49 — `portfolioSaved`와 `coverLetterSaved`는 같은 함수다. 하나로 합칠 수 있다.
- src/pages/preparation/portfolio/portfolio-editor.tsx:94 — `draft`가 `null`이면 조용히 무시한다. 폼이 먼저 검증하므로 실제로는 도달하지 않지만, 의도를 주석 한 줄로 남기면 읽기 쉽다.
