import type { Page } from '@playwright/test';

/** `GET /api/interview-reports` 응답. 리포트가 없는 공고는 서버가 내려주지 않는다. */
export const reportSummaries = [
  {
    posting_public_id: 'c846a78a-6570-4086-99d6-4f04eade05a1',
    company_name: 'Orbit Labs',
    position_name: 'UI 개발자',
    interview_count: 2,
    latest_interview_session_id: '33fa4ecb-02a6-4349-9b94-cef8d0f2c511',
  },
  {
    posting_public_id: 'c846a78a-6570-4086-99d6-4f04eade05a2',
    company_name: '위버',
    position_name: 'Platform Engineer',
    interview_count: 1,
    latest_interview_session_id: '33fa4ecb-02a6-4349-9b94-cef8d0f2c521',
  },
  {
    posting_public_id: 'c846a78a-6570-4086-99d6-4f04eade05a4',
    company_name: 'Orbit Labs',
    position_name: 'UI 개발자',
    interview_count: 1,
    latest_interview_session_id: '33fa4ecb-02a6-4349-9b94-cef8d0f2c541',
  },
];

export async function mockReportApis(page: Page, summaries = reportSummaries) {
  const requests: string[] = [];
  // 회원 화면 공통 요청 외에는 모두 기록해, 목록에서 호출한 상세 API도 검출한다.
  const reportRequest = (url: URL) =>
    url.pathname.startsWith('/api/') &&
    !url.pathname.startsWith('/api/auth/') &&
    !['/api/applicants', '/api/home/points', '/api/home/postings', '/api/resumes/master'].includes(
      url.pathname,
    );
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (reportRequest(url)) requests.push(url.pathname);
  });
  await page.route(reportRequest, (route) =>
    route.fulfill({ status: 501, json: { message: '예상하지 않은 API 요청입니다.' } }),
  );
  await page.route('**/api/interview-reports', (route) =>
    route.fulfill({ json: { data: summaries } }),
  );
  return requests;
}
