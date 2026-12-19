import { mockCoverLetterApis, type MockEssay } from './mocks/cover-letter';
import { mockHomeApis } from './mocks/home-api';
import { mockJobPostingApis, type MockJobPosting } from './mocks/job-postings';
import { mockDownloadUrl, mockPortfolioApis, type MockPortfolio } from './mocks/portfolio';
import { mockReportApis } from './mocks/report-api';
import { expect, test, type Page } from '@playwright/test';

const posting = {
  id: 'posting-1',
  companyName: '위버',
  positionName: '프론트엔드 개발자',
  sourceUrl: '',
  content: 'React 서비스 개발',
};
const serverPosting: MockJobPosting = {
  postingPublicId: posting.id,
  companyName: posting.companyName,
  positionName: posting.positionName,
  description: posting.content,
};
const otherPosting: MockJobPosting = {
  ...serverPosting,
  postingPublicId: 'posting-2',
  companyName: '다른 기업',
};
const education = {
  level: '대학교 (4년제)',
  school: '위버대학교',
  major: '컴퓨터공학',
  grade: '4.1',
  gradeScale: '4.5',
  startMonth: '2020.03',
  endMonth: '2024.02',
  status: '졸업',
};
const masterResume = { education: [education], career: [], certifications: [], awards: [] };

async function mockMember(
  page: Page,
  withMaster = false,
  postings: MockJobPosting[] = [serverPosting],
  essays: Record<string, MockEssay> = {},
  portfolios: Record<string, MockPortfolio> = {},
) {
  await mockHomeApis(page, withMaster ? masterResume : null);
  const api = await mockJobPostingApis(page, postings);
  const postingIds = () => api.postings.map(({ postingPublicId }) => postingPublicId);
  const essay = await mockCoverLetterApis(page, postingIds, essays);
  const portfolio = await mockPortfolioApis(page, postingIds, portfolios);
  await page.addInitScript(
    (master) => {
      sessionStorage.setItem('weiver.auth.role', 'APPLICANT');
      if (!sessionStorage.getItem('weiver.preparation.drafts')) {
        sessionStorage.setItem(
          'weiver.preparation.drafts',
          JSON.stringify({
            version: 1,
            state: { masterResume: master, resumes: {} },
          }),
        );
      }
    },
    withMaster ? masterResume : undefined,
  );
  await page.route('**/api/auth/csrf', (route) =>
    route.fulfill({ json: { data: { csrfToken: 'mock-csrf' } } }),
  );
  await page.route('**/api/auth/reissue', (route) =>
    route.fulfill({ json: { data: { accessToken: 'mock-token' } } }),
  );
  await page.route('**/api/applicants', (route) =>
    route.fulfill({ json: { data: { ApplicantDTO: { name: '김위버' } } } }),
  );
  return { ...api, essay, portfolio };
}

async function registerPosting(page: Page, companyName = '새 공고') {
  await page.getByLabel('회사명 *', { exact: true }).fill(companyName);
  await page.getByLabel('포지션명 *', { exact: true }).fill('프론트엔드 개발자');
  await page
    .getByRole('textbox', { name: '채용 공고 내용 *', exact: true })
    .fill('React 서비스 개발');
  await page.getByRole('button', { name: '공고 등록하기' }).click();
  // 등록 응답 전의 `/preparation/new`를 상세 주소로 읽지 않는다.
  await expect(page).toHaveURL(/\/preparation\/(?!new$)[^/]+$/);
  return new URL(page.url()).pathname;
}

test('리포트가 있는 공고가 없으면 빈 리포트를 표시하고 목록 API만 한 번 호출한다', async ({
  page,
}) => {
  await mockMember(page);
  const requests = await mockReportApis(page, []);
  await page.goto('/reports');
  await expect(page.getByText('아직 확인할 역량 리포트가 없어요.')).toBeVisible();
  await expect(page.getByRole('list', { name: '공고별 역량 리포트' })).toHaveCount(0);
  expect(requests).toEqual(['/api/interview-reports']);
});

test('홈에서 역량 리포트로 이동하고 새로고침해도 선택한 탭을 유지한다', async ({ page }) => {
  await mockMember(page);
  await mockReportApis(page);
  await page.goto('/home');
  const nav = page.getByRole('navigation', { name: '주 메뉴' });
  await expect(nav.getByRole('link')).toHaveText(['홈', '지원준비', '역량 리포트']);
  const reportLink = nav.getByRole('link', { name: '역량 리포트' });
  await reportLink.click();
  await expect(page).toHaveURL('/reports');
  await expect(page.getByRole('heading', { level: 1, name: '역량 리포트' })).toBeVisible();
  expect((await page.reload())?.status()).toBe(200);
  await expect(reportLink).toHaveAttribute('aria-current', 'page');
  const footer = page.getByRole('contentinfo');
  await expect(footer.getByRole('button', { name: '이용약관' })).toBeVisible();
  await expect(footer.getByRole('button', { name: '개인정보처리방침' })).toBeVisible();
  const list = page.getByRole('list', { name: '공고별 역량 리포트' });
  await expect(
    list.getByRole('button', { name: '위버 Platform Engineer 리포트 확인하기' }),
  ).toBeVisible();
  await footer.getByRole('button', { name: '고객지원' }).click();
  await expect(page).toHaveURL('/support');
});

test('비로그인 사용자가 역량 리포트 주소를 열면 로그인으로 이동한다', async ({ page }) => {
  const requests = await mockReportApis(page);
  await page.goto('/reports');
  await expect(page).toHaveURL('/login');
  expect(requests).toEqual([]);
});

test('회원 세션 복구에 실패하면 리포트 목록을 조회하지 않고 로그인으로 이동한다', async ({
  page,
}) => {
  await mockMember(page);
  const requests = await mockReportApis(page);
  await page.route('**/api/auth/reissue', (route) => route.fulfill({ status: 401 }));
  await page.goto('/reports');
  await expect(page).toHaveURL('/login');
  expect(requests).toEqual([]);
});

test('리포트 헤더는 포인트가 보이는 너비에서만 조회 없이 준비 중을 보인다', async ({ page }) => {
  await mockMember(page);
  const requests = await mockReportApis(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/reports');
  await expect(
    page.getByRole('button', { name: '위버 Platform Engineer 리포트 확인하기' }),
  ).toBeVisible();
  await expect(page.getByLabel('포인트 준비 중')).toHaveCount(0);
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(page.getByRole('banner').getByLabel('포인트 준비 중')).toBeVisible();
  expect(requests.filter((path) => path.startsWith('/api/home/'))).toEqual([]);
});

test('목록 API 한 번으로 리포트 세션 수를 표시하고 회사·포지션 검색에 추가 요청이 없다', async ({
  page,
}) => {
  await mockMember(page);
  const requests = await mockReportApis(page);
  await page.goto('/reports');
  const list = page.getByRole('list', { name: '공고별 역량 리포트' });
  const cards = list.getByRole('listitem');
  await expect(cards).toHaveCount(3);
  await expect(list.getByRole('heading', { level: 2 })).toHaveText([
    'UI 개발자',
    'Platform Engineer',
    'UI 개발자',
  ]);
  await expect(cards.nth(0)).toContainText('2회 진행');
  await expect(cards.nth(1)).toContainText('1회 진행');
  await expect(cards.nth(2)).toContainText('1회 진행');
  await expect(page.getByText('공개채용')).toHaveCount(0);
  await expect(page.getByText(/예시 공고/)).toHaveCount(0);

  const search = page.getByRole('searchbox');
  await search.fill('  bIt La  ');
  await expect(cards).toHaveCount(2);
  await expect(list.getByText('Orbit Labs', { exact: true })).toHaveCount(2);
  await search.fill('  FoRm enG  ');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('위버');
  await search.fill('일치하지 않는 검색어');
  await expect(cards).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: '검색 결과가 없어요.' })).toBeVisible();
  await search.clear();
  await expect(cards).toHaveCount(3);
  await expect(page.getByText(/예시 공고/)).toHaveCount(0);
  expect(requests).toEqual(['/api/interview-reports']);
});

