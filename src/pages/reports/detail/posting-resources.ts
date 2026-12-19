import { loadReportCareers, loadReportPosting } from '@/lib/report-detail-api';
import { loadPostingInterviews, type ReportSummary } from '@/lib/reports-api';

/** 상세 화면을 떠날 때까지 확인된 성공 응답만 재사용한다. */
export function reuseResult<T>(load: (signal?: AbortSignal) => Promise<T>, initial?: T) {
  let result = initial;
  return async (signal?: AbortSignal) => {
    if (result !== undefined) return result;
    const data = await load(signal);
    if (!signal?.aborted) result = data;
    return data;
  };
}

function postingResources(id: string, card?: ReportSummary) {
  return {
    id,
    posting: reuseResult(
      (signal) => loadReportPosting(id, signal),
      card && { companyName: card.companyName, positionName: card.positionName },
    ),
    // 목록 응답에는 회차가 없으므로 회차 선택기는 항상 공고의 모든 회차를 조회한다.
    sessions: reuseResult((signal) => loadPostingInterviews(id, signal)),
    careers: reuseResult((signal) => loadReportCareers(id, signal)),
  };
}

export type PostingResources = ReturnType<typeof postingResources>;

export function createPostingLookup(card?: ReportSummary | null) {
  let current: PostingResources | null = null;
  return (id: string | null) => {
    if (id === null) {
      current = null;
    } else if (current?.id !== id) {
      current = postingResources(id, card?.postingPublicId === id ? card : undefined);
    }
    card = undefined;
    return current;
  };
}
