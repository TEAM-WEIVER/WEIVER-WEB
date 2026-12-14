import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-client';
import * as coverLetterApi from '@/lib/cover-letter-api';

import { useCoverLetter } from './use-cover-letter';

const question = { id: 'q', question: '지원 동기', answer: '답변' };
const empty = { status: 'EMPTY' as const, questions: [] };
const saved = { status: 'FINAL' as const, questions: [{ ...question, id: 'server' }] };

afterEach(() => vi.restoreAllMocks());

describe('useCoverLetter', () => {
  it.each([
    [404, 'notFound'],
    [500, 'error'],
  ])('%i 실패 상태를 다른 공고에 적용하지 않는다', async (httpStatus, status) => {
    vi.spyOn(coverLetterApi, 'loadCoverLetter')
      .mockRejectedValueOnce(new ApiError('failed', httpStatus))
      .mockReturnValue(new Promise(() => {}));
    const { result, rerender } = renderHook(({ id }) => useCoverLetter(id), {
      initialProps: { id: 'posting-1' },
    });
    await waitFor(() => expect(result.current.state.status).toBe(status));
    rerender({ id: 'posting-2' });
    expect(result.current.state.status).toBe('loading');
  });

  it('저장 결과를 조회 결과보다 우선하고 다시 조회하면 새 조회 결과를 쓴다', async () => {
    const load = vi.spyOn(coverLetterApi, 'loadCoverLetter').mockResolvedValue(empty);
    const put = vi.spyOn(coverLetterApi, 'saveCoverLetter').mockResolvedValue(saved);
    const { result } = renderHook(() => useCoverLetter('posting-1'));
    await waitFor(() =>
      expect(result.current.state).toEqual({ status: 'ready', coverLetter: empty }),
    );

    await act(() => result.current.save({ questions: [question] }));
    expect(put).toHaveBeenCalledWith('posting-1', [question], expect.any(AbortSignal));
    expect(result.current.state).toEqual({ status: 'ready', coverLetter: saved });

    load.mockResolvedValue({ status: 'DRAFT', questions: [] });
    act(() => result.current.retry());
    await waitFor(() =>
      expect(result.current.state).toEqual({
        status: 'ready',
        coverLetter: { status: 'DRAFT', questions: [] },
      }),
    );
  });

  it('저장 실패는 reject하고 상태를 바꾸지 않는다', async () => {
    vi.spyOn(coverLetterApi, 'loadCoverLetter').mockResolvedValue(empty);
    vi.spyOn(coverLetterApi, 'saveCoverLetter').mockRejectedValue(new ApiError('failed', 500));
    const { result } = renderHook(() => useCoverLetter('posting-1'));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    await expect(result.current.save({ questions: [question] })).rejects.toBeInstanceOf(ApiError);
    expect(result.current.state).toEqual({ status: 'ready', coverLetter: empty });
  });

  it('공고를 바꾼 뒤 도착한 저장 응답은 다른 공고에 반영하지 않는다', async () => {
    vi.spyOn(coverLetterApi, 'loadCoverLetter').mockResolvedValue(empty);
    const response = Promise.withResolvers<typeof saved>();
    vi.spyOn(coverLetterApi, 'saveCoverLetter').mockReturnValue(response.promise);
    const { result, rerender } = renderHook(({ id }) => useCoverLetter(id), {
      initialProps: { id: 'posting-1' },
    });
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.save({ questions: [question] });
    });
    rerender({ id: 'posting-2' });
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    await act(async () => {
      response.resolve(saved);
      await pending;
    });
    expect(result.current.state).toEqual({ status: 'ready', coverLetter: empty });
  });
});