test('리포트 카드는 1440px에서 3열, 390px에서 1열이며 키보드로 접근할 수 있다', async ({
  page,
}) => {
  await mockMember(page);
  await mockReportApis(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/reports');
  const list = page.getByRole('list', { name: '공고별 역량 리포트' });
  const cards = list.getByRole('listitem');
  await expect(cards).toHaveCount(3);
  const cardGrid = () =>
    cards.evaluateAll((items) => {
      const bounds = items.map((item) => item.getBoundingClientRect());
      return {
        columns: new Set(bounds.map(({ left }) => left)).size,
        rows: new Set(bounds.map(({ top }) => top)).size,
      };
    });
  await expect.poll(cardGrid).toEqual({ columns: 3, rows: 1 });
  await page.getByRole('searchbox').focus();
  for (const [index, name] of [
    'Orbit Labs UI 개발자 리포트 확인하기',
    '위버 Platform Engineer 리포트 확인하기',
    'Orbit Labs UI 개발자 리포트 확인하기',
  ].entries()) {
    await page.keyboard.press('Tab');
    await expect(cards.nth(index).getByRole('button', { name, exact: true })).toBeFocused();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(cardGrid).toEqual({ columns: 1, rows: 3 });
});

test('목록 응답을 기다리는 동안 검색을 비활성화하고 응답 뒤 카드를 표시한다', async ({ page }) => {
  await mockMember(page);
  const requests = await mockReportApis(page);
  const listResponse = Promise.withResolvers<void>();
  await page.route('**/api/interview-reports', async (route) => {
    await listResponse.promise;
    await route.fallback();
  });
  const loading = page.getByRole('status').filter({ hasText: '역량 리포트를 불러오고 있어요.' });
  try {
    await page.goto('/reports');
    await expect.poll(() => requests).toEqual(['/api/interview-reports']);
    await expect(loading).toBeVisible();
    await expect(page.getByRole('searchbox')).toBeDisabled();
    await expect(page.getByRole('list', { name: '공고별 역량 리포트' })).toHaveCount(0);
  } finally {
    listResponse.resolve();
  }
  await expect(
    page.getByRole('button', { name: '위버 Platform Engineer 리포트 확인하기' }),
  ).toBeVisible();
  await expect(page.getByRole('searchbox')).toBeEnabled();
  expect(requests).toEqual(['/api/interview-reports']);
});

test('목록 조회 실패 후 재시도하면 목록을 다시 읽어 면접 횟수를 복구한다', async ({ page }) => {
  await mockMember(page);
  const requests = await mockReportApis(page);
  await page.route(
    '**/api/interview-reports',
    (route) => route.fulfill({ status: 500, json: { message: '조회 실패' } }),
    { times: 1 },
  );
  await page.goto('/reports');
  const alert = page.getByRole('alert').filter({ hasText: '역량 리포트를 불러오지 못했어요.' });
  await expect(alert).toBeVisible();
  await expect(page.getByRole('list', { name: '공고별 역량 리포트' })).toHaveCount(0);
  await expect(page.getByText('아직 확인할 역량 리포트가 없어요.')).toHaveCount(0);
  const retry = alert.getByRole('button', { name: '다시 시도' });
  await expect(retry).toBeEnabled();
  await retry.click();
  const cards = page.getByRole('list', { name: '공고별 역량 리포트' }).getByRole('listitem');
  await expect(cards).toHaveCount(3);
  await expect(cards.first()).toContainText('2회 진행');
  await expect(alert).toHaveCount(0);
  expect(requests).toEqual(['/api/interview-reports', '/api/interview-reports']);
});

test('목록 조회가 재발급 뒤에도 401이면 로그인으로 이동한다', async ({ page }) => {
  await mockMember(page);
  const requests = await mockReportApis(page);
  await page.route('**/api/interview-reports', (route) =>
    route.fulfill({ status: 401, json: { message: '로그인이 필요해요.' } }),
  );
  await page.goto('/reports');
  await expect(page).toHaveURL('/login');
  expect(requests.filter((path) => path === '/api/interview-reports').length).toBeGreaterThan(0);
});

test('홈은 공고 목록 API 한 번으로 앞의 3개와 전체 수를 보이고 선택한 공고 상세로 이동한다', async ({
  page,
}) => {
  const postings = [
    serverPosting,
    otherPosting,
    { ...serverPosting, postingPublicId: 'posting-3', companyName: '세 번째 기업' },
    { ...serverPosting, postingPublicId: 'posting-4', companyName: '네 번째 기업' },
  ];
  await mockMember(page, false, postings);
  const reads: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path === '/api/job-postings' || path.startsWith('/api/home/')) reads.push(path);
  });
  await page.goto('/home');
  const cards = page.getByRole('list', { name: '준비 중인 공고 목록' }).getByRole('listitem');
  await expect(cards).toHaveCount(3);
  await expect(cards.getByRole('heading', { level: 3 })).toHaveText(
    postings.slice(0, 3).map(({ positionName }) => positionName),
  );
  await expect(cards.nth(1)).toContainText('다른 기업');
  await expect(cards.nth(2)).toContainText('세 번째 기업');
  await expect(page.getByText('네 번째 기업')).toHaveCount(0);
  await expect(cards.first()).not.toContainText(/지원서류|AI 모의면접/);
  await expect(page.getByRole('button', { name: '전체 보기 (4)' })).toBeVisible();
  expect(reads).toEqual(['/api/job-postings']);
  await cards
    .first()
    .getByRole('button', { name: '위버 프론트엔드 개발자 이어서 준비하기' })
    .click();
  await expect(page).toHaveURL('/preparation/posting-1');
  const detail = page.getByRole('main');
  await expect(detail.getByText(posting.companyName, { exact: true })).toBeVisible();
  await expect(detail.getByRole('heading', { name: posting.positionName, level: 1 })).toBeVisible();
});

test('홈 공고가 없으면 빈 안내와 공고 등록을 보이고, 조회 실패는 공고 섹션에서만 다시 시도한다', async ({
  page,
}) => {
  await mockMember(page, false, []);
  await page.goto('/home');
  const section = page.getByRole('region', { name: '준비 중인 지원 공고' });
  await expect(section.getByText(/아직 준비 중인 지원 공고가 없어요/)).toBeVisible();
  await section.getByRole('button', { name: '공고 등록' }).click();
  await expect(page).toHaveURL('/preparation/new');

  let reads = 0;
  await page.route('**/api/job-postings', (route) =>
    ++reads === 1 ? route.fulfill({ status: 500 }) : route.fallback(),
  );
  await page.goto('/home');
  await expect(section.getByRole('alert')).toHaveText('지원 공고 정보를 불러오지 못했어요.');
  await expect(page.getByRole('region', { name: '공통 이력서' }).getByText('미작성')).toBeVisible();
  await expect(
    page.getByRole('region', { name: '내 포인트' }).getByText('포인트 기능을 준비 중이에요.'),
  ).toBeVisible();
  await section.getByRole('button', { name: '지원 공고 다시 불러오기' }).click();
  await expect(section.getByText(/아직 준비 중인 지원 공고가 없어요/)).toBeVisible();
  await expect(section.getByRole('alert')).toHaveCount(0);
  expect(reads).toBe(2);
});

async function seedIndependentDocuments(page: Page) {
  await page.goto('/preparation');
  await page.evaluate((master) => {
    const data = JSON.parse(sessionStorage.getItem('weiver.preparation.drafts')!);
    data.state.resumes = {
      'posting-1': { ...master, education: [{ ...master.education[0], school: '공고 A 학교' }] },
      'posting-2': { ...master, education: [{ ...master.education[0], school: '공고 B 학교' }] },
    };
    sessionStorage.setItem('weiver.preparation.drafts', JSON.stringify(data));
  }, masterResume);
}

test('공고 저장본을 우선 표시하고 마스터본 덮어쓰기는 확인·저장 후에만 반영한다', async ({
  page,
}) => {
  await mockMember(page, true, [serverPosting, otherPosting]);
  await seedIndependentDocuments(page);
  await page.goto('/preparation/posting-1/resume');
  await expect(page.getByRole('heading', { name: /공고 A 학교/ })).toBeVisible();
  await page
    .getByRole('button', { name: '대학교 (4년제) · 공고 A 학교 · 컴퓨터공학 수정' })
    .click();
  await page.getByRole('textbox', { name: '학교명', exact: true }).fill('저장 전 A 편집');
  const load = page.getByRole('button', { name: '마스터본 불러오기', exact: true });
  await load.click();
  await page.getByRole('alertdialog').getByRole('button', { name: '취소', exact: true }).click();
  await expect(page.getByRole('textbox', { name: '학교명', exact: true })).toHaveValue(
    '저장 전 A 편집',
  );
  await expect(load).toBeFocused();
  await load.click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: '불러오기', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: /위버대학교/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: /공고 A 학교/ })).toBeVisible();
  await load.click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: '불러오기', exact: true })
    .click();
  await page.getByRole('button', { name: '임시 저장', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: /위버대학교/ })).toBeVisible();
  await page.goto('/preparation/posting-2/resume');
  await expect(page.getByRole('heading', { name: /공고 B 학교/ })).toBeVisible();
});

test('마스터본이 없어져도 독립 저장한 공고 이력서는 계속 편집할 수 있다', async ({ page }) => {
  await mockMember(page);
  await seedIndependentDocuments(page);
  await page.goto('/preparation/posting-1/resume');
  await expect(page).toHaveURL('/preparation/posting-1/resume');
  await expect(page.getByRole('heading', { name: /공고 A 학교/ })).toBeVisible();
  await expect(page.getByRole('button', { name: '마스터본 불러오기', exact: true })).toBeDisabled();
});

