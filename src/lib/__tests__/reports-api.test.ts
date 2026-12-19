import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest } from '../api-client';
import { loadPostingInterviews, loadReportSummaries, toReportSummaries } from '../reports-api';

vi.mock('../api-client', () => ({ apiRequest: vi.fn() }));

const request = vi.mocked(apiRequest);
const recent = {
  interview_session_id: 'session-2',
  started_at: '2026-12-06T09:00:00.123456',
  status: 'FINISHED',
};
const older = {
  interview_session_id: 'session-1',
  started_at: '2026-12-05T09:00:00',
  status: 'REPORT_COMPLETED',
};

describe('공고별 리포트 조회', () => {
  beforeEach(() => request.mockReset());

  it('단일 공고의 요청 신호와 시간대 없는 시각·회차 ID·상태·응답 순서를 보존한다', async () => {
    const signal = new AbortController().signal;
    request.mockResolvedValue({ data: [recent, older] });

    await expect(loadPostingInterviews('posting-1', signal)).resolves.toEqual([
      { interviewSessionId: 'session-2', startedAt: recent.started_at, status: 'FINISHED' },
      { interviewSessionId: 'session-1', startedAt: older.started_at, status: 'REPORT_COMPLETED' },
    ]);
    expect(request).toHaveBeenCalledWith('/api/job-postings/posting-1/interviews', { signal });
  });
});

describe('역량 리포트 목록 조회', () => {
  beforeEach(() => request.mockReset());

  const summary = {
    posting_public_id: 'posting-a',
    company_name: '카카오페이',
    position_name: 'AI 서비스 기획',
    interview_count: 2,
    latest_interview_session_id: 'session-2',
  };

  it('목록 API를 한 번만 호출하고 서버 순서와 리포트 세션 수·최신 세션을 그대로 옮긴다', async () => {
    const signal = new AbortController().signal;
    request.mockResolvedValue({
      data: [summary, { ...summary, posting_public_id: 'posting-b', interview_count: 1 }],
    });
    await expect(loadReportSummaries(signal)).resolves.toEqual([
      {
        postingPublicId: 'posting-a',
        companyName: '카카오페이',
        positionName: 'AI 서비스 기획',
        interviewCount: 2,
        latestSessionId: 'session-2',
      },
      expect.objectContaining({ postingPublicId: 'posting-b', interviewCount: 1 }),
    ]);
    expect(request.mock.calls).toEqual([['/api/interview-reports', { signal }]]);
  });

  it('형식이 깨진 항목만 버리고 빈 목록은 빈 배열로 돌려준다', () => {
    expect(
      toReportSummaries([
        summary,
        null,
        { ...summary, interview_count: '2' },
        { ...summary, interview_count: -1 },
        { ...summary, latest_interview_session_id: '  ' },
        { ...summary, company_name: undefined },
      ]),
    ).toHaveLength(1);
    expect(toReportSummaries([])).toEqual([]);
    expect(toReportSummaries(null)).toEqual([]);
  });

  it('목록 조회 실패를 빈 목록으로 바꾸지 않는다', async () => {
    const error = new Error('목록 조회 실패');
    request.mockRejectedValueOnce(error);
    await expect(loadReportSummaries()).rejects.toBe(error);
  });
});
