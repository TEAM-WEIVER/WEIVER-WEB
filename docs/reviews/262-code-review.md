# 코드 리뷰 — #262 Round 1

대상: `feat/#262` 미커밋 변경(`git diff` + 미추적 기획 문서). 기준: `docs/plans/262-job-posting-edit.md` AC1~AC8.

## 판정: PASS

Critical·Major 없음. 아래 Minor는 머지 전에 고칠 필요가 없고, 사람이 판단하면 됩니다.

### 확인 결과 요약

| 중점                   | 결과                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| AC1~AC8 충족           | 충족. 상세 `onEdit` 연결(routes.tsx:156), 수정 라우트 로딩·404·오류 분기(routes.tsx:178-179), 변경 없음 시 요청 생략(job-posting-api.ts:99-100), URL 비움 → `url: null`(job-posting-api.ts:88), 실패 시 `role="alert"`·입력 유지·`fieldset disabled`(기존 `JobPostingForm`), 취소·뒤로 → 상세(routes.tsx:185). e2e·스토리·유닛이 AC마다 하나 이상 있음             |
| trim 비교·요청 본문    | 정확. zod가 폼 값을 이미 trim하고, `toJobPostingUpdateBody`는 서버 값도 trim해 비교함. 공백만 있는 회사명·포지션명·본문은 zod `min(1)`에서 막혀 서버 400을 유발하지 않음. URL `' '`는 trim 후 `''`가 되어 기존 URL이 있으면 `url: null`, 없으면 변경 없음으로 처리됨. 보내는 값도 trim된 값이라 서버 공백 검증에 걸리지 않음. `{}`는 `null` 반환으로 전송되지 않음 |
| 저장 중 이탈·늦은 응답 | 처리됨. `mounted` ref와 pathname 비교로 이탈 후 이동을 막음(routes.tsx:193). 20초 deadline으로 대기 상태가 풀림                                                                                                                                                                                                                                                    |
| 저장 후 데이터 최신성  | 문제 없음. 상세·목록·홈은 모두 `useApiResource`로 마운트 때마다 다시 조회하고, 클라이언트 캐시나 스토어에 공고를 두지 않음. 수정 라우트와 상세 라우트는 다른 컴포넌트라 복귀 시 새로 마운트됨                                                                                                                                                                      |
| 401                    | 재발급이 401·403으로 실패하면 `clearAccessToken` → role 해제 → `ProtectedRouteGuard`가 로그인으로 이동. 기존 공통 동작 그대로임                                                                                                                                                                                                                                    |
| MSW·e2e mock           | 서버 규칙(생략 유지, `url: null` 삭제, 404 `JOB_POSTING_NOT_FOUND`, `{}`·공백·NUL·255자 초과 400, 응답 `{postingPublicId, jdVersion}`)과 일치. 새 핸들러는 catch-all보다 앞에 있음                                                                                                                                                                                 |
| 타입·컨벤션            | `any` 없음. 파일명·네이밍 규칙 준수. 민감 정보 저장 없음                                                                                                                                                                                                                                                                                                           |

## Critical

(없음)

## Major

(없음)

## Minor

- `src/pages/preparation/routes.tsx:188-191` — 20초 deadline에 걸려 클라이언트는 실패로 보이지만 서버는 PATCH를 이미 반영했을 수 있습니다. 이때 다시 저장하면 처음 조회한 `posting`을 기준으로 본문을 다시 만들어, 같은 변경을 한 번 더 보내고 jdVersion이 두 번 오를 수 있습니다. 데이터가 틀어지지는 않으니 지금은 그대로 두고, 향후 고려사항의 "경쟁 조건" 항목에 함께 적어 두길 권합니다.
- `src/pages/preparation/routes.tsx:187,193` — 이탈 판단에 `window.location.pathname`을 직접 읽습니다. 동작에는 문제가 없지만 라우터 상태와 따로 놉니다. `useParams`의 `postingId`를 ref에 담아 `posting.id`와 비교하면 라우터 기준으로 같은 판단을 할 수 있습니다. 선택 사항입니다.
- `src/pages/preparation/routes.tsx:188` — `PreparationNewRoute`(`createJobPosting`)는 deadline 없이 호출하고 수정만 `requestWithDeadline`을 씁니다. 의도한 차이라면 주석 한 줄을 남기고, 아니면 등록·수정 중 한쪽으로 맞추는 것을 고려하세요.
- `src/mocks/handlers/home.ts:213-216` — MSW는 없는 공고 확인(404)을 본문 검증(400)보다 먼저 합니다. Spring의 `@Valid @RequestBody`는 서비스 로직보다 먼저 실행되므로, 서버에서는 없는 공고에 잘못된 본문을 보내면 400이 먼저 납니다. 클라이언트는 둘 다 같은 오류 문구를 보여서 화면 영향은 없습니다. 맞추려면 `isJobPostingUpdate` 검사를 `isPosting` 앞으로 옮기세요.
- `src/mocks/handlers/home.ts:151` — URL 검증이 `URL.canParse`라 앞뒤 공백이 있는 URL도 통과합니다. Hibernate `@URL` 결과와 다를 수 있지만 클라이언트는 trim한 값만 보내므로 실제로 생기지 않는 경우입니다. 참고만 하세요.
- `e2e/mocks/job-postings.ts:39` — e2e mock PATCH는 본문 검증(`{}`·공백 → 400)을 하지 않습니다. 테스트가 `updated[]` 본문을 직접 단언하므로 지금은 충분합니다. 클라이언트가 실수로 `{}`를 보내는 회귀를 e2e에서도 잡고 싶다면 빈 본문일 때 400을 돌려주세요.
- `src/pages/preparation/_components/job-posting-form.stories.tsx` — 기획의 "edit 모드 스토리가 없으면 추가" 항목이 반영되지 않았습니다. `edit/page.stories.tsx`가 edit 모드를 충분히 다루므로 기획 문서에서 이 항목을 빼도 됩니다.
- 저장 중 이탈(늦은 응답 시 이동하지 않음)을 검증하는 테스트가 없습니다. AC에는 없지만 기획의 상태 관리 항목에 적힌 동작이므로, e2e에서 PATCH 응답을 지연시키고 헤더 링크로 이동한 뒤 URL이 그대로인지 확인하는 테스트 1개를 추가하는 것을 고려하세요.
- PATCH 도중 401(재발급 실패) 시 로그인으로 이동하는지 수정 화면 전용 e2e는 없습니다. 공통 동작(AC10 루프)으로 이미 검증되므로 선택 사항입니다.