test('자기소개서와 포트폴리오도 공고별로 편집·저장하며 서류 이동에서 공고 ID를 유지한다', async ({
  page,
}) => {
  await mockMember(page, true, [serverPosting, otherPosting], {
    'posting-1': { status: 'FINAL', items: [{ question: '공고 A 지원동기', answer: 'A의 답변' }] },
    'posting-2': { status: 'FINAL', items: [{ question: '공고 B 지원동기', answer: 'B의 답변' }] },
  });
  await seedIndependentDocuments(page);
  await page.goto('/preparation/posting-1/cover-letter');
  await expect(page.getByRole('heading', { name: '공고 A 지원동기', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '공고 A 지원동기 수정', exact: true }).click();
  await page
    .getByRole('textbox', { name: '자기소개서 본문 내용 *', exact: true })
    .fill('A의 수정 답변');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByText('저장했어요.')).toBeVisible();
  await page
    .getByRole('navigation', { name: '작성 필요 서류' })
    .getByRole('button', { name: /포트폴리오/ })
    .click();
  await expect(page).toHaveURL('/preparation/posting-1/portfolio');
  await page.getByLabel('포트폴리오 PDF 파일').setInputFiles({
    name: '공고-A.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 mock'),
  });
  await page
    .getByRole('form', { name: '포트폴리오 등록', exact: true })
    .getByRole('button', { name: '저장', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: '공고-A', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /공고 상세/ }).click();
  await page
    .getByRole('navigation', { name: '지원 공고 빠르게 보기' })
    .getByRole('button', { name: /다른 기업/ })
    .click();
  await page.getByRole('button', { name: '자기소개서 수정하기' }).click();
  await expect(page).toHaveURL('/preparation/posting-2/cover-letter');
  await expect(page.getByText('B의 답변', { exact: true })).toBeVisible();
  await expect(page.getByText('A의 수정 답변', { exact: true })).toHaveCount(0);
  await page
    .getByRole('navigation', { name: '작성 필요 서류' })
    .getByRole('button', { name: /포트폴리오/ })
    .click();
  await expect(page).toHaveURL('/preparation/posting-2/portfolio');
  await expect(page.getByText('등록한 포트폴리오가 없어요.')).toBeVisible();
  await expect(page.getByRole('heading', { name: '공고-A', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: /공고 상세/ }).click();
  await page
    .getByRole('navigation', { name: '지원 공고 빠르게 보기' })
    .getByRole('button', { name: /위버/ })
    .click();
  await page.getByRole('button', { name: '포트폴리오 수정하기' }).click();
  await expect(page.getByRole('heading', { name: '공고-A', exact: true })).toBeVisible();
  await page
    .getByRole('navigation', { name: '작성 필요 서류' })
    .getByRole('button', { name: /자기소개서/ })
    .click();
  await expect(page.getByText('A의 수정 답변', { exact: true })).toBeVisible();
});

test('서류 탭을 바꾸면 읽은 공고를 재사용하고 벗어나거나 새로고침하면 다시 조회한다', async ({
  page,
}) => {
  await mockMember(page, true);
  let reads = 0;
  await page.route('**/api/job-postings/posting-1', (route) => {
    reads++;
    return route.fallback();
  });
  await page.goto('/preparation/posting-1/cover-letter');
  const tabs = page.getByRole('navigation', { name: '작성 필요 서류' });
  const heading = (name: string) => page.getByRole('heading', { name, exact: true });
  await expect(heading('자기소개서')).toBeVisible();
  await tabs.getByRole('button', { name: /포트폴리오/ }).click();
  await expect(heading('포트폴리오')).toBeVisible();

  await tabs.getByRole('button', { name: /이력서/ }).click();
  await expect(page).toHaveURL('/preparation/posting-1/resume');
  await expect(page.getByRole('button', { name: '마스터본 불러오기', exact: true })).toBeVisible();
  await tabs.getByRole('button', { name: /자기소개서/ }).click();
  await expect(heading('자기소개서')).toBeVisible();
  expect(reads).toBe(1);

  await page.reload();
  await expect(heading('자기소개서')).toBeVisible();
  expect(reads).toBe(2);
  await page.getByRole('button', { name: /공고 상세/ }).click();
  await page.getByRole('button', { name: '자기소개서 작성하기' }).click();
  await expect(heading('자기소개서')).toBeVisible();
  // 상세 화면과 다시 연 서류 화면이 각각 새로 조회한다.
  expect(reads).toBe(4);
});

test('홈 → 지원 준비 → 공고 등록 → 마스터본 선행 작성 분기와 복귀 경로를 유지한다', async ({
  page,
}) => {
  await mockMember(page, false, []);
  await page.goto('/home');
  const navigation = page.getByRole('navigation', { name: '주 메뉴' });
  await navigation.getByRole('link', { name: '지원준비' }).click();
  await expect(page).toHaveURL('/preparation');
  await expect(navigation.getByRole('link', { name: '지원준비' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(navigation.getByRole('link', { name: '홈' })).not.toHaveAttribute('aria-current');
  await page.getByRole('button', { name: '공고 등록', exact: true }).click();
  const path = await registerPosting(page);
  await page.getByRole('button', { name: '이력서 작성하기' }).click();
  const id = path.split('/').pop()!;
  await expect(page).toHaveURL(`/resume/master?postingId=${id}`);
  await expect(page.getByRole('heading', { name: '이력서 마스터본 작성' })).toBeVisible();
  const documents = page.getByRole('navigation', { name: '작성 필요 서류' });
  await expect(documents).not.toContainText('자기소개서');
  await expect(documents).not.toContainText('포트폴리오');
  await page.getByRole('button', { name: '저장하고 공고 이력서 작성' }).click();
  await expect(page.getByRole('alert')).toContainText('학력을 1개 이상');
  await page.getByRole('button', { name: '임시 저장', exact: true }).click();
  await page.goBack();
  await expect(page).toHaveURL(path);
  await page.getByRole('button', { name: '이력서 작성하기' }).click();
  await expect(page).toHaveURL(`/resume/master?postingId=${id}`);
  await page.reload();
  await expect(page.getByRole('heading', { name: '이력서 마스터본 작성' })).toBeVisible();
  await page.getByRole('button', { name: '학력 추가', exact: true }).click();
  const form = page.getByRole('form', { name: '학력 정보 입력' });
  await form.getByRole('combobox', { name: '학력구분' }).click();
  await page.getByRole('option', { name: '대학교 (4년제)', exact: true }).click();
  await form.getByRole('textbox', { name: '학교명', exact: true }).fill(education.school);
  await form.getByRole('textbox', { name: '전공', exact: true }).fill(education.major);
  await form.getByRole('textbox', { name: '학점', exact: true }).fill(education.grade);
  await form.getByRole('combobox', { name: '만점', exact: true }).click();
  await page.getByRole('option', { name: '4.5', exact: true }).click();
  for (const [name, year, month] of [
    ['입학년월', '2020년', '2020년 3월'],
    ['졸업년월', '2024년', '2024년 2월'],
  ]) {
    await form.getByRole('combobox', { name }).click();
    const calendar = page.getByRole('dialog', { name: `${name} 달력` });
    await calendar.getByRole('combobox', { name: '연도 선택' }).click();
    await page.getByRole('option', { name: year, exact: true }).click();
    await calendar.getByRole('button', { name: month, exact: true }).click();
  }
  await form.getByRole('combobox', { name: '졸업상태' }).click();
  await page.getByRole('option', { name: '졸업', exact: true }).click();
  await form.getByRole('button', { name: '저장', exact: true }).click();
  await page.getByRole('button', { name: '저장하고 공고 이력서 작성' }).click();
  await expect(page).toHaveURL(`${path}/resume`);
  await expect(page.getByRole('heading', { name: /위버대학교/ })).toHaveCount(0);
  await page.getByRole('button', { name: '마스터본 불러오기', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: '대학교 (4년제) · 위버대학교 · 컴퓨터공학', exact: true }),
  ).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(path);
  await page.getByRole('button', { name: '이력서 작성하기' }).click();
  await expect(page).toHaveURL(`${path}/resume`);
});

test('마스터본이 있으면 바로 진입하고 공고별 변경은 마스터본과 다른 공고에 영향을 주지 않는다', async ({
  page,
}) => {
  await mockMember(page, true);
  await page.goto('/preparation/posting-1/resume');
  await expect(page).toHaveURL('/preparation/posting-1/resume');
  await expect(page.getByRole('heading', { name: /위버대학교/ })).toHaveCount(0);
  await page.getByRole('button', { name: '마스터본 불러오기', exact: true }).click();
  await page
    .getByRole('button', { name: '대학교 (4년제) · 위버대학교 · 컴퓨터공학 수정', exact: true })
    .click();
  await page.getByRole('textbox', { name: '학교명', exact: true }).fill('공고별 학교');
  await page.getByRole('button', { name: '임시 저장', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: /공고별 학교/ })).toBeVisible();
  await page
    .getByRole('navigation', { name: '작성 필요 서류' })
    .getByRole('button', { name: /자기소개서/ })
    .click();
  await expect(page).toHaveURL('/preparation/posting-1/cover-letter');
  await page.reload();
  await expect(page.getByRole('heading', { name: '자기소개서', exact: true })).toBeVisible();
  await page
    .getByRole('navigation', { name: '작성 필요 서류' })
    .getByRole('button', { name: /포트폴리오/ })
    .click();
  await expect(page).toHaveURL('/preparation/posting-1/portfolio');
  await page.reload();
  await expect(page.getByRole('heading', { name: '포트폴리오', exact: true })).toBeVisible();
  await page.goto('/preparation/new');
  const nextPath = await registerPosting(page, '다른 공고');
  await page.getByRole('button', { name: '이력서 작성하기' }).click();
  await expect(page).toHaveURL(`${nextPath}/resume`);
  await page.getByRole('button', { name: '마스터본 불러오기', exact: true }).click();
  await expect(page.getByRole('heading', { name: /위버대학교/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /공고별 학교/ })).toHaveCount(0);
  await page.goto('/resume/master');
  await expect(page.getByRole('heading', { name: /위버대학교/ })).toBeVisible();
});

test('서류 사이드바의 이력서 이동도 마스터본 선행 조건을 적용한다', async ({ page }) => {
  await mockMember(page);
  await page.goto('/preparation/posting-1/cover-letter');
  await page
    .getByRole('navigation', { name: '작성 필요 서류' })
    .getByRole('button', { name: /이력서/ })
    .click();
  await expect(page).toHaveURL('/resume/master?postingId=posting-1');
  await expect(page.getByRole('button', { name: /공고 상세/ })).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL('/preparation/posting-1/cover-letter');
});

test('없는 공고는 편집기나 마스터본으로 진입하지 않는다', async ({ page }) => {
  await mockMember(page);
  for (const path of [
    '/preparation/missing/resume',
    '/preparation/missing/edit',
    '/resume/master?postingId=missing',
  ]) {
    expect((await page.goto(path))?.status()).toBe(200);
    await expect(page.getByRole('heading', { name: '공고를 찾을 수 없어요.' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '이력서 마스터본 작성' })).toHaveCount(0);
  }
});

test('비로그인 사용자는 지원 준비 및 마스터본 직접 접근 시 로그인으로 이동한다', async ({
  page,
}) => {
  for (const path of [
    '/preparation',
    '/preparation/new',
    '/preparation/posting-1/resume',
    '/resume/master?postingId=posting-1',
  ]) {
    expect((await page.goto(path))?.status()).toBe(200);
    await expect(page).toHaveURL('/login');
  }
});

test('등록한 동적 경로만 앱을 제공하고 알 수 없는 하위 경로는 404를 반환한다', async ({
  request,
}) => {
  for (const path of [
    '/preparation',
    '/preparation/new',
    '/preparation/id',
    '/preparation/id/edit',
    '/preparation/id/resume',
    '/preparation/id/cover-letter',
    '/preparation/id/portfolio',
    '/preparation/id/interview/prepare',
    '/resume/master',
  ]) {
    expect((await request.get(path)).status(), path).toBe(200);
  }
  expect((await request.get('/preparation/id/unknown')).status()).toBe(404);
});

test('홈에서 마스터본을 직접 편집하고 저장 후 홈으로 돌아온다', async ({ page }, testInfo) => {
  await mockMember(page, true);
  await page.goto('/home');
  await page.getByRole('button', { name: '이력서 수정하기', exact: true }).click();
  await expect(page).toHaveURL('/resume/master');
  await page.reload();
  await expect(
    page.getByRole('heading', { name: '이력서 마스터본 작성', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /공고 상세/ })).toHaveCount(0);
  await expect(page.getByText(/서버에는 저장되지|현재 탭에 임시/)).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('master-resume-home.png') });
  await page.getByRole('button', { name: '저장하고 홈으로', exact: true }).click();
  await expect(page).toHaveURL('/home');
});

