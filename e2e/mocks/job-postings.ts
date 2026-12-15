import type { Page } from '@playwright/test';

export type MockJobPosting = {
  postingPublicId: string;
  companyName: string;
  positionName: string;
  description: string;
  url?: string;
};

/** 공고 목록·등록·상세 API. 목록은 서버처럼 최근 등록순이며 상태는 새로고침에도 유지된다. */
export async function mockJobPostingApis(page: Page, initial: MockJobPosting[] = []) {
  const postings = [...initial];
  const created: unknown[] = [];
  await page.route('**/api/job-postings', (route) => {
    if (route.request().method() !== 'POST') return route.fulfill({ json: { data: postings } });
    const body = route.request().postDataJSON();
    created.push(body);
    const postingPublicId = `created-${created.length}`;
    postings.unshift({ ...body, postingPublicId });
    return route.fulfill({ json: { data: { postingPublicId } } });
  });
  await page.route('**/api/job-postings/*', (route) => {
    const id = new URL(route.request().url()).pathname.split('/').at(-1);
    const posting = postings.find(({ postingPublicId }) => postingPublicId === id);
    return posting
      ? route.fulfill({ json: { data: posting } })
      : route.fulfill({
          status: 404,
          json: { errorCode: 'JOB_POSTING_NOT_FOUND', message: '공고를 찾을 수 없습니다.' },
        });
  });
  return { postings, created };
}
