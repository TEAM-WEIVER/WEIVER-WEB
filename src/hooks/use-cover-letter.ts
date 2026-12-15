import { useCallback, useEffect, useRef, useState } from 'react';

import { useApiResource } from '@/hooks/use-api-resource';
import { loadCoverLetter, saveCoverLetter, type SavedCoverLetter } from '@/lib/cover-letter-api';
import { isJobPostingNotFound } from '@/lib/job-posting-api';
import { requestWithDeadline } from '@/lib/request-with-deadline';
import type { CoverLetterDraft } from '@/pages/preparation/cover-letter/_model/cover-letter';

export type CoverLetterState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'notFound' }
  | { status: 'ready'; coverLetter: SavedCoverLetter };

type LoadResult =
  | { postingId: string; coverLetter: SavedCoverLetter; failure?: undefined }
  | { postingId: string; failure: 'notFound' | 'error' };

/** 공고별 자기소개서 조회·저장. 저장 결과는 같은 조회 결과 위에서만 우선한다. */
export function useCoverLetter(postingId: string) {
  const load = useCallback(
    async (signal?: AbortSignal): Promise<LoadResult> => {
      try {
        return { postingId, coverLetter: await loadCoverLetter(postingId, signal) };
      } catch (error) {
        return { postingId, failure: isJobPostingNotFound(error) ? 'notFound' : 'error' };
      }
    },
    [postingId],
  );
  const { state: resource, retry } = useApiResource(load);
  // 저장 결과는 어떤 조회 결과 위에서 저장했는지와 함께 둔다. 다시 조회하면 새 조회 결과를 쓴다.
  const [saved, setSaved] = useState<{ base: LoadResult; coverLetter: SavedCoverLetter } | null>(
    null,
  );
  const current = useRef<{ postingId: string; base: LoadResult | null }>({
    postingId,
    base: null,
  });
  const base = resource.status === 'ready' ? resource.data : null;
  useEffect(() => {
    current.current = { postingId, base };
  }, [postingId, base]);

  const save = useCallback(
    async (draft: CoverLetterDraft) => {
      const target = postingId;
      const coverLetter = await requestWithDeadline(
        (signal) => saveCoverLetter(target, draft.questions, signal),
        new AbortController(),
      );
      // 응답을 기다리는 동안 다른 공고로 바뀌었으면 반영하지 않는다.
      const { postingId: currentId, base: currentBase } = current.current;
      if (currentId === target && currentBase) setSaved({ base: currentBase, coverLetter });
    },
    [postingId],
  );

  let state: CoverLetterState = { status: 'loading' };
  // 공고를 바꾼 직후에는 이전 공고의 결과를 보이지 않는다.
  if (base && base.postingId === postingId) {
    if (base.failure) state = { status: base.failure };
    else
      state = {
        status: 'ready',
        coverLetter: saved?.base === base ? saved.coverLetter : base.coverLetter,
      };
  }
  return { state, retry, save };
}