test('지원준비에서 리포트를 열 때 서버 세션이 만료되면 로그인으로 이동한다', async ({ page }) => {
  await mockMember(page);
  await mockReportApis(page);
  await page.goto('/preparation');
  await expect(page.getByRole('button', { name: '김위버 프로필' })).toBeVisible();
  // 리포트 진입 시 조회하는 리포트 목록에서 세션 만료를 받는다.
  await page.route('**/api/interview-reports', (route) => route.fulfill({ status: 401 }));
  await page.route('**/api/auth/reissue', (route) => route.fulfill({ status: 401 }));

  await page.getByRole('link', { name: '역량 리포트' }).click();

  await expect(page).toHaveURL('/login');
  await expect(page.getByRole('heading', { name: '역량 리포트' })).toHaveCount(0);
});

test('AC1 목록은 로딩 후 서버 순서로 보이고 새로고침해도 유지한다', async ({ page }) => {
  await mockMember(page, false, [otherPosting, serverPosting]);
  const response = Promise.withResolvers<void>();
  await page.route('**/api/job-postings', async (route) => {
    await response.promise;
    await route.fallback();
  });
  await page.goto('/preparation');
  await expect(page.getByRole('status', { name: '공고 목록 불러오는 중' })).toBeVisible();
  response.resolve();
  const cards = page.getByRole('list', { name: '등록한 공고' }).getByRole('listitem');
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText('다른 기업');
  await expect(cards.last()).toContainText('위버');
  await page.reload();
  await expect(cards).toHaveCount(2);
});

test('AC1 등록한 공고가 없으면 빈 안내를 보인다', async ({ page }) => {
  await mockMember(page, false, []);
  await page.goto('/preparation');
  await expect(page.getByText('아직 등록된 채용 공고가 없어요.')).toBeVisible();
});

for (const { name, path, api } of [
  { name: '목록', path: '/preparation', api: '**/api/job-postings' },
  { name: '상세', path: '/preparation/posting-1', api: '**/api/job-postings/posting-1' },
  { name: '상세의 사이드바 목록', path: '/preparation/posting-1', api: '**/api/job-postings' },
]) {
  test(`AC2 ${name} 조회 실패 후 다시 시도하면 화면을 표시한다`, async ({ page }) => {
    await mockMember(page);
    await page.route(api, (route) => route.fulfill({ status: 500 }), { times: 1 });
    await page.goto(path);
    await page.getByRole('button', { name: '다시 시도' }).click();
    await expect(page.getByRole('main').getByText('프론트엔드 개발자').first()).toBeVisible();
    await expect(page.getByRole('button', { name: '다시 시도' })).toHaveCount(0);
  });
}

test('AC3 필수값을 등록하면 한 번 전송하고 새 상세로 이동한다', async ({ page }) => {
  const api = await mockMember(page, false, []);
  await page.goto('/preparation/new');
  await page.getByLabel('회사명 *', { exact: true }).fill('가'.repeat(256));
  await page.getByLabel('포지션명 *', { exact: true }).fill('가'.repeat(256));
  await page.getByRole('textbox', { name: '채용 공고 내용 *', exact: true }).fill('내용');
  await page.getByRole('button', { name: '공고 등록하기' }).click();
  await expect(page.getByText('회사명은 255자 이하로 입력해주세요.')).toBeVisible();
  await expect(page.getByText('포지션명은 255자 이하로 입력해주세요.')).toBeVisible();
  expect(api.created).toEqual([]);
  expect(await registerPosting(page)).toBe('/preparation/created-1');
  await expect(page.getByRole('heading', { level: 1, name: '프론트엔드 개발자' })).toBeVisible();
  expect(api.created).toEqual([
    {
      companyName: '새 공고',
      positionName: '프론트엔드 개발자',
      description: 'React 서비스 개발',
    },
  ]);
});

test('AC4 등록에 실패하면 입력값을 유지하고 실패 문구를 보인다', async ({ page }) => {
  await mockMember(page, false, []);
  await page.route('**/api/job-postings', (route) => route.fulfill({ status: 500 }));
  await page.goto('/preparation/new');
  await page.getByLabel('회사명 *', { exact: true }).fill('위버');
  await page.getByLabel('포지션명 *', { exact: true }).fill('개발자');
  await page.getByRole('textbox', { name: '채용 공고 내용 *', exact: true }).fill('내용');
  await page.getByRole('button', { name: '공고 등록하기' }).click();
  await expect(page.getByRole('alert')).toContainText('공고를 등록하지 못했어요.');
  await expect(page.getByLabel('회사명 *', { exact: true })).toHaveValue('위버');
  await expect(page).toHaveURL('/preparation/new');
});

test('AC5·AC8 상세는 새로고침해도 보이고 URL 없는 원문 링크와 삭제를 막는다', async ({ page }) => {
  await mockMember(page);
  await page.goto('/preparation/posting-1');
  for (let visit = 0; visit < 2; visit++) {
    await expect(page.getByRole('heading', { level: 1, name: '프론트엔드 개발자' })).toBeVisible();
    await expect(
      page.getByRole('navigation', { name: '지원 공고 빠르게 보기' }).getByRole('button'),
    ).toHaveCount(1);
    await expect(page.getByRole('link', { name: '원본 채용공고 새 창 열기' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '수정', exact: true })).toBeEnabled();
    await expect(page.getByRole('button', { name: '삭제', exact: true })).toBeDisabled();
    await expect(page.getByText('삭제는 준비 중이에요.')).toBeVisible();
    await page.reload();
  }
});

