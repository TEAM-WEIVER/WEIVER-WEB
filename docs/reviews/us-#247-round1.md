# US 리뷰 — #247 Round 1

> Claude 단독 검토 (Codex·Gemini 토론 미실시)

대상: `docs/plans/247-job-posting-api.md`. 코드와 대조한 정적 검토이며 테스트는 실행하지 않았고, API 계약 표는 백엔드 명세와 대조하지 않았다.

## 판정: 재작성 필요

## Critical

- [ ] 없음

## Major

- [ ] **AC11 — 화면 사용 중 만료되면 로그인으로 가지 않는 경우가 있다.** 최초 진입(메모리에 토큰 없음)은 `ProtectedRouteGuard`가 재발급 실패를 모두 로그인으로 보낸다. 토큰이 있는 상태의 SPA 이동은 가드를 통과하고, API 401 후 재발급이 401/403이면 `clearAccessToken()`으로 이동하지만 5xx·네트워크 오류·타임아웃이면 role이 남아 `다시 시도` 오류 화면에 머문다. Given에 두 경로와 실패 종류를 명시하고, 모두 로그인 이동이 목표라면 `isReissueFailure` 처리(`src/pages/reports/detail/route.tsx`의 `needsLogin` 참고)를 구성에 추가해야 한다. 401/403만 대상이면 AC를 그렇게 좁힌다.
- [ ] **영향 파일 누락 — `postings` 제거 시 타입 검사·테스트·mock 모드가 깨진다.** `구성`·`검증`에 다음을 추가해야 한다.
  - `src/mocks/handlers/home.ts`: `/api/home/postings`가 `state.postings`를 읽는다. `POST /api/job-postings` mock이 없어 등록은 501이 되고, `src/mocks/handlers/report-detail.ts`의 상세 조회는 fixture만 반환해 새로 등록한 공고를 찾지 못한다.
  - `src/store/preparation-store.ts`의 `saveResume`: `previous.postings.some(...)` 검사를 없애지 않으면 모든 공고 이력서 저장이 실패한다. `구성`의 제거 목록에 이 검사가 없다.
  - `src/store/__tests__/preparation-store.test.ts`, `src/lib/__tests__/auth-token.test.ts`: 제거 대상 액션(`registerPosting`, `deletePosting`)을 사용한다.
  - `e2e/interview-preparation.spec.ts`: sessionStorage에 `guide-posting`을 심는다. API mock으로 바꾸지 않으면 면접 준비 테스트가 공고를 찾지 못한다. 문서에는 `preparation.spec.ts`만 있다.
  - `e2e/preparation.spec.ts`의 수정·삭제 시나리오, `다른 공고` 추가 시드는 mock 교체 외에 삭제·재작성이 필요하다.
  - `검증`에 `pnpm test`, `pnpm build`가 없다.
- [ ] **AC10 — 서류·마스터본·면접 준비 화면의 로딩·오류·404 AC가 없다.** 조회가 비동기가 되면 `PreparationDocumentRoute`, `MasterResumeRoute`(`?postingId=`), `InterviewPreparationContent`가 현재의 `!posting` 판정으로는 로딩 중에 "찾을 수 없어요"를 보이거나 마스터본으로 잘못 이동할 수 있다. 화면별 로딩, 404, 일반 오류+재시도 결과를 정의해야 한다.
- [ ] **AC10 — 여러 행동이 섞이고 대상 화면이 모호하다.** 서류 작성(이력서·자기소개서·포트폴리오), 마스터본 선행 분기, 면접 준비를 나눠야 테스트를 작성할 수 있다. AC3(오류 표시 / 재시도 성공)도 분리 권고.
- [ ] **AC6–8 — 상세 화면 사이드바의 목록 조회가 빠졌다.** `PreparationDetailPage`는 `postings`가 필수라 `GET /api/job-postings`도 호출해야 한다. API 표에는 단건 조회만 있고, 목록 로딩·실패 시 동작이 없다. 빈 배열을 넘기면 "등록된 공고가 없어요."가 잘못 보인다.
- [ ] **AC4–5 — 255자 제한이 화면 검증에 없다.** `src/schemas/job-posting.ts`에 `max(255)`가 없어 초과 입력은 일반 실패 문구만 보인다. 경계값 AC를 추가하고 스키마를 영향 파일에 넣어야 한다.
- [ ] **AC6 — 원문 URL이 없는 공고의 AC가 없다.** 등록 시 `url`을 생략하므로 응답에서 `null` 또는 필드 부재가 올 수 있다. `sourceUrl` 변환 규칙과 링크 미표시 결과를 정의해야 한다.
- [ ] **AC9 — `준비 중` 안내를 사용자가 볼 수 없다.** 기존 버튼은 `title`만 붙이는데 `Button`에 `disabled:pointer-events-none`이 있어 비활성 상태에서 툴팁이 뜨지 않는다. 보이는 문구 또는 다른 안내 방식을 정해야 한다.
- [ ] **수정 주소 접근의 AC가 없다.** `구성`의 "`/edit` 진입 시 상세로 이동"은 동작인데 AC에 없다. 없는 ID일 때의 결과도 함께 정의한다.

## Minor

- [ ] `useApiResource`는 `load`가 effect 의존성이므로 ID별 로더를 `useCallback`으로 고정해야 한다(아니면 반복 요청). 공고 전환 직후 한 프레임은 이전 데이터가 남으므로 `key={postingId}` 등을 고려한다.
- [ ] 면접 진행 중 공고 조회 상태가 `loading`으로 바뀌면 `InterviewSession`이 해제될 수 있다. 시작 후에는 조회한 값을 유지한다는 점을 적어두면 좋다.
- [ ] `src/lib/report-detail-api.ts`의 `loadReportPosting`이 같은 단건 API를 이미 호출한다. 재사용 여부를 검토한다.
- [ ] 사용자 이야기의 "다른 기기" 범위는 공고에만 해당한다. 서류 임시 데이터는 탭 단위이고 로그아웃·세션 만료 시 지워진다는 점을 `범위 밖`에 적는 편이 명확하다.
- [ ] 확인 필요: UUID 형식이 아닌 ID에 서버가 404가 아닌 400을 주면 AC7 대신 AC8 화면이 된다.
