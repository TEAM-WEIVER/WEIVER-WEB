import { expect, test } from '@playwright/test';

import {
  applicationCompany,
  commonCompany,
  firstQuestion,
  fulfillData,
  latestApi,
  latestReportApi,
  latestTranscriptApi,
  latestDetail,
  latestReason,
  latestUrl,
  mockReportSessions,
  otherPosting,
  otherSession,
  postingApi,
  previousApi,
  previousDetail,
  previousReason,
  previousUrl,
  profileEmail,
  reportsApi,
  secondQuestion,
} from './mocks/report-session';

test('목록 API 한 번으로 카드를 열고 상세에서 모든 회차를 왕복한 뒤 새로고침 후 다른 공고를 연다', async ({
  page,
}) => {
  const paths = await mockReportSessions(page);
  await page.goto('/reports');
  const list = page.getByRole('list', { name: '공고별 역량 리포트' });
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(list.getByRole('listitem').first()).toContainText('2회 진행');
  expect(paths.filter((path) => path === reportsApi)).toHaveLength(1);
  expect(paths.some((path) => path.startsWith('/api/job-postings'))).toBe(false);
  const sessionsApi = `${postingApi}/interviews`;
  await list.getByRole('button', { name: /솔빛연구소.*리포트 확인하기/ }).click();
  await expect(page).toHaveURL(latestUrl);
  const summary = page.getByRole('tab', { name: /요약/ });
  await expect(summary).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toContainText(latestReason);
  await expect(page.getByText('공격적 혁신가', { exact: true })).toBeVisible();
  await expect(page.getByText(/^77(?:\s*점)?$/)).toBeVisible();
  const scorePanel = page.getByRole('complementary', { name: '선택 회차 평가 정보' });
  await expect(scorePanel.getByText('현재 프로필 기준')).toBeVisible();
  await expect(scorePanel.getByText('React', { exact: true })).toBeVisible();
  await expect(page.getByText(profileEmail, { exact: true })).toBeVisible();
  await expect(page.getByText(applicationCompany, { exact: true })).toBeVisible();
  await expect(page.getByText(commonCompany)).toHaveCount(0);
  await expect(page.getByRole('button', { name: '김예시 프로필' })).toBeVisible();
  expect(paths.filter((path) => path === '/api/applicants')).toHaveLength(1);
  const skill = page.getByRole('tab', { name: /스킬핏/ });
  const detailRequests = paths.filter((path) => path === latestApi).length;
  await skill.click();
  await expect(skill).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: /컬처핏/ }).click();
  await skill.click();
  expect(paths.filter((path) => path === latestApi)).toHaveLength(detailRequests);
  await page.getByRole('button', { name: '성장가능성 AI 스크립트 확인하기' }).click();
  const dialog = page.getByRole('dialog', { name: '성장가능성 답변 근거' });
  await expect(dialog.getByRole('listitem')).toHaveCount(2);
  await expect(dialog.getByRole('listitem').nth(0)).toContainText(secondQuestion);
  await expect(dialog.getByRole('listitem').nth(1)).toContainText(firstQuestion);
  await page.keyboard.press('Escape');
  expect(paths.filter((path) => path === latestTranscriptApi)).toHaveLength(1);

  await page.getByRole('combobox', { name: '면접 회차' }).click();
  const options = page.getByRole('option');
  await expect(options).toHaveCount(2);
  await expect(options.nth(0)).toContainText('2회차');
  await expect(options.nth(1)).toContainText('1회차');
  await options.nth(1).click();
  await expect(page).toHaveURL(previousUrl);
  await expect(page.getByText('전략적 수호자', { exact: true })).toBeVisible();
  await expect(page.getByText(/^60(?:\s*점)?$/)).toBeVisible();
  await expect(skill).toHaveAttribute('aria-selected', 'true');
  await summary.click();
  await expect(page.getByRole('tabpanel')).toContainText(previousReason);
  await expect(page.getByText(latestReason)).toHaveCount(0);

  await page.getByRole('combobox', { name: '면접 회차' }).click();
  await expect(options).toHaveCount(2);
  await page.getByRole('option', { name: /2회차/ }).click();
  await expect(page).toHaveURL(latestUrl);
  await expect(page.getByRole('tabpanel')).toContainText(latestReason);
  await expect(page.getByText(applicationCompany, { exact: true })).toBeVisible();
  await expect(page.getByText(profileEmail, { exact: true })).toBeVisible();
  expect(paths.filter((path) => path === sessionsApi)).toHaveLength(1);
  expect(paths.filter((path) => path === postingApi)).toHaveLength(0);
  expect(paths.filter((path) => path === `${postingApi}/resume`)).toHaveLength(1);
  expect(paths.filter((path) => path === '/api/applicants')).toHaveLength(1);

  expect(paths.filter((path) => path === latestReportApi)).toHaveLength(2);
  paths.length = 0;
  expect((await page.reload())?.status()).toBe(200);
  await expect(page.getByRole('tabpanel')).toContainText(latestReason);
  await expect(page.getByRole('combobox', { name: '면접 회차' })).toContainText('2회차');
  await expect(page.getByText(applicationCompany, { exact: true })).toBeVisible();
  await expect(page.getByText(profileEmail, { exact: true })).toBeVisible();
  expect(paths.filter((path) => path === sessionsApi)).toHaveLength(1);
  expect(paths.filter((path) => path === postingApi)).toHaveLength(1);
  expect(paths.filter((path) => path === `${postingApi}/resume`)).toHaveLength(1);
  expect(paths).not.toContain('/api/job-postings');
  expect(paths.some((path) => path.includes(otherPosting.postingPublicId))).toBe(false);
  const backLink = page.getByRole('link', { name: /리포트 목록/ });
  await expect(backLink).toHaveAttribute('href', '/reports');
  await backLink.click();
  await expect(page).toHaveURL('/reports');
  await expect(list.getByRole('listitem')).toHaveCount(2);
  expect(paths.filter((path) => path === reportsApi)).toHaveLength(1);

  await list.getByRole('button', { name: /은하연구소.*리포트 확인하기/ }).click();
  await expect(page).toHaveURL(`/reports/${otherSession.interview_session_id}`);
  await expect(page.getByRole('tabpanel')).toContainText('다른 공고의 평가입니다.');
  await expect(page.getByText(otherPosting.companyName, { exact: true })).toBeVisible();
  await expect(page.getByText(/등록된 경력이 없어요/)).toBeVisible();
  await expect(page.getByText(applicationCompany, { exact: true })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: '면접 회차' })).toHaveCount(0);
  await expect(page.getByText(profileEmail, { exact: true })).toBeVisible();
  expect(paths.filter((path) => path === '/api/applicants')).toHaveLength(1);
});