test('AC6 없는 공고는 로딩 뒤 상세·서류·마스터본·면접 준비에서 안내한다', async ({ page }) => {
  await mockMember(page, true);
  for (const path of [
    '/preparation/missing',
    '/preparation/missing/resume',
    '/preparation/missing/cover-letter',
    '/preparation/missing/portfolio',
    '/preparation/missing/interview/prepare',
    '/resume/master?postingId=missing',
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: '공고를 찾을 수 없어요.' })).toBeVisible();
  }
});

for (const path of [
  '/preparation/posting-1/edit',
  '/preparation/posting-1/resume',
  '/preparation/posting-1/cover-letter',
  '/preparation/posting-1/portfolio',
  '/preparation/posting-1/interview/prepare',
  '/resume/master?postingId=posting-1',
]) {
  test(`AC7 ${path}의 공고 조회 실패는 오류와 다시 시도를 보인다`, async ({ page }) => {
    await mockMember(page, true);
    await page.route('**/api/job-postings/posting-1', (route) => route.fulfill({ status: 500 }), {
      times: 1,
    });
    await page.goto(path);
    await expect(page.getByRole('alert')).toContainText('공고를 불러오지 못했어요.');
    await page.getByRole('button', { name: '다시 시도' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: '공고를 찾을 수 없어요.' })).toHaveCount(0);
    await expect(page).toHaveURL(path);
  });
}

test.describe('#262 지원 공고 수정', () => {
  const sourceUrl = 'https://example.com/jobs/1';
  const companyInput = (page: Page) => page.getByLabel('회사명 *', { exact: true });
  const saveButton = (page: Page) => page.getByRole('button', { name: '변경사항 저장' });
  const sidebar = (page: Page) => page.getByRole('navigation', { name: '지원 공고 빠르게 보기' });

  test('AC1·AC2 상세에서 수정 화면에 들어가 회사명만 PATCH 하고 상세·사이드바에 반영한다', async ({
    page,
  }) => {
    const api = await mockMember(page, false, [{ ...serverPosting, url: sourceUrl }]);
    await page.goto('/preparation/posting-1');
    await page.getByRole('button', { name: '수정', exact: true }).click();
    await expect(page).toHaveURL('/preparation/posting-1/edit');
    await expect(page.getByRole('heading', { level: 1, name: '지원 공고 수정' })).toBeVisible();
    await expect(companyInput(page)).toHaveValue('위버');
    await expect(page.getByLabel('포지션명 *', { exact: true })).toHaveValue('프론트엔드 개발자');
    await expect(page.getByLabel('채용공고 URL (선택)')).toHaveValue(sourceUrl);
    await expect(page.getByRole('textbox', { name: '채용 공고 내용 *', exact: true })).toHaveValue(
      'React 서비스 개발',
    );
    await companyInput(page).fill('바뀐 회사');
    await saveButton(page).click();
    await expect(page).toHaveURL('/preparation/posting-1');
    expect(api.updated).toEqual([{ companyName: '바뀐 회사' }]);
    await expect(page.getByRole('main').getByText('바뀐 회사').first()).toBeVisible();
    await expect(sidebar(page)).toContainText('바뀐 회사');
    await expect(page.getByRole('link', { name: '원본 채용공고 새 창 열기' })).toBeVisible();
  });

  test('AC3 URL을 비우고 저장하면 url: null을 보내고 원문 링크가 사라진다', async ({ page }) => {
    const api = await mockMember(page, false, [{ ...serverPosting, url: sourceUrl }]);
    await page.goto('/preparation/posting-1');
    await expect(page.getByRole('link', { name: '원본 채용공고 새 창 열기' })).toBeVisible();
    await page.goto('/preparation/posting-1/edit');
    await page.getByLabel('채용공고 URL (선택)').fill('');
    await saveButton(page).click();
    await expect(page).toHaveURL('/preparation/posting-1');
    expect(api.updated).toEqual([{ url: null }]);
    await expect(page.getByRole('heading', { level: 1, name: '프론트엔드 개발자' })).toBeVisible();
    await expect(page.getByRole('link', { name: '원본 채용공고 새 창 열기' })).toHaveCount(0);
  });

  test('AC4 앞뒤 공백만 바꾸면 요청 없이 상세로 이동한다', async ({ page }) => {
    const api = await mockMember(page);
    await page.goto('/preparation/posting-1/edit');
    await companyInput(page).fill('  위버  ');
    await saveButton(page).click();
    await expect(page).toHaveURL('/preparation/posting-1');
    await expect(page.getByRole('heading', { level: 1, name: '프론트엔드 개발자' })).toBeVisible();
    expect(api.updated).toEqual([]);
  });

  test('AC5 회사명을 비우면 요청 없이 필드 오류를 보인다', async ({ page }) => {
    const api = await mockMember(page);
    await page.goto('/preparation/posting-1/edit');
    await companyInput(page).fill('');
    await saveButton(page).click();
    await expect(page.getByText('회사명을 입력해주세요.')).toBeVisible();
    await expect(page).toHaveURL('/preparation/posting-1/edit');
    expect(api.updated).toEqual([]);
  });

  for (const { label, status, json } of [
    { label: '500', status: 500, json: {} },
    {
      label: '404',
      status: 404,
      json: { errorCode: 'JOB_POSTING_NOT_FOUND', message: '공고를 찾을 수 없습니다.' },
    },
  ]) {
    test(`AC6 수정이 ${label}로 실패하면 입력값을 유지하고 실패 문구를 보인다`, async ({
      page,
    }) => {
      await mockMember(page);
      let patchCount = 0;
      await page.route('**/api/job-postings/posting-1', (route) => {
        if (route.request().method() !== 'PATCH') return route.fallback();
        patchCount++;
        return route.fulfill({ status, json });
      });
      await page.goto('/preparation/posting-1/edit');
      await companyInput(page).fill('바뀐 회사');
      await saveButton(page).click();
      await expect(page.getByRole('alert')).toContainText(
        '변경사항을 저장하지 못했어요. 입력한 내용을 확인하고 다시 시도해주세요.',
      );
      await expect(companyInput(page)).toHaveValue('바뀐 회사');
      await expect(page).toHaveURL('/preparation/posting-1/edit');
      expect(patchCount).toBe(1);
    });
  }

  test('AC7 없는 공고의 수정 주소는 안내와 목록 링크만 보인다', async ({ page }) => {
    await mockMember(page);
    await page.goto('/preparation/missing/edit');
    await expect(page.getByRole('heading', { name: '공고를 찾을 수 없어요.' })).toBeVisible();
    await expect(page.getByRole('link', { name: '지원 공고 목록으로 돌아가기' })).toBeVisible();
    await expect(companyInput(page)).toHaveCount(0);
  });

  test('AC8 취소나 뒤로 버튼을 누르면 요청 없이 상세로 돌아간다', async ({ page }) => {
    const api = await mockMember(page);
    for (const name of ['취소', '공고 상세']) {
      await page.goto('/preparation/posting-1/edit');
      await companyInput(page).fill('바뀐 회사');
      await page.getByRole('button', { name, exact: true }).click();
      await expect(page).toHaveURL('/preparation/posting-1');
      await expect(
        page.getByRole('heading', { level: 1, name: '프론트엔드 개발자' }),
      ).toBeVisible();
    }
    expect(api.updated).toEqual([]);
  });
});

for (const status of [401, 403]) {
  test(`AC10 재발급이 ${status}로 실패하면 지원 준비에서 로그인으로 이동한다`, async ({ page }) => {
    await mockMember(page);
    await page.route('**/api/auth/reissue', (route) => route.fulfill({ status }));
    await page.goto('/preparation');
    await expect(page).toHaveURL('/login');
  });
}

