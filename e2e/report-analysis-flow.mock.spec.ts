import { expect, test } from '@playwright/test';

test('공고 리포트의 같은 회차에서 요약과 분석 탭을 읽고, 뒤로 가면 열린 근거를 지운다', async ({
  page,
}) => {
  await page.addInitScript(() => sessionStorage.setItem('weiver.auth.role', 'APPLICANT'));
  const detailRequests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() === 'GET' && /^\/api\/interviews\/[\w-]+$/.test(path)) {
      detailRequests.push(path);
    }
  });
  await page.goto('/reports');
  await page.getByRole('button', { name: '바다데이터 데이터 엔지니어 리포트 확인하기' }).click();
  await expect(page.getByRole('tab', { name: '요약', selected: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'AI 요약' })).toBeVisible();
  await expect(page.getByText('피드백을 검증할 새 실험을 설계했습니다.')).toBeVisible();
  const scorePanel = page.getByRole('complementary', { name: '선택 회차 평가 정보' });
  await expect(scorePanel.getByText('86', { exact: true })).toBeVisible();
  await expect(scorePanel.getByText('미제공', { exact: true })).toHaveCount(1);
  await expect(scorePanel.getByText('현재 프로필 기준')).toBeVisible();
  await expect(scorePanel.getByText('TypeScript', { exact: true })).toBeVisible();
  const latest = new URL(page.url()).pathname;
  const select = page.getByRole('combobox', { name: /회차/ });
  await page.getByRole('tab', { name: '스킬핏' }).click();
  await expect(page.getByText('Lv.5', { exact: false }).first()).toBeVisible();
  await page.getByRole('button', { name: '성장가능성 AI 스크립트 확인하기' }).click();
  await expect(page.getByRole('dialog')).toContainText('피드백을 받은 경험을 말해주세요.');
  await expect(page.getByRole('dialog')).toContainText('측정 기준');
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: '컬처핏' }).click();
  await expect(
    page.getByRole('article').filter({ has: page.getByRole('heading', { name: '안정·질서' }) }),
  ).toContainText('0%');
  expect(detailRequests).toEqual([`/api/interviews/${latest.split('/').at(-1)}`]);

  await select.click();
  await page.getByRole('option', { name: /1회차/ }).click();
  await expect(page).not.toHaveURL(new RegExp(latest + '$'));
  await expect(page.getByText('자율·혁신 84%', { exact: true })).toBeVisible();
  await expect(scorePanel.getByText('공격적 혁신가')).toBeVisible();
  await expect(scorePanel.getByText('77', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: '스킬핏' }).click();
  await page.getByRole('button', { name: '성장가능성 AI 스크립트 확인하기' }).click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByText('다음 배포에서 입력 단계를 바꾸고 효과를 다시 확인했습니다.', { exact: true }),
  ).toHaveCount(2);
  expect(detailRequests).toHaveLength(2);

  await page.goBack();
  await expect(page).toHaveURL(new RegExp(latest + '$'));
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Lv.5', { exact: false }).first()).toBeVisible();
});

test('최신 회차에 리포트가 없는 공고는 리포트가 있는 최신 회차로 열고 회차 선택기에는 모든 회차를 보인다', async ({
  page,
}) => {
  await page.addInitScript(() => sessionStorage.setItem('weiver.auth.role', 'APPLICANT'));
  const listRequests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path === '/api/interview-reports' || path === '/api/job-postings') listRequests.push(path);
  });
  await page.goto('/reports');
  const card = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: '프론트엔드 개발자' }) });
  await expect(card).toContainText('1회 진행');
  await card.getByRole('button', { name: '모래소프트 프론트엔드 개발자 리포트 확인하기' }).click();
  await expect(page).toHaveURL('/reports/27b5a50e-b257-4936-8e61-15726d998eaa');
  await page.getByRole('combobox', { name: '면접 회차' }).click();
  await expect(page.getByRole('option')).toHaveCount(2);
  await page.getByRole('option', { name: /2회차/ }).click();
  await expect(page).toHaveURL('/reports/2eacd6ec-33da-4fa0-a7b2-e02233fd35b6');
  await expect(page.getByText('아직 이 회차의 분석 결과가 없어요.')).toBeVisible();
  expect(listRequests).toEqual(['/api/interview-reports']);
});
