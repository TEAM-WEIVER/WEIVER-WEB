import type { Page } from '@playwright/test';
import type { ResumeDraft } from '../../src/pages/preparation/resume/_model/resume-sections';

export async function mockHomeApis(page: Page, initialDraft: ResumeDraft | null = null) {
  let draft = initialDraft;
  await page.route('**/api/resumes/master', async (route) => {
    if (route.request().method() === 'PUT') draft = route.request().postDataJSON().draft;
    return route.fulfill({ json: { data: { draft } } });
  });
  // 홈만 여는 spec의 기본 공고 목록. 공고 mock(`mockJobPostingApis`)을 나중에 등록하면 그쪽이 우선한다.
  await page.route('**/api/job-postings', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: { data: [] } }) : route.fallback(),
  );
}