test.describe('#250 공고별 자기소개서', () => {
  const coverLetterPath = '/preparation/posting-1/cover-letter';
  const savedEssay: MockEssay = {
    status: 'FINAL',
    items: [
      { question: '첫 번째 문항', answer: '첫 번째 답변' },
      { question: '두 번째 문항', answer: '두 번째 답변' },
    ],
  };
  const questionHeadings = (page: Page) =>
    page.getByRole('main').getByRole('heading', { level: 2, name: /번째 문항|새 문항/ });
  const validationMessage = '문항과 답변을 모두 작성해주세요. 답변은 1,500자까지예요.';

  async function addQuestion(page: Page, question: string, answer: string) {
    await page.getByRole('button', { name: '문항 추가' }).click();
    await page.getByRole('textbox', { name: '문항 내용 *', exact: true }).fill(question);
    await page.getByRole('textbox', { name: '자기소개서 본문 내용 *', exact: true }).fill(answer);
  }

  test('AC1 저장한 문항을 로딩 후 순서대로 보이고 새로고침해도 유지한다', async ({ page }) => {
    await mockMember(page, true, [serverPosting], { 'posting-1': savedEssay });
    const response = Promise.withResolvers<void>();
    await page.route('**/api/job-postings/posting-1/essay', async (route) => {
      await response.promise;
      await route.fallback();
    });
    await page.goto(coverLetterPath);
    await expect(page.getByRole('status', { name: '자기소개서 불러오는 중' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '자기소개서', exact: true })).toHaveCount(0);
    response.resolve();
    await expect(questionHeadings(page)).toHaveText(['첫 번째 문항', '두 번째 문항']);
    await page.reload();
    await expect(questionHeadings(page)).toHaveText(['첫 번째 문항', '두 번째 문항']);
  });

  test('AC1 EMPTY면 등록된 문항이 없다고 보인다', async ({ page }) => {
    await mockMember(page, true);
    await page.goto(coverLetterPath);
    await expect(page.getByText('등록된 문항이 없습니다.')).toBeVisible();
  });

  test('AC2 조회 실패 시 편집기를 숨기고 다시 시도하면 다시 조회한다', async ({ page }) => {
    const api = await mockMember(page, true, [serverPosting], { 'posting-1': savedEssay });
    let reads = 0;
    await page.route('**/api/job-postings/posting-1/essay', (route) =>
      ++reads === 1 ? route.fulfill({ status: 500 }) : route.fallback(),
    );
    await page.goto(coverLetterPath);
    await expect(page.getByRole('alert')).toContainText('자기소개서를 불러오지 못했어요.');
    await expect(page.getByRole('heading', { name: '자기소개서', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '저장', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: '다시 시도' }).click();
    await expect(questionHeadings(page)).toHaveText(['첫 번째 문항', '두 번째 문항']);
    expect(reads).toBe(2);
    expect(api.essay.puts).toEqual([]);
  });

  test('AC2 조회가 404면 공고를 찾을 수 없다고 보인다', async ({ page }) => {
    await mockMember(page, true);
    await page.route('**/api/job-postings/posting-1/essay', (route) =>
      route.fulfill({ status: 404, json: { errorCode: 'JOB_POSTING_NOT_FOUND' } }),
    );
    await page.goto(coverLetterPath);
    await expect(page.getByRole('heading', { name: '공고를 찾을 수 없어요.' })).toBeVisible();
  });

  test('AC3·AC8 전체 문항을 한 번 PUT 하고 요청 중에는 조작과 서류 이동을 막는다', async ({
    page,
  }) => {
    const api = await mockMember(page, true, [serverPosting], { 'posting-1': savedEssay });
    const response = Promise.withResolvers<void>();
    await page.route('**/api/job-postings/posting-1/essay', async (route) => {
      if (route.request().method() === 'PUT') await response.promise;
      await route.fallback();
    });
    await page.goto(coverLetterPath);
    await expect(questionHeadings(page)).toHaveCount(2);
    await addQuestion(page, '새 문항', '새 답변');
    await page
      .getByRole('form', { name: '문항 정보 입력' })
      .getByRole('button', { name: '문항 저장', exact: true })
      .click();
    await page.getByRole('button', { name: '저장', exact: true }).click();

    const tabs = page.getByRole('navigation', { name: '작성 필요 서류' });
    await expect(page.getByRole('button', { name: '저장', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: '문항 추가' })).toBeDisabled();
    await expect(page.getByRole('button', { name: '첫 번째 문항 수정' })).toBeDisabled();
    await expect(page.getByRole('button', { name: '첫 번째 문항 삭제' })).toBeDisabled();
    await expect(tabs.getByRole('button', { name: /이력서/ })).toBeDisabled();
    await expect(tabs.getByRole('button', { name: /포트폴리오/ })).toBeDisabled();
    response.resolve();

    await expect(page.getByText('저장했어요.')).toBeVisible();
    await expect(page.getByRole('button', { name: '저장', exact: true })).toBeEnabled();
    expect(api.essay.puts).toEqual([
      {
        postingId: 'posting-1',
        body: { items: [...savedEssay.items, { question: '새 문항', answer: '새 답변' }] },
      },
    ]);
  });

  test('AC4 문항이 없거나 빈 칸·1,500자 초과가 있으면 요청하지 않고 입력을 유지한다', async ({
    page,
  }) => {
    const api = await mockMember(page, true, [serverPosting], {
      'posting-1': { status: 'DRAFT', items: [{ question: '긴 문항', answer: '가'.repeat(1501) }] },
    });
    await page.goto(coverLetterPath);
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText(validationMessage);

    await page.getByRole('button', { name: '긴 문항 삭제' }).click();
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText('문항을 1개 이상 추가해주세요.');

    await addQuestion(page, '빈 답변 문항', '');
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText(validationMessage);
    await expect(page.getByRole('textbox', { name: '문항 내용 *', exact: true })).toHaveValue(
      '빈 답변 문항',
    );
    expect(api.essay.puts).toEqual([]);
  });

  test('AC5 열린 편집 폼의 최신 값까지 저장하고 성공하면 폼을 닫는다', async ({ page }) => {
    const api = await mockMember(page, true, [serverPosting], { 'posting-1': savedEssay });
    await page.goto(coverLetterPath);
    await page.getByRole('button', { name: '두 번째 문항 수정' }).click();
    await page
      .getByRole('textbox', { name: '자기소개서 본문 내용 *', exact: true })
      .fill('폼에서 고친 답변');
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByText('저장했어요.')).toBeVisible();
    await expect(page.getByRole('form', { name: '문항 정보 입력' })).toHaveCount(0);
    await expect(page.getByText('폼에서 고친 답변', { exact: true })).toBeVisible();
    expect(api.essay.puts.at(-1)?.body.items[1]).toEqual({
      question: '두 번째 문항',
      answer: '폼에서 고친 답변',
    });
  });

  test('AC6 저장에 실패하면 입력과 폼을 유지하고 다시 누르면 재시도한다', async ({ page }) => {
    const api = await mockMember(page, true, [serverPosting], { 'posting-1': savedEssay });
    let attempts = 0;
    await page.route('**/api/job-postings/posting-1/essay', (route) =>
      route.request().method() === 'PUT' && ++attempts === 1
        ? route.fulfill({ status: 500 })
        : route.fallback(),
    );
    await page.goto(coverLetterPath);
    await page.getByRole('button', { name: '첫 번째 문항 수정' }).click();
    const answer = page.getByRole('textbox', { name: '자기소개서 본문 내용 *', exact: true });
    await answer.fill('실패해도 남는 답변');
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText('저장하지 못했어요. 다시 시도해주세요.');
    await expect(answer).toHaveValue('실패해도 남는 답변');
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByText('저장했어요.')).toBeVisible();
    await expect(page.getByRole('form', { name: '문항 정보 입력' })).toHaveCount(0);
    expect(attempts).toBe(2);
    expect(api.essay.puts).toHaveLength(1);
  });

  test('AC6 저장 중 화면을 벗어난 뒤 실패하면 실패 토스트를 보인다', async ({ page }) => {
    await mockMember(page, true, [serverPosting], { 'posting-1': savedEssay });
    const response = Promise.withResolvers<void>();
    await page.route('**/api/job-postings/posting-1/essay', async (route) => {
      if (route.request().method() !== 'PUT') return route.fallback();
      await response.promise;
      await route.fulfill({ status: 500 });
    });
    await page.goto(coverLetterPath);
    await expect(questionHeadings(page)).toHaveCount(2);
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await page.getByRole('button', { name: /공고 상세/ }).click();
    await expect(page).toHaveURL('/preparation/posting-1');
    response.resolve();
    await expect(page.getByText('저장하지 못했어요. 다시 시도해주세요.')).toBeVisible();
  });

  for (const [status, label] of [
    ['EMPTY', '미작성'],
    ['DRAFT', '작성 중'],
    ['FINAL', '작성 완료'],
  ] as const) {
    test(`AC7 공고 상세는 ${status} 상태를 ${label}로 보인다`, async ({ page }) => {
      await mockMember(page, true, [serverPosting], {
        'posting-1': { status, items: status === 'EMPTY' ? [] : savedEssay.items },
      });
      await page.goto('/preparation/posting-1');
      const row = page
        .getByRole('region', { name: '지원서류 준비 현황' })
        .getByRole('listitem')
        .filter({ hasText: '자기소개서' });
      await expect(row).toContainText(label);
    });
  }

  test('AC7 조회 중·실패에도 공고 상세를 보이고 자기소개서 상태 배지만 숨긴다', async ({
    page,
  }) => {
    await mockMember(page, true, [serverPosting], { 'posting-1': savedEssay });
    const response = Promise.withResolvers<void>();
    await page.route('**/api/job-postings/posting-1/essay', async (route) => {
      await response.promise;
      await route.fulfill({ status: 500 });
    });
    await page.goto('/preparation/posting-1');
    await expect(page.getByRole('heading', { level: 1, name: '프론트엔드 개발자' })).toBeVisible();
    const row = page
      .getByRole('region', { name: '지원서류 준비 현황' })
      .getByRole('listitem')
      .filter({ hasText: '자기소개서' });
    const badges = /미작성|작성 중|작성 완료/;
    await expect(row).not.toContainText(badges);
    response.resolve();
    await expect(page.getByRole('button', { name: '자기소개서 작성하기' })).toBeVisible();
    await expect(row).not.toContainText(badges);
    await expect(page.getByRole('button', { name: '다시 시도' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'AI 모의면접' })).toBeVisible();
  });

  test('AC8 저장 후 다른 서류 탭에 갔다가 돌아오면 저장한 문항이 보인다', async ({ page }) => {
    await mockMember(page, true);
    await page.goto(coverLetterPath);
    await addQuestion(page, '새 문항', '새 답변');
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByText('저장했어요.')).toBeVisible();
    const tabs = page.getByRole('navigation', { name: '작성 필요 서류' });
    await expect(tabs.getByRole('button', { name: /포트폴리오/ })).toBeEnabled();
    await tabs.getByRole('button', { name: /포트폴리오/ }).click();
    await expect(page.getByRole('heading', { name: '포트폴리오', exact: true })).toBeVisible();
    await expect(tabs.getByRole('button', { name: /자기소개서/ })).toContainText('작성 완료');
    await tabs.getByRole('button', { name: /자기소개서/ }).click();
    await expect(questionHeadings(page)).toHaveText(['새 문항']);
  });
});