test('공고에 면접이 하나뿐이면 직접 접속해 요약을 읽고 회차 선택기는 숨긴다', async ({ page }) => {
  const paths = await mockReportSessions(page);
  expect((await page.goto(`/reports/${otherSession.interview_session_id}`))?.status()).toBe(200);
  await expect(page.getByRole('tabpanel')).toContainText('다른 공고의 평가입니다.');
  await expect(page.getByText(otherPosting.companyName, { exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: '면접 회차' })).toHaveCount(0);
  await expect(page.getByText('등록된 경력이 없어요', { exact: false })).toBeVisible();
  const otherApi = `/api/job-postings/${otherPosting.postingPublicId}`;
  expect(paths.filter((path) => path.startsWith('/api/job-postings')).sort()).toEqual(
    [otherApi, `${otherApi}/interviews`, `${otherApi}/resume`].sort(),
  );
});

test('리포트를 준비 중인 회차에서도 결과가 있는 이전 회차를 선택한다', async ({ page }) => {
  const paths = await mockReportSessions(page);
  // 원본 report가 남아 있어도 `/report`가 아직 없으면 리포트 없는 회차로 본다.
  await page.route(`**${latestApi}`, (route) =>
    fulfillData(route, { ...latestDetail, status: 'REPORT_REQUESTED' }),
  );
  await page.route(`**${latestReportApi}`, (route) =>
    route.fulfill({
      status: 404,
      json: { errorCode: 'DETAIL_ANALYSIS_REPORT_NOT_FOUND', message: '리포트가 아직 없어요.' },
    }),
  );
  await page.goto(latestUrl);
  await expect(page.getByText(/이 회차의 리포트를 준비하고 있어요/)).toBeVisible();
  await expect(page.getByText(latestReason)).toHaveCount(0);
  await page.getByRole('tab', { name: /스킬핏/ }).click();
  await expect(page.getByText(/이 회차의 리포트를 준비하고 있어요/)).toBeVisible();
  expect(paths).not.toContain(latestTranscriptApi);
  await page.getByRole('combobox', { name: '면접 회차' }).click();
  await page.getByRole('option', { name: /1회차/ }).click();
  await expect(page).toHaveURL(previousUrl);
  await page.getByRole('tab', { name: /요약/ }).click();
  await expect(page.getByRole('tabpanel')).toContainText(previousReason);
});

