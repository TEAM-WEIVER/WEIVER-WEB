import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-client';
import * as portfolioApi from '@/lib/portfolio-api';

import { usePortfolio } from './use-portfolio';

const saved = {
  portfolioPublicId: 'portfolio-1',
  title: '포트폴리오',
  fileName: 'portfolio.pdf',
  fileType: 'application/pdf',
  fileSize: 1024,
  downloadUrl: 'https://example.com/portfolio.pdf',
};
const pdf = new File(['%PDF-1.7'], 'portfolio.pdf', { type: 'application/pdf' });

afterEach(() => vi.restoreAllMocks());

describe('usePortfolio', () => {
  it.each([
    [new ApiError('failed', 404, 'JOB_POSTING_NOT_FOUND'), 'notFound'],
    [new ApiError('failed', 500), 'error'],
  ])('실패 상태(%s)를 다른 공고에 적용하지 않는다', async (failure, status) => {
    vi.spyOn(portfolioApi, 'loadPortfolio')
      .mockRejectedValueOnce(failure)
      .mockReturnValue(new Promise(() => {}));
    const { result, rerender } = renderHook(({ id }) => usePortfolio(id), {
      initialProps: { id: 'posting-1' },
    });
    await waitFor(() => expect(result.current.state.status).toBe(status));
    rerender({ id: 'posting-2' });
    expect(result.current.state.status).toBe('loading');
  });

  it('등록 후 다시 조회한 결과를 로딩 없이 반영한다', async () => {
    const load = vi.spyOn(portfolioApi, 'loadPortfolio').mockResolvedValue(null);
    const create = vi.spyOn(portfolioApi, 'createPortfolio').mockResolvedValue();
    const { result } = renderHook(() => usePortfolio('posting-1'));
    await waitFor(() => expect(result.current.state).toEqual({ status: 'ready', portfolio: null }));

    load.mockResolvedValue(saved);
    const states: string[] = [];
    await act(async () => {
      const pending = result.current.save({ mode: 'create', title: '포트폴리오', file: pdf });
      states.push(result.current.state.status);
      await pending;
    });
    expect(create).toHaveBeenCalledWith(
      'posting-1',
      { mode: 'create', title: '포트폴리오', file: pdf },
      expect.any(AbortSignal),
    );
    expect(load).toHaveBeenCalledTimes(2);
    expect(states).not.toContain('loading');
    expect(result.current.state).toEqual({ status: 'ready', portfolio: saved });
  });

  it('수정은 PATCH 후 다시 조회한다', async () => {
    const load = vi.spyOn(portfolioApi, 'loadPortfolio').mockResolvedValue(saved);
    const update = vi.spyOn(portfolioApi, 'updatePortfolio').mockResolvedValue();
    const { result } = renderHook(() => usePortfolio('posting-1'));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    load.mockResolvedValue({ ...saved, title: '새 제목' });
    await act(() => result.current.save({ mode: 'update', title: '새 제목' }));
    expect(update).toHaveBeenCalledWith(
      'posting-1',
      { mode: 'update', title: '새 제목' },
      expect.any(AbortSignal),
    );
    expect(result.current.state).toEqual({
      status: 'ready',
      portfolio: { ...saved, title: '새 제목' },
    });
  });

  it('쓰기 성공 후 재조회만 실패하면 성공으로 보고 처음부터 다시 조회한다', async () => {
    const load = vi.spyOn(portfolioApi, 'loadPortfolio').mockResolvedValue(saved);
    vi.spyOn(portfolioApi, 'updatePortfolio').mockResolvedValue();
    const { result } = renderHook(() => usePortfolio('posting-1'));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    const updated = { ...saved, title: '새 제목' };
    load.mockRejectedValueOnce(new ApiError('failed', 500)).mockResolvedValue(updated);
    await act(() => result.current.save({ mode: 'update', title: '새 제목' }));
    await waitFor(() =>
      expect(result.current.state).toEqual({ status: 'ready', portfolio: updated }),
    );
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('재조회가 실패해도 다른 공고로 바뀌었으면 다시 조회하지 않는다', async () => {
    const load = vi.spyOn(portfolioApi, 'loadPortfolio').mockResolvedValue(null);
    const response = Promise.withResolvers<void>();
    vi.spyOn(portfolioApi, 'createPortfolio').mockReturnValue(response.promise);
    const { result, rerender } = renderHook(({ id }) => usePortfolio(id), {
      initialProps: { id: 'posting-1' },
    });
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.save({ mode: 'create', title: '포트폴리오', file: pdf });
    });
    rerender({ id: 'posting-2' });
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    load.mockRejectedValueOnce(new ApiError('failed', 500));
    await act(async () => {
      response.resolve();
      await pending;
    });
    // 첫 공고 조회, 다른 공고 조회, 실패한 재조회만 있다.
    expect(load).toHaveBeenCalledTimes(3);
    expect(result.current.state).toEqual({ status: 'ready', portfolio: null });
  });

  it('쓰기 실패는 reject하고 상태를 바꾸지 않는다', async () => {
    const load = vi.spyOn(portfolioApi, 'loadPortfolio').mockResolvedValue(null);
    vi.spyOn(portfolioApi, 'createPortfolio').mockRejectedValue(
      new ApiError('exists', 409, 'PORTFOLIO_ALREADY_EXISTS'),
    );
    const { result } = renderHook(() => usePortfolio('posting-1'));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    await expect(
      result.current.save({ mode: 'create', title: '포트폴리오', file: pdf }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(load).toHaveBeenCalledTimes(1);
    expect(result.current.state).toEqual({ status: 'ready', portfolio: null });
  });

  it('삭제하면 null로 반영하고 다시 조회하면 새 조회 결과를 쓴다', async () => {
    const load = vi.spyOn(portfolioApi, 'loadPortfolio').mockResolvedValue(saved);
    const remove = vi.spyOn(portfolioApi, 'deletePortfolio').mockResolvedValue();
    const { result } = renderHook(() => usePortfolio('posting-1'));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    await act(() => result.current.remove());
    expect(remove).toHaveBeenCalledWith('posting-1', expect.any(AbortSignal));
    expect(load).toHaveBeenCalledTimes(1);
    expect(result.current.state).toEqual({ status: 'ready', portfolio: null });

    act(() => result.current.retry());
    await waitFor(() =>
      expect(result.current.state).toEqual({ status: 'ready', portfolio: saved }),
    );
  });

  it('공고를 바꾼 뒤 도착한 응답은 다른 공고에 반영하지 않는다', async () => {
    vi.spyOn(portfolioApi, 'loadPortfolio').mockResolvedValue(null);
    const response = Promise.withResolvers<void>();
    vi.spyOn(portfolioApi, 'createPortfolio').mockReturnValue(response.promise);
    const { result, rerender } = renderHook(({ id }) => usePortfolio(id), {
      initialProps: { id: 'posting-1' },
    });
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.save({ mode: 'create', title: '포트폴리오', file: pdf });
    });
    rerender({ id: 'posting-2' });
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    vi.mocked(portfolioApi.loadPortfolio).mockResolvedValue(saved);
    await act(async () => {
      response.resolve();
      await pending;
    });
    expect(result.current.state).toEqual({ status: 'ready', portfolio: null });
  });
});