test.describe('#251 공고별 포트폴리오', () => {
  const portfolioPath = '/preparation/posting-1/portfolio';
  const savedPortfolio: MockPortfolio = {
    portfolioPublicId: 'portfolio-1',
    title: '서비스 기획 포트폴리오',
    fileName: 'service.pdf',
    fileType: 'application/pdf',
    fileSize: 2.5 * 1024 * 1024,
    downloadUrl: mockDownloadUrl('posting-1'),
  };
  const pdf = (name = '포트폴리오 최종.pdf', size = 0) => ({
    name,
    mimeType: 'application/pdf',
    buffer: Buffer.concat([Buffer.from('%PDF-1.4 mock'), Buffer.alloc(size)]),
  });
  const registerForm = (page: Page) => page.getByRole('form', { name: '포트폴리오 등록' });
  const editForm = (page: Page) => page.getByRole('form', { name: '포트폴리오 수정' });
  const titleInput = (page: Page) => page.getByRole('textbox', { name: '포트폴리오 제목' });
  const fileInput = (page: Page) => page.getByLabel('포트폴리오 PDF 파일');
  const saveButton = (page: Page) => page.getByRole('button', { name: '저장', exact: true });
  const portfolioReads = (page: Page) => {
    const reads: string[] = [];
    page.on('request', (request) => {
      if (
        request.method() === 'GET' &&
        new URL(request.url()).pathname.startsWith('/api/') &&
        request.url().endsWith('/portfolio')
      )
        reads.push(request.url());
    });
    return reads;
  };

  test('AC1 등록한 포트폴리오를 로딩 후 보이고 새로고침해도 유지한다', async ({ page }) => {
    await mockMember(page, true, [serverPosting], {}, { 'posting-1': savedPortfolio });
    const response = Promise.withResolvers<void>();
    await page.route('**/api/job-postings/posting-1/portfolio', async (route) => {
      await response.promise;
      await route.fallback();
    });
    await page.goto(portfolioPath);
    await expect(page.getByRole('status', { name: '포트폴리오 불러오는 중' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '포트폴리오', exact: true })).toHaveCount(0);
    response.resolve();
    for (let visit = 0; visit < 2; visit++) {
      const card = page.getByRole('list', { name: '등록한 포트폴리오' });
      await expect(card.getByRole('heading', { name: savedPortfolio.title })).toBeVisible();
      await expect(card).toContainText('service.pdf · 2.5MB');
      const download = card.getByRole('link', { name: `${savedPortfolio.title} 다운로드` });
      await expect(download).toHaveAttribute('href', savedPortfolio.downloadUrl);
      await expect(download).toHaveAttribute('target', '_blank');
      await expect(registerForm(page)).toHaveCount(0);
      await page.reload();
    }
  });

  test('AC1 PORTFOLIO_NOT_FOUND면 오류 없이 빈 상태와 등록 폼을 보인다', async ({ page }) => {
    await mockMember(page, true);
    await page.goto(portfolioPath);
    await expect(page.getByText('등록한 포트폴리오가 없어요.')).toBeVisible();
    await expect(registerForm(page)).toBeVisible();
    await expect(registerForm(page).getByRole('button', { name: '취소' })).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('AC2 조회 실패 시 편집기를 숨기고 다시 시도하면 다시 조회한다', async ({ page }) => {
    await mockMember(page, true, [serverPosting], {}, { 'posting-1': savedPortfolio });
    let reads = 0;
    await page.route('**/api/job-postings/posting-1/portfolio', (route) =>
      ++reads === 1 ? route.fulfill({ status: 500 }) : route.fallback(),
    );
    await page.goto(portfolioPath);
    await expect(page.getByRole('alert')).toContainText('포트폴리오를 불러오지 못했어요.');
    await expect(page.getByRole('heading', { name: '포트폴리오', exact: true })).toHaveCount(0);
    await expect(saveButton(page)).toHaveCount(0);
    await page.getByRole('button', { name: '다시 시도' }).click();
    await expect(page.getByRole('heading', { name: savedPortfolio.title })).toBeVisible();
    expect(reads).toBe(2);
  });

  test('AC2 조회가 JOB_POSTING_NOT_FOUND면 공고를 찾을 수 없다고 보인다', async ({ page }) => {
    await mockMember(page, true);
    await page.route('**/api/job-postings/posting-1/portfolio', (route) =>
      route.fulfill({ status: 404, json: { errorCode: 'JOB_POSTING_NOT_FOUND' } }),
    );
    await page.goto(portfolioPath);
    await expect(page.getByRole('heading', { name: '공고를 찾을 수 없어요.' })).toBeVisible();
    await expect(registerForm(page)).toHaveCount(0);
  });

  test('AC3 제목과 PDF를 multipart로 한 번 POST 하고 다시 조회해 카드로 바꾼다', async ({
    page,
  }) => {
    const api = await mockMember(page, true);
    const reads = portfolioReads(page);
    await page.goto(portfolioPath);
    await expect(registerForm(page)).toBeVisible();
    await expect(page.getByRole('button', { name: '임시 저장' })).toHaveCount(0);
    await titleInput(page).fill('  프론트엔드 포트폴리오 ');
    await fileInput(page).setInputFiles(pdf());
    await saveButton(page).click();

    await expect(page.getByText('저장했어요.')).toBeVisible();
    const card = page.getByRole('list', { name: '등록한 포트폴리오' });
    await expect(card.getByRole('heading', { name: '프론트엔드 포트폴리오' })).toBeVisible();
    await expect(card).toContainText('포트폴리오 최종.pdf');
    await expect(registerForm(page)).toHaveCount(0);
    expect(reads).toHaveLength(2);
    expect(api.portfolio.writes).toHaveLength(1);
    const [write] = api.portfolio.writes;
    expect(write).toMatchObject({
      method: 'POST',
      postingId: 'posting-1',
      requestDTO: { type: 'application/json', json: { title: '프론트엔드 포트폴리오' } },
      file: { name: '포트폴리오 최종.pdf', type: 'application/pdf', head: '%PDF-' },
    });
    expect(write.contentType).toMatch(/^multipart\/form-data; boundary=/);
    await expect(
      page.getByRole('navigation', { name: '작성 필요 서류' }).getByText('포트폴리오'),
    ).toContainText('작성 완료');
  });

  test('AC3 등록 후 재조회만 실패하면 저장 성공으로 알리고 다시 조회해 카드를 보인다', async ({
    page,
  }) => {
    const api = await mockMember(page, true);
    let reads = 0;
    await page.route('**/api/job-postings/posting-1/portfolio', (route) =>
      route.request().method() === 'GET' && ++reads === 2
        ? route.fulfill({ status: 500 })
        : route.fallback(),
    );
    await page.goto(portfolioPath);
    await fileInput(page).setInputFiles(pdf());
    await saveButton(page).click();
    await expect(page.getByText('저장했어요.')).toBeVisible();
    await expect(
      page.getByRole('list', { name: '등록한 포트폴리오' }).getByRole('heading', {
        name: '포트폴리오 최종',
      }),
    ).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(reads).toBe(3);
    expect(api.portfolio.writes).toHaveLength(1);
  });

  test('AC4 제목만 바꾸면 requestDTO만, 파일을 바꾸면 파일도 PATCH 한다', async ({ page }) => {
    const api = await mockMember(page, true, [serverPosting], {}, { 'posting-1': savedPortfolio });
    await page.goto(portfolioPath);
    await page.getByRole('button', { name: `${savedPortfolio.title} 수정` }).click();
    // 수정 중에는 카드 대신 폼을 보여 삭제할 수 없다.
    await expect(page.getByRole('button', { name: `${savedPortfolio.title} 삭제` })).toHaveCount(0);
    await expect(editForm(page)).toContainText('service.pdf');
    await titleInput(page).fill('제목만 수정');
    await saveButton(page).click();
    await expect(page.getByText('저장했어요.')).toBeVisible();
    await expect(page.getByRole('heading', { name: '제목만 수정' })).toBeVisible();
    await expect(editForm(page)).toHaveCount(0);

    await page.getByRole('button', { name: '제목만 수정 수정' }).click();
    await fileInput(page).setInputFiles(pdf('새 파일.pdf'));
    await saveButton(page).click();
    await expect(page.getByRole('list', { name: '등록한 포트폴리오' })).toContainText(
      '새 파일.pdf',
    );

    expect(api.portfolio.writes).toMatchObject([
      { method: 'PATCH', requestDTO: { json: { title: '제목만 수정' } }, file: null },
      {
        method: 'PATCH',
        requestDTO: { type: 'application/json', json: { title: '제목만 수정' } },
        file: { name: '새 파일.pdf' },
      },
    ]);
  });

  test('AC5 삭제를 누르면 DELETE 후 빈 상태와 등록 폼을 보인다', async ({ page }) => {
    const api = await mockMember(page, true, [serverPosting], {}, { 'posting-1': savedPortfolio });
    await page.goto(portfolioPath);
    await page.getByRole('button', { name: `${savedPortfolio.title} 삭제` }).click();
    await expect(page.getByText('등록한 포트폴리오가 없어요.')).toBeVisible();
    await expect(registerForm(page)).toBeVisible();
    expect(api.portfolio.deletes).toEqual(['posting-1']);
    await page.reload();
    await expect(registerForm(page)).toBeVisible();
  });

  test('AC6 잘못된 파일·파일 없음·빈 제목은 요청하지 않고 파일명으로 제목을 채운다', async ({
    page,
  }) => {
    const api = await mockMember(page, true);
    await page.goto(portfolioPath);
    const alert = registerForm(page).getByRole('alert');
    await titleInput(page).fill('제목');
    await saveButton(page).click();
    await expect(alert).toHaveText('PDF 파일을 선택해주세요.');

    await fileInput(page).setInputFiles({
      name: 'portfolio.png',
      mimeType: 'image/png',
      buffer: Buffer.from('png'),
    });
    await expect(alert).toHaveText('PDF 파일을 선택해주세요.');
    await fileInput(page).setInputFiles(pdf('large.pdf', 10 * 1024 * 1024));
    await expect(alert).toHaveText('10MB 이하의 PDF 파일을 선택해주세요.');

    await titleInput(page).fill('');
    await fileInput(page).setInputFiles(pdf('자동 제목.pdf'));
    await expect(titleInput(page)).toHaveValue('자동 제목');
    await expect(alert).toHaveCount(0);
    await titleInput(page).fill('   ');
    await saveButton(page).click();
    await expect(alert).toHaveText('제목을 입력해주세요.');
    expect(api.portfolio.writes).toEqual([]);
  });

  test('AC7 요청 중에는 입력·버튼·서류 이동을 막고 실패하면 입력을 유지한다', async ({ page }) => {
    const api = await mockMember(page, true, [serverPosting], {}, { 'posting-1': savedPortfolio });
    const response = Promise.withResolvers<void>();
    await page.route('**/api/job-postings/posting-1/portfolio', async (route) => {
      if (route.request().method() !== 'PATCH') return route.fallback();
      await response.promise;
      await route.fulfill({
        status: 409,
        json: { errorCode: 'PORTFOLIO_FILE_LOCKED', message: 'locked' },
      });
    });
    await page.goto(portfolioPath);
    await page.getByRole('button', { name: `${savedPortfolio.title} 수정` }).click();
    await titleInput(page).fill('실패해도 남는 제목');
    await fileInput(page).setInputFiles(pdf('바꿀 파일.pdf'));
    await saveButton(page).click();

    const tabs = page.getByRole('navigation', { name: '작성 필요 서류' });
    await expect(saveButton(page)).toBeDisabled();
    await expect(page.getByRole('button', { name: '취소' })).toBeDisabled();
    await expect(page.getByRole('button', { name: '파일 변경' })).toBeDisabled();
    await expect(titleInput(page)).toBeDisabled();
    await expect(tabs.getByRole('button', { name: /이력서/ })).toBeDisabled();
    await expect(tabs.getByRole('button', { name: /자기소개서/ })).toBeDisabled();
    response.resolve();

    await expect(page.getByRole('alert')).toHaveText(
      '포트폴리오를 분석하고 있어 파일을 바꿀 수 없어요. 잠시 후 다시 시도해주세요.',
    );
    await expect(titleInput(page)).toHaveValue('실패해도 남는 제목');
    await expect(editForm(page)).toContainText('바꿀 파일.pdf');
    await expect(saveButton(page)).toBeEnabled();
    expect(api.portfolio.writes).toEqual([]);
  });

  for (const [code, status, message] of [
    [
      'PORTFOLIO_ALREADY_EXISTS',
      409,
      '이미 등록된 포트폴리오가 있어요. 새로고침 후 다시 시도해주세요.',
    ],
    ['PORTFOLIO_FILE_TOO_LARGE', 413, '10MB 이하의 PDF 파일을 선택해주세요.'],
    ['PORTFOLIO_INVALID_FILE_TYPE', 400, 'PDF 파일을 선택해주세요.'],
    ['', 500, '저장하지 못했어요. 다시 시도해주세요.'],
  ] as const) {
    test(`AC7 등록이 ${status} ${code || '오류'}로 실패하면 문구를 보이고 입력을 유지한다`, async ({
      page,
    }) => {
      await mockMember(page, true);
      await page.route('**/api/job-postings/posting-1/portfolio', (route) =>
        route.request().method() === 'POST'
          ? route.fulfill({ status, json: code ? { errorCode: code } : {} })
          : route.fallback(),
      );
      await page.goto(portfolioPath);
      await fileInput(page).setInputFiles(pdf('유지할 파일.pdf'));
      await saveButton(page).click();
      await expect(page.getByRole('alert')).toHaveText(message);
      await expect(titleInput(page)).toHaveValue('유지할 파일');
      await expect(registerForm(page)).toContainText('유지할 파일.pdf');
    });
  }

  test('AC7 삭제가 실패하면 카드를 유지하고 삭제 실패 문구를 보인다', async ({ page }) => {
    await mockMember(page, true, [serverPosting], {}, { 'posting-1': savedPortfolio });
    await page.route('**/api/job-postings/posting-1/portfolio', (route) =>
      route.request().method() === 'DELETE' ? route.fulfill({ status: 500 }) : route.fallback(),
    );
    await page.goto(portfolioPath);
    await page.getByRole('button', { name: `${savedPortfolio.title} 삭제` }).click();
    await expect(page.getByRole('alert')).toHaveText('삭제하지 못했어요. 다시 시도해주세요.');
    await expect(page.getByRole('heading', { name: savedPortfolio.title })).toBeVisible();
  });

  test('AC7 요청 중 화면을 벗어난 뒤 실패하면 실패 토스트를 보인다', async ({ page }) => {
    await mockMember(page, true);
    const response = Promise.withResolvers<void>();
    await page.route('**/api/job-postings/posting-1/portfolio', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      await response.promise;
      await route.fulfill({ status: 413, json: { errorCode: 'PORTFOLIO_FILE_TOO_LARGE' } });
    });
    await page.goto(portfolioPath);
    await fileInput(page).setInputFiles(pdf());
    await saveButton(page).click();
    await page.getByRole('button', { name: /공고 상세/ }).click();
    await expect(page).toHaveURL('/preparation/posting-1');
    response.resolve();
    await expect(page.getByText('10MB 이하의 PDF 파일을 선택해주세요.')).toBeVisible();
  });

  for (const [registered, label] of [
    [true, '작성 완료'],
    [false, '미작성'],
  ] as const) {
    test(`AC8 공고 상세는 포트폴리오 ${registered ? '등록' : '미등록'}을 ${label}로 보인다`, async ({
      page,
    }) => {
      await mockMember(
        page,
        true,
        [serverPosting],
        {},
        registered ? { 'posting-1': savedPortfolio } : {},
      );
      await page.goto('/preparation/posting-1');
      const row = page
        .getByRole('region', { name: '지원서류 준비 현황' })
        .getByRole('listitem')
        .filter({ hasText: '포트폴리오' });
      await expect(row).toContainText(label);
    });
  }

  test('AC8 조회 중·실패에도 공고 상세를 보이고 포트폴리오 배지만 숨긴다', async ({ page }) => {
    await mockMember(page, true, [serverPosting], {}, { 'posting-1': savedPortfolio });
    const response = Promise.withResolvers<void>();
    await page.route('**/api/job-postings/posting-1/portfolio', async (route) => {
      await response.promise;
      await route.fulfill({ status: 500 });
    });
    await page.goto('/preparation/posting-1');
    await expect(page.getByRole('heading', { level: 1, name: '프론트엔드 개발자' })).toBeVisible();
    const row = page
      .getByRole('region', { name: '지원서류 준비 현황' })
      .getByRole('listitem')
      .filter({ hasText: '포트폴리오' });
    const badges = /미작성|작성 중|작성 완료/;
    await expect(row).not.toContainText(badges);
    response.resolve();
    await expect(page.getByRole('button', { name: '포트폴리오 작성하기' })).toBeVisible();
    await expect(row).not.toContainText(badges);
    await expect(page.getByRole('button', { name: '다시 시도' })).toHaveCount(0);
  });
});