test('공고 없는 과거 세션의 평가와 목록 복귀는 제공하고 공고 자료는 요청하지 않는다', async ({
  page,
}) => {
  const paths = await mockReportSessions(page);
  await page.route(`**${previousApi}`, (route) =>
    fulfillData(route, { ...previousDetail, posting_public_id: null }),
  );
  await page.goto(previousUrl);
  await expect(page.getByRole('tabpanel')).toContainText(previousReason);
  await expect(page.getByRole('link', { name: /리포트 목록/ })).toBeVisible();
  await expect(page.getByText(profileEmail)).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: '면접 회차' })).toHaveCount(0);
  expect(paths.some((path) => path.startsWith('/api/job-postings'))).toBe(false);
});

test('인증되지 않은 상세 직접 접속은 세션을 조회하기 전에 로그인으로 이동한다', async ({
  page,
}) => {
  const paths = await mockReportSessions(page, false);
  await page.goto(latestUrl);
  await expect(page).toHaveURL('/login');
  expect(paths).not.toContain(latestApi);
  expect(paths).not.toContain('/api/applicants');
});

for (const [status, message] of [
  [403, /권한/],
  [404, /리포트를 찾을 수 없어요/],
] as const) {
  test(`상세 ${status}이면 해당 안내와 목록 복귀를 제공하고 부가 조회를 생략한다`, async ({
    page,
  }) => {
    const paths = await mockReportSessions(page);
    await page.route(`**${latestApi}`, (route) => route.fulfill({ status }));
    await page.goto(latestUrl);
    await expect(page.getByRole('alert')).toContainText(message);
    await expect(page.getByRole('link', { name: /리포트 목록/ })).toHaveAttribute(
      'href',
      '/reports',
    );
    await expect(page.getByText(profileEmail)).toHaveCount(0);
    expect(paths.some((path) => path.startsWith('/api/job-postings'))).toBe(false);
  });
}

for (const [status, message] of [
  [403, /권한/],
  [404, /리포트를 찾을 수 없어요/],
] as const) {
  test(`/report ${status}이면 원본 상세와 같은 안내를 보이고 부가 조회를 생략한다`, async ({
    page,
  }) => {
    const paths = await mockReportSessions(page);
    await page.route(`**${latestReportApi}`, (route) => route.fulfill({ status }));
    await page.goto(latestUrl);
    await expect(page.getByRole('alert')).toContainText(message);
    await expect(page.getByText(latestReason)).toHaveCount(0);
    expect(paths.some((path) => path.startsWith('/api/job-postings'))).toBe(false);
  });
}

