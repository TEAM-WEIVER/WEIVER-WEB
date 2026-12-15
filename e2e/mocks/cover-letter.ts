import type { Page } from '@playwright/test';

export type MockEssayItem = { question: string; answer: string };
export type MockEssay = { status: 'EMPTY' | 'DRAFT' | 'FINAL'; items: MockEssayItem[] };

/**
 * 공고별 자기소개서 조회·저장 API. 저장 결과는 새로고침에도 유지한다.
 * 없는 공고(`knownPostingIds`에 없는 ID)는 404로 응답한다.
 */
export async function mockCoverLetterApis(
  page: Page,
  knownPostingIds: () => string[],
  initial: Record<string, MockEssay> = {},
) {
  const essays: Record<string, MockEssay> = structuredClone(initial);
  const puts: { postingId: string; body: { items: MockEssayItem[] } }[] = [];
  await page.route('**/api/job-postings/*/essay', (route) => {
    const postingId = new URL(route.request().url()).pathname.split('/').at(-2)!;
    if (!knownPostingIds().includes(postingId))
      return route.fulfill({
        status: 404,
        json: { errorCode: 'JOB_POSTING_NOT_FOUND', message: '공고를 찾을 수 없습니다.' },
      });
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON();
      puts.push({ postingId, body });
      essays[postingId] = { status: 'FINAL', items: body.items };
    }
    const { status, items } = essays[postingId] ?? { status: 'EMPTY', items: [] };
    return route.fulfill({ json: { data: { status, hasFinal: status === 'FINAL', items } } });
  });
  return { essays, puts };
}
