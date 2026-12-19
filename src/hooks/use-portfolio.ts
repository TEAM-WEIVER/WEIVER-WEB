import { useCallback, useEffect, useRef, useState } from 'react';

import { useApiResource } from '@/hooks/use-api-resource';
import { isJobPostingNotFound } from '@/lib/job-posting-api';
import {
  createPortfolio,
  deletePortfolio,
  loadPortfolio,
  updatePortfolio,
  type PortfolioDraft,
  type SavedPortfolio,
} from '@/lib/portfolio-api';
import { requestWithDeadline } from '@/lib/request-with-deadline';

const UPLOAD_TIMEOUT_MS = 60_000;

export type PortfolioState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'notFound' }
  | { status: 'ready'; portfolio: SavedPortfolio | null };

type LoadResult =
  | { postingId: string; portfolio: SavedPortfolio | null; failure?: undefined }
  | { postingId: string; failure: 'notFound' | 'error' };

/**
 * 공고별 포트폴리오 조회·등록·수정·삭제.
 * 쓰기 결과는 같은 조회 결과 위에서만 우선하고, 반영하는 동안 로딩 상태로 돌아가지 않는다.
 */
export function usePortfolio(postingId: string) {
  const load = useCallback(
    async (signal?: AbortSignal): Promise<LoadResult> => {
      try {
        return { postingId, portfolio: await loadPortfolio(postingId, signal) };
      } catch (error) {
        // 404 `PORTFOLIO_NOT_FOUND`는 `loadPortfolio`가 `null`로 바꾸므로 남은 404는 공고 없음이다.
        return { postingId, failure: isJobPostingNotFound(error) ? 'notFound' : 'error' };
      }
    },
    [postingId],
  );
  const { state: resource, retry } = useApiResource(load);
  const [saved, setSaved] = useState<{
    base: LoadResult;
    portfolio: SavedPortfolio | null;
  } | null>(null);
  const current = useRef<{ postingId: string; base: LoadResult | null }>({
    postingId,
    base: null,
  });
  const base = resource.status === 'ready' ? resource.data : null;
  useEffect(() => {
    current.current = { postingId, base };
  }, [postingId, base]);

  /** 응답을 기다리는 동안 다른 공고로 바뀌었으면 반영하지 않는다. */
  const apply = useCallback((target: string, portfolio: SavedPortfolio | null) => {
    const { postingId: currentId, base: currentBase } = current.current;
    if (currentId === target && currentBase) setSaved({ base: currentBase, portfolio });
  }, []);

  const save = useCallback(
    async (draft: PortfolioDraft) => {
      const target = postingId;
      await requestWithDeadline(
        (signal) =>
          draft.mode === 'create'
            ? createPortfolio(target, draft, signal)
            : updatePortfolio(target, draft, signal),
        new AbortController(),
        UPLOAD_TIMEOUT_MS,
      );
      // 쓰기 응답에는 데이터가 없으므로 다시 조회한다.
      // 재조회만 실패하면 저장은 성공으로 보고, 같은 공고를 보고 있으면 처음부터 다시 조회해 서버 상태로 맞춘다.
      let portfolio: SavedPortfolio | null;
      try {
        portfolio = await requestWithDeadline(
          (signal) => loadPortfolio(target, signal),
          new AbortController(),
        );
      } catch {
        if (current.current.postingId === target) retry();
        return;
      }
      apply(target, portfolio);
    },
    [postingId, apply, retry],
  );

  const remove = useCallback(async () => {
    const target = postingId;
    await requestWithDeadline((signal) => deletePortfolio(target, signal), new AbortController());
    apply(target, null);
  }, [postingId, apply]);

  let state: PortfolioState = { status: 'loading' };
  // 공고를 바꾼 직후에는 이전 공고의 결과를 보이지 않는다.
  if (base && base.postingId === postingId) {
    if (base.failure) state = { status: base.failure };
    else
      state = {
        status: 'ready',
        portfolio: saved?.base === base ? saved.portfolio : base.portfolio,
      };
  }
  return { state, retry, save, remove };
}