test('/report 서버 오류의 재시도는 원본과 /report를 모두 다시 요청한다', async ({ page }) => {
  const paths = await mockReportSessions(page);
  await page.route(`**${latestReportApi}`, (route) => route.fulfill({ status: 503 }), {
    times: 1,
  });
  await page.goto(latestUrl);
  await expect(page.getByRole('alert')).toContainText('리포트를 불러오지 못했어요.');
  await page.getByRole('button', { name: /다시 시도/ }).click();
  await expect(page.getByRole('tabpanel')).toContainText(latestReason);
  expect(paths.filter((path) => path === latestApi)).toHaveLength(2);
  expect(paths.filter((path) => path === latestReportApi)).toHaveLength(2);
});

test('스크립트 실패는 근거 대화상자 안에서만 다시 시도하고 점수는 유지한다', async ({ page }) => {
  const paths = await mockReportSessions(page);
  await page.route(`**${latestTranscriptApi}`, (route) => route.fulfill({ status: 503 }), {
    times: 1,
  });
  await page.goto(latestUrl);
  await page.getByRole('tab', { name: /스킬핏/ }).click();
  await page.getByRole('button', { name: '성장가능성 AI 스크립트 확인하기' }).click();
  const dialog = page.getByRole('dialog', { name: '성장가능성 답변 근거' });
  await expect(dialog.getByRole('alert')).toContainText('근거를 불러오지 못했어요.');
  await expect(page.getByText(/^77(?:\s*점)?$/)).toBeAttached();
  await dialog.getByRole('button', { name: '다시 시도' }).click();
  await expect(dialog).toContainText(firstQuestion);
  expect(paths.filter((path) => path === latestTranscriptApi)).toHaveLength(2);
  expect(paths.filter((path) => path === latestApi)).toHaveLength(1);
});

test('스크립트 조회가 인증 만료와 재발급 실패로 끝나면 로그인으로 이동한다', async ({ page }) => {
  await mockReportSessions(page);
  await page.goto(latestUrl);
  await expect(page.getByRole('tabpanel')).toContainText(latestReason);
  await page.route(`**${latestTranscriptApi}`, (route) => route.fulfill({ status: 401 }));
  await page.route('**/api/auth/reissue', (route) => route.fulfill({ status: 401 }));
  await page.getByRole('tab', { name: /스킬핏/ }).click();
  await expect(page).toHaveURL('/login');
});

test('상세 서버 오류의 재시도는 같은 주소의 세션 결과를 복원한다', async ({ page }) => {
  const paths = await mockReportSessions(page);
  await page.route(`**${latestApi}`, (route) => route.fulfill({ status: 503 }), { times: 1 });
  await page.goto(latestUrl);
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: /다시 시도/ }).click();
  await expect(page).toHaveURL(latestUrl);
  await expect(page.getByRole('tabpanel')).toContainText(latestReason);
  expect(paths.filter((path) => path === latestApi)).toHaveLength(2);
});

test('지원서 경력만 실패하면 평가를 유지하고 경력만 다시 요청한다', async ({ page }) => {
  const paths = await mockReportSessions(page);
  const resumeApi = `${postingApi}/resume`;
  await page.route(`**${resumeApi}`, (route) => route.fulfill({ status: 503 }), { times: 1 });
  await page.goto(latestUrl);
  await expect(page.getByRole('tabpanel')).toContainText(latestReason);
  const detailRequests = paths.filter((path) => path === latestApi).length;
  await page.getByRole('button', { name: /다시 시도/ }).click();
  await expect(page.getByText(applicationCompany, { exact: true })).toBeVisible();
  expect(paths.filter((path) => path === latestApi)).toHaveLength(detailRequests);
  expect(paths.filter((path) => path === resumeApi)).toHaveLength(2);
});

