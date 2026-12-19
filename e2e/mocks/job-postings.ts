import type { Page } from '@playwright/test';

export type MockJobPosting = {
  postingPublicId: string;
  companyName: string;
  positionName: string;
  description: string;
  url?: string;
};

/** 공고 목록·등록·상세·수정 API. 목록은 서버처럼 최근 등록순이며 상태는 새로고침에도 유지된다. */
export async function mockJobPostingApis(page: Page, initial: MockJobPosting[] = []) {
  const postings = [...initial];
  const created: unknown[] = [];
  /** PATCH 요청 본문. 서버처럼 생략한 항목은 유지하고 `url: null`이면 URL을 지운다. */
  const updated: Record<string, unknown>[] = [];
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
    if (!posting)
      return route.fulfill({
        status: 404,
        json: { errorCode: 'JOB_POSTING_NOT_FOUND', message: '공고를 찾을 수 없습니다.' },
      });
    if (route.request().method() !== 'PATCH') return route.fulfill({ json: { data: posting } });
    const body = route.request().postDataJSON() as Partial<Omit<MockJobPosting, 'url'>> & {
      url?: string | null;
    };
    updated.push(body);
    const { url, ...rest } = body;
    Object.assign(posting, rest);
    if (url === null) delete posting.url;
    else if (url !== undefined) posting.url = url;
    return route.fulfill({
      json: { data: { postingPublicId: posting.postingPublicId, jdVersion: updated.length + 1 } },
    });
  });
  return { postings, created, updated };
}
