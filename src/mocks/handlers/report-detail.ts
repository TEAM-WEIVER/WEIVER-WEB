import { http, HttpResponse } from 'msw';

import type { InterviewReport } from '@/lib/report-detail-api';

import {
  legacyReportAnalysis,
  legacyReportFit,
  legacyReportTranscript,
  reportAnalysisA,
  reportAnalysisB,
  reportFitA,
  reportFitB,
  reportTranscriptA,
  reportTranscriptB,
} from '../fixtures/report-analysis';
import { allJobPostings } from '../fixtures/job-postings';
import { dataEngineerSessionIds, reportPostingFixtures } from '../fixtures/report-postings';

const dataEngineerReports: Record<string, InterviewReport> = {
  [dataEngineerSessionIds.latest]: reportAnalysisB,
  [dataEngineerSessionIds.previous]: reportAnalysisA,
};

const dataEngineerFits: Record<string, object> = {
  [dataEngineerSessionIds.latest]: reportFitB,
  [dataEngineerSessionIds.previous]: reportFitA,
};

const dataEngineerTranscripts: Record<string, object> = {
  [dataEngineerSessionIds.latest]: reportTranscriptB,
  [dataEngineerSessionIds.previous]: reportTranscriptA,
};

function findSession(sessionId: unknown) {
  for (const { posting, sessions } of reportPostingFixtures) {
    const session = sessions.find((item) => item.interview_session_id === sessionId);
    if (session) return { posting, session };
  }
  return null;
}

const completed = (status: string) => status === 'REPORT_COMPLETED';

/** 리포트가 나온 세션만 세고, 리포트가 있는 최신 세션을 가장 최근에 시작한 공고부터 돌려준다. */
export function interviewReportSummaries() {
  return reportPostingFixtures
    .flatMap(({ posting, sessions }) => {
      const reported = sessions.filter(({ status }) => completed(status));
      if (reported.length === 0) return [];
      const summary = {
        posting_public_id: posting.postingPublicId,
        company_name: posting.companyName,
        position_name: posting.positionName,
        interview_count: reported.length,
        latest_interview_session_id: reported[0].interview_session_id,
      };
      return [{ latestStartedAt: reported[0].started_at, summary }];
    })
    .sort((a, b) => b.latestStartedAt.localeCompare(a.latestStartedAt))
    .map(({ summary }) => summary);
}

const ok = (data: unknown) => HttpResponse.json({ status: 'OK', code: 200, data, message: 'OK' });
const notFound = () => HttpResponse.json({ message: '찾을 수 없어요.' }, { status: 404 });
const unauthorized = () => HttpResponse.json({ message: '로그인이 필요해요.' }, { status: 401 });
const sessionNotFound = () =>
  HttpResponse.json(
    { errorCode: 'INTERVIEW_SESSION_NOT_FOUND', message: '면접 세션을 찾을 수 없어요.' },
    { status: 404 },
  );
const isMember = () => sessionStorage.getItem('weiver.auth.role') === 'APPLICANT';

export const reportDetailHandlers = [
  http.get('*/api/interview-reports', () => {
    if (!isMember()) return unauthorized();
    return ok(interviewReportSummaries());
  }),
  http.get('*/api/interviews/:sessionId', ({ params }) => {
    if (!isMember()) return unauthorized();
    const found = findSession(params.sessionId);
    if (!found) return notFound();
    const { posting, session } = found;
    return ok({
      ...session,
      posting_public_id: posting.postingPublicId,
      report: completed(session.status)
        ? (dataEngineerReports[session.interview_session_id] ?? legacyReportAnalysis)
        : null,
    });
  }),
  http.get('*/api/interviews/:sessionId/report', ({ params }) => {
    if (!isMember()) return unauthorized();
    const found = findSession(params.sessionId);
    if (!found) return sessionNotFound();
    const { posting, session } = found;
    if (!completed(session.status)) {
      return HttpResponse.json(
        { errorCode: 'DETAIL_ANALYSIS_REPORT_NOT_FOUND', message: '리포트가 아직 없어요.' },
        { status: 404 },
      );
    }
    return ok({
      interview_session_id: session.interview_session_id,
      posting_public_id: posting.postingPublicId,
      started_at: session.started_at,
      ...(dataEngineerFits[session.interview_session_id] ?? legacyReportFit),
    });
  }),
  http.get('*/api/interviews/:sessionId/transcript', ({ params }) => {
    if (!isMember()) return unauthorized();
    const found = findSession(params.sessionId);
    if (!found) return sessionNotFound();
    const id = found.session.interview_session_id;
    return ok({
      interview_session_id: id,
      ...(dataEngineerTranscripts[id] ?? legacyReportTranscript),
    });
  }),
  http.get('*/api/job-postings/:postingId', ({ params }) => {
    if (!isMember()) return unauthorized();
    const posting = allJobPostings().find(
      ({ postingPublicId }) => postingPublicId === params.postingId,
    );
    return posting
      ? ok(posting)
      : HttpResponse.json(
          { errorCode: 'JOB_POSTING_NOT_FOUND', message: '공고를 찾을 수 없어요.' },
          { status: 404 },
        );
  }),
  http.get('*/api/job-postings/:postingId/resume', ({ params }) => {
    if (!isMember()) return unauthorized();
    const entry = reportPostingFixtures.find(
      ({ posting }) => posting.postingPublicId === params.postingId,
    );
    if (!entry) return notFound();
    return ok({
      postingPublicId: entry.posting.postingPublicId,
      resumeType: 'APPLICATION',
      workExperiences:
        entry === reportPostingFixtures[0]
          ? [
              {
                experienceId: 1,
                companyName: '느티스튜디오',
                position: '서비스 개발',
                startDate: '2024-02-01',
                endDate: null,
                employmentStatus: 'EMPLOYED',
                duties: '지원서 작성 화면의 사용성을 개선했습니다.',
              },
            ]
          : [],
    });
  }),
];
