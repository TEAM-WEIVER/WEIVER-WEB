import { z } from 'zod';

import { apiRequest } from './api-client';

export type ReportSessionSummary = {
  interviewSessionId: string;
  startedAt: string;
  status: string;
};

/** 역량 리포트 목록 카드 한 장(공고당 하나). */
export type ReportSummary = {
  postingPublicId: string;
  companyName: string;
  positionName: string;
  interviewCount: number;
  latestSessionId: string;
};

type InterviewSummaryResponse = {
  interview_session_id: string;
  started_at: string;
  status: string;
};

export async function loadPostingInterviews(
  postingPublicId: string,
  signal?: AbortSignal,
): Promise<ReportSessionSummary[]> {
  const { data } = await apiRequest<{ data: InterviewSummaryResponse[] }>(
    `/api/job-postings/${encodeURIComponent(postingPublicId)}/interviews`,
    { signal },
  );
  // 동률 처리까지 포함한 서버의 최근순과 시간대 없는 시작 시각 원문을 보존한다.
  return data.map(({ interview_session_id, started_at, status }) => ({
    interviewSessionId: interview_session_id,
    startedAt: started_at,
    status,
  }));
}

const reportSummary = z.object({
  posting_public_id: z.string().trim().min(1),
  company_name: z.string(),
  position_name: z.string(),
  interview_count: z.int().nonnegative(),
  latest_interview_session_id: z.string().trim().min(1),
});

/** 서버 순서를 유지하고, 형식이 깨진 항목만 버린다. */
export function toReportSummaries(data: unknown): ReportSummary[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((item) => {
    const parsed = reportSummary.safeParse(item);
    if (!parsed.success) return [];
    const {
      posting_public_id,
      company_name,
      position_name,
      interview_count,
      latest_interview_session_id,
    } = parsed.data;
    return [
      {
        postingPublicId: posting_public_id,
        companyName: company_name,
        positionName: position_name,
        interviewCount: interview_count,
        latestSessionId: latest_interview_session_id,
      },
    ];
  });
}

export async function loadReportSummaries(signal?: AbortSignal): Promise<ReportSummary[]> {
  const { data } = await apiRequest<{ data: unknown }>('/api/interview-reports', { signal });
  return toReportSummaries(data);
}
