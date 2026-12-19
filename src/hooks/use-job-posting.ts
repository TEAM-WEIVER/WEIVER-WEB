import { useCallback } from 'react';

import { useApiResource } from '@/hooks/use-api-resource';
import { isJobPostingNotFound, loadJobPosting } from '@/lib/job-posting-api';
import type { JobPostingDetail } from '@/pages/preparation/_types/job-posting-detail';

export type JobPostingState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'notFound' }
  | { status: 'ready'; posting: JobPostingDetail };

/** `postingId`가 없으면 조회하지 않는다. */
export function useJobPosting(postingId: string | null) {
  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const posting = postingId ? await loadJobPosting(postingId, signal) : undefined;
        return { postingId, posting };
      } catch (error) {
        // 실패도 어느 공고의 결과인지 구분할 수 있게 postingId와 함께 돌려준다.
        return { postingId, failure: isJobPostingNotFound(error) ? 'notFound' : 'error' } as const;
      }
    },
    [postingId],
  );
  const { state: resource, retry } = useApiResource(load);
  let state: JobPostingState = { status: 'loading' };
  // 공고를 바꾼 직후에는 이전 공고의 결과를 보이지 않는다.
  if (resource.status === 'ready' && resource.data.postingId === postingId) {
    const { posting, failure } = resource.data;
    if (failure) state = { status: failure };
    else if (posting) state = { status: 'ready', posting };
  }
  return { state, retry };
}