test('계정 메뉴의 재시도가 헤더와 리포트의 프로필을 복원하고 로그아웃하면 둘 다 해제된다', async ({
  page,
}) => {
  const paths = await mockReportSessions(page);
  await page.route('**/api/applicants', (route) => route.fulfill({ status: 503 }), { times: 1 });
  await page.route('**/api/auth/logout', (route) => route.fulfill({ status: 204 }));
  await page.goto(latestUrl);
  await expect(page.getByRole('alert')).toContainText('프로필 조회에 실패했어요.');
  await expect(page.getByRole('tabpanel')).toContainText(latestReason);
  await page.getByRole('button', { name: '내 계정' }).click();
  await page.getByRole('menuitem', { name: '프로필 다시 불러오기' }).click();
  await expect(page.getByText(profileEmail, { exact: true })).toBeVisible();
  const account = page.getByRole('button', { name: '김예시 프로필' });
  await expect(account).toBeVisible();
  await expect(page.getByRole('menu', { includeHidden: true })).toHaveCount(0);
  expect(paths.filter((path) => path === '/api/applicants')).toHaveLength(2);
  expect(paths.filter((path) => path === latestApi)).toHaveLength(1);
  await account.click();
  await page.getByRole('menuitem', { name: '로그아웃' }).click();
  await expect(page).toHaveURL('/login');
  await expect(account).toHaveCount(0);
  await expect(page.getByText(profileEmail)).toHaveCount(0);
});

test('회차를 전환하다 인증이 만료되고 재발급도 실패하면 로그인이 필요하다', async ({ page }) => {
  await mockReportSessions(page);
  await page.goto(latestUrl);
  await expect(page.getByRole('tabpanel')).toContainText(latestReason);
  await page.route(`**${previousApi}`, (route) => route.fulfill({ status: 401 }));
  await page.route('**/api/auth/reissue', (route) => route.fulfill({ status: 401 }));
  await page.getByRole('combobox', { name: '면접 회차' }).click();
  await page.getByRole('option', { name: /1회차/ }).click();
  await expect(page).toHaveURL('/login');
  await expect(page.getByText(latestReason)).toHaveCount(0);
  await expect(page.getByText(profileEmail)).toHaveCount(0);
});

test('잘못된 형식의 세션 주소는 조회 없이 미존재 안내와 목록 링크를 표시한다', async ({ page }) => {
  const paths = await mockReportSessions(page);
  expect((await page.goto('/reports/not-a-session-id'))?.status()).toBe(200);
  await expect(page.getByRole('alert')).toContainText(/리포트를 찾을 수 없어요/);
  await expect(page.getByRole('link', { name: /리포트 목록/ })).toHaveAttribute('href', '/reports');
  expect(paths.some((path) => path.startsWith('/api/interviews/'))).toBe(false);
  expect(paths.some((path) => path.startsWith('/api/job-postings'))).toBe(false);
});

test('홈·리포트 목록·상세는 서버에 없는 홈 API를 부르지 않고 실패 응답도 없다', async ({
  page,
}) => {
  const paths = await mockReportSessions(page);
  const failures: string[] = [];
  page.on('response', (response) => {
    const { pathname } = new URL(response.url());
    if (pathname.startsWith('/api/') && response.status() >= 400)
      failures.push(`${response.request().method()} ${pathname} ${response.status()}`);
  });

  await page.goto('/home');
  await expect(page.getByRole('list', { name: '준비 중인 공고 목록' })).toBeVisible();
  await expect(page.getByRole('banner').getByLabel('포인트 준비 중')).toBeVisible();
  await page.goto('/reports');
  await expect(page.getByRole('list', { name: '공고별 역량 리포트' })).toBeVisible();
  await expect(page.getByRole('banner').getByLabel('포인트 준비 중')).toBeVisible();
  await page.goto(latestUrl);
  await expect(page.getByRole('tabpanel')).toContainText(latestReason);
  await expect(page.getByRole('banner').getByLabel('포인트 준비 중')).toBeVisible();

  expect(paths).toContain('/api/job-postings');
  expect(paths.filter((path) => path.startsWith('/api/home/'))).toEqual([]);
  expect(failures).toEqual([]);
});
