import type { Page, Route } from '@playwright/test';

export const posting = {
  postingPublicId: '23400000-0000-4000-8000-000000000010',
  companyName: '솔빛연구소',
  positionName: '프론트엔드 개발자',
};
export const otherPosting = {
  postingPublicId: '23400000-0000-4000-8000-000000000020',
  companyName: '은하연구소',
  positionName: '서버 개발자',
};
export const latest = {
  interview_session_id: '23400000-0000-4000-8000-000000000002',
  started_at: '2026-12-06T16:00:00',
  status: 'REPORT_COMPLETED',
};
export const previous = {
  interview_session_id: '23400000-0000-4000-8000-000000000001',
  started_at: '2026-12-06T09:00:00',
  status: 'REPORT_COMPLETED',
};
export const otherSession = {
  interview_session_id: '23400000-0000-4000-8000-000000000003',
  started_at: '2026-12-02T12:00:00',
  status: 'REPORT_COMPLETED',
};

export const latestReason = '두 가지 구현의 응답 시간을 측정해 비교했습니다.';
export const previousReason = '이전 프로젝트에서 측정한 시간을 설명했습니다.';
export const applicationCompany = '지원서에 기록한 회사';
export const commonCompany = '회원 공통 경력 회사';
export const profileEmail = 'applicant@example.test';

export function detail(
  session: typeof latest,
  postingId: string | null,
  reason: string,
  score: number,
) {
  return {
    ...session,
    posting_public_id: postingId,
    report: {
      skill_analysis: {
        overall_score: score,
        criteria_summary: {
          technical_accuracy: { assessment_status: 'scored', score: 4, rationale: reason },
        },
      },
      culture_analysis: { culture_axis: { x_axis: score === 0 ? -1 : 1, y_axis: 0 } },
    },
  };
}

/** `GET /api/interviews/{id}/report` 응답. 점수·스타일·기술스택 키워드는 이 응답에서 읽는다. */
export function reportView(
  session: typeof latest,
  postingId: string | null,
  score: number,
  style: string,
) {
  return {
    interview_session_id: session.interview_session_id,
    posting_public_id: postingId,
    started_at: session.started_at,
    skill_fit: {
      overall_score: score,
      competencies: [
        {
          key: 'learning',
          name: '성장가능성',
          percentage: 80,
          evidence_question_codes: ['S_02_00', 'S_01_00'],
        },
      ],
      technical_accuracy: { level: 4, description: '기술 정확성 평가 이유입니다.' },
      skill_tags: ['React', 'TypeScript'],
    },
    culture_fit: {
      culturefit_style: style,
      top_two_axes: [{ key: 'openness_to_change', name: '자율·혁신', percentage: 84 }],
      axes: [
        {
          key: 'openness_to_change',
          name: '자율·혁신',
          percentage: 84,
          sub_traits: [{ name: '자기방향', percentage: 88 }],
        },
      ],
    },
  };
}

export const firstQuestion = '가장 어려웠던 기술 문제는 무엇이었나요?';
export const firstAnswer = '캐시 무효화 시점을 정하는 문제였습니다.';
export const secondQuestion = '그 경험에서 무엇을 배웠나요?';

export function transcript(session: typeof latest) {
  return {
    interview_session_id: session.interview_session_id,
    skill: [
      { question_code: 'S_01_00', sequence: 1, question: firstQuestion, answer: firstAnswer },
      {
        question_code: 'S_02_00',
        sequence: 2,
        question: secondQuestion,
        answer: '측정 지표를 먼저 합의해야 한다는 점을 배웠습니다.',
      },
    ],
    culture: [],
  };
}

export const latestDetail = detail(latest, posting.postingPublicId, latestReason, 77);
export const previousDetail = detail(previous, posting.postingPublicId, previousReason, 0);
export const latestView = reportView(latest, posting.postingPublicId, 77, '공격적 혁신가');
export const previousView = reportView(previous, posting.postingPublicId, 60, '전략적 수호자');
export const latestUrl = `/reports/${latest.interview_session_id}`;
export const previousUrl = `/reports/${previous.interview_session_id}`;
export const postingApi = `/api/job-postings/${posting.postingPublicId}`;
export const latestApi = `/api/interviews/${latest.interview_session_id}`;
export const previousApi = `/api/interviews/${previous.interview_session_id}`;
export const latestReportApi = `${latestApi}/report`;
export const latestTranscriptApi = `${latestApi}/transcript`;
export const reportsApi = '/api/interview-reports';

const career = {
  experienceId: 1,
  companyName: applicationCompany,
  position: '개발자',
  startDate: '2024-02-01',
  endDate: null,
  duties: '사용자 화면 개발',
  employmentStatus: 'EMPLOYED',
};
export const applicationResume = {
  resumeType: 'APPLICATION',
  postingPublicId: posting.postingPublicId,
  workExperiences: [career],
};

export function fulfillData(route: Route, data: unknown) {
  return route.fulfill({ json: { status: 'OK', code: 200, message: null, data } });
}

export async function mockReportSessions(page: Page, signedIn = true) {
  if (signedIn) {
    await page.addInitScript(() => sessionStorage.setItem('weiver.auth.role', 'APPLICANT'));
  }
  const otherPostingApi = `/api/job-postings/${otherPosting.postingPublicId}`;
  const responses = new Map<string, unknown>([
    ['/api/auth/csrf', { csrfToken: 'mock-csrf' }],
    ['/api/auth/reissue', { accessToken: 'mock-token' }],
    ['/api/resumes/master', { draft: null }],
    [
      '/api/applicants',
      {
        ApplicantDTO: { name: '김예시', email: profileEmail },
        WorkExperienceDTO: [{ ...career, companyName: commonCompany }],
      },
    ],
    ['/api/job-postings', [posting, otherPosting]],
    [
      reportsApi,
      [
        {
          posting_public_id: posting.postingPublicId,
          company_name: posting.companyName,
          position_name: posting.positionName,
          interview_count: 2,
          latest_interview_session_id: latest.interview_session_id,
        },
        {
          posting_public_id: otherPosting.postingPublicId,
          company_name: otherPosting.companyName,
          position_name: otherPosting.positionName,
          interview_count: 1,
          latest_interview_session_id: otherSession.interview_session_id,
        },
      ],
    ],
    [postingApi, posting],
    [`${postingApi}/interviews`, [latest, previous]],
    [`${postingApi}/resume`, applicationResume],
    [otherPostingApi, otherPosting],
    [`${otherPostingApi}/interviews`, [otherSession]],
    [
      `${otherPostingApi}/resume`,
      { ...applicationResume, postingPublicId: otherPosting.postingPublicId, workExperiences: [] },
    ],
    [latestApi, latestDetail],
    [previousApi, previousDetail],
    [latestReportApi, latestView],
    [`${previousApi}/report`, previousView],
    [latestTranscriptApi, transcript(latest)],
    [`${previousApi}/transcript`, transcript(previous)],
    [
      `/api/interviews/${otherSession.interview_session_id}/report`,
      reportView(otherSession, otherPosting.postingPublicId, 45, '안정적 조력가'),
    ],
    [`/api/interviews/${otherSession.interview_session_id}/transcript`, transcript(otherSession)],
    [
      `/api/interviews/${otherSession.interview_session_id}`,
      detail(otherSession, otherPosting.postingPublicId, '다른 공고의 평가입니다.', 45),
    ],
  ]);
  const paths: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() === 'GET' && path.startsWith('/api/')) paths.push(path);
  });
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    return responses.has(path)
      ? fulfillData(route, responses.get(path))
      : route.fulfill({ status: 404 });
  });
  return paths;
}
