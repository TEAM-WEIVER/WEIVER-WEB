import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api-client';
import * as jobPostingApi from '@/lib/job-posting-api';

import { useJobPosting } from './use-job-posting';

describe('useJobPosting', () => {
  it.each([
    [404, 'notFound'],
    [500, 'error'],
  ])('%i 실패 상태를 다른 공고에 적용하지 않는다', async (httpStatus, status) => {
    const load = vi
      .spyOn(jobPostingApi, 'loadJobPosting')
      .mockRejectedValueOnce(new ApiError('failed', httpStatus))
      .mockReturnValue(new Promise(() => {}));
    const seen: string[] = [];
    const { result, rerender, unmount } = renderHook(
      ({ id }) => {
        const value = useJobPosting(id);
        seen.push(`${id}:${value.state.status}`);
        return value;
      },
      { initialProps: { id: 'posting-1' } },
    );
    await waitFor(() => expect(result.current.state.status).toBe(status));

    rerender({ id: 'posting-2' });

    expect(seen).not.toContain(`posting-2:${status}`);
    expect(result.current.state.status).toBe('loading');
    unmount();
    load.mockRestore();
  });
});
