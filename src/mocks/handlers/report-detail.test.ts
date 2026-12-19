import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';

import {
  reportAnalysisA,
  reportAnalysisB,
  reportFitA,
  reportFitB,
  reportTranscriptB,
} from '../fixtures/report-analysis';
import { dataEngineerSessionIds, reportPostingFixtures } from '../fixtures/report-postings';
import { reportDetailHandlers } from './report-detail';

const origin = 'https://mock.example.test/api';
const server = setupServer(...reportDetailHandlers);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => sessionStorage.removeItem('weiver.auth.role'));
afterAll(() => server.close());

it('회원 공고의 회차와 공고별 지원서에 같은 공고 ID를 반환한다', async () => {
  sessionStorage.setItem('weiver.auth.role', 'APPLICANT');
  for (const { posting, sessions } of reportPostingFixtures) {
    const url = origin + '/job-postings/' + posting.postingPublicId;
    const post = await fetch(url);
    const resume = await fetch(url + '/resume');
    expect((await post.json()).data).toEqual(posting);
    expect((await resume.json()).data).toMatchObject({
      resumeType: 'APPLICATION',
      postingPublicId: posting.postingPublicId,
      workExperiences: expect.any(Array),
    });
    for (const session of sessions) {
      const response = await fetch(origin + '/interviews/' + session.interview_session_id);
      const { data } = await response.json();
      expect(data).toMatchObject({ ...session, posting_public_id: posting.postingPublicId });
      if (session.status === 'REPORT_COMPLETED') {
        expect(
          data.report.skill_analysis.criteria_summary.technical_accuracy.rationale,
        ).toBeTruthy();
      } else {
        expect(data.report).toBeNull();
      }
    }
  }
});

it('바다데이터의 최신·이전 회차에서 각 회차의 분석만 읽는다', async () => {
  sessionStorage.setItem('weiver.auth.role', 'APPLICANT');
  const sessions =
    reportPostingFixtures.find(({ posting }) => posting.companyName === '바다데이터')?.sessions ??
    [];
  expect(sessions).toHaveLength(2);
  const reports = await Promise.all(
    sessions.map(async ({ interview_session_id }) => {
      const response = await fetch(origin + '/interviews/' + interview_session_id);
      return (await response.json()).data.report;
    }),
  );
  expect(reports).toEqual([reportAnalysisB, reportAnalysisA]);
});

it('목록은 리포트가 나온 세션만 세고 최신 리포트 세션을 가장 최근에 시작한 공고부터 돌려준다', async () => {
  sessionStorage.setItem('weiver.auth.role', 'APPLICANT');
  const { data } = await (await fetch(origin + '/interview-reports')).json();
  expect(
    data.map((item: Record<string, unknown>) => [item.company_name, item.interview_count]),
  ).toEqual([
    ['바다데이터', 2],
    ['나무랩', 1],
    ['모래소프트', 1],
  ]);
  const [frontend] = reportPostingFixtures;
  expect(frontend.sessions[0].status).toBe('FINISHED');
  expect(data[2]).toMatchObject({
    posting_public_id: frontend.posting.postingPublicId,
    latest_interview_session_id: frontend.sessions[1].interview_session_id,
  });
});

it('가공 리포트와 스크립트는 세션별 값을, 리포트 없는 세션은 리포트 미생성 404를 돌려준다', async () => {
  sessionStorage.setItem('weiver.auth.role', 'APPLICANT');
  const report = async (id: string) =>
    (await (await fetch(origin + '/interviews/' + id + '/report')).json()).data;
  expect(await report(dataEngineerSessionIds.latest)).toMatchObject(reportFitB);
  expect(await report(dataEngineerSessionIds.previous)).toMatchObject(reportFitA);
  const transcript = await fetch(
    origin + '/interviews/' + dataEngineerSessionIds.latest + '/transcript',
  );
  expect((await transcript.json()).data).toMatchObject({
    interview_session_id: dataEngineerSessionIds.latest,
    ...reportTranscriptB,
  });
  const pending = await fetch(
    origin + '/interviews/' + reportPostingFixtures[0].sessions[0].interview_session_id + '/report',
  );
  expect(pending.status).toBe(404);
  expect((await pending.json()).errorCode).toBe('DETAIL_ANALYSIS_REPORT_NOT_FOUND');
  const missing = await fetch(origin + '/interviews/missing/report');
  expect((await missing.json()).errorCode).toBe('INTERVIEW_SESSION_NOT_FOUND');
});

it.each([
  '/interviews/missing',
  '/interviews/missing/report',
  '/interviews/missing/transcript',
  '/job-postings/missing',
  '/job-postings/missing/resume',
])('%s는 비회원에게 401, 회원에게 404를 돌려준다', async (path) => {
  expect((await fetch(origin + path)).status).toBe(401);
  expect((await fetch(origin + '/interview-reports')).status).toBe(401);
  sessionStorage.setItem('weiver.auth.role', 'APPLICANT');
  expect((await fetch(origin + path)).status).toBe(404);
});
