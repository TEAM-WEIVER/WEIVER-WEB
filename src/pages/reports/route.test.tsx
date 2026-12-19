import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import { ApiError, apiRequest } from '@/lib/api-client';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router';

import ReportsRoute from './route';

vi.mock('@/lib/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-client')>()),
  apiRequest: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

const summary = {
  posting_public_id: 'b',
  company_name: '모래소프트',
  position_name: 'Engineer',
  interview_count: 1,
  latest_interview_session_id: 'b-2',
};

it('목록을 떠나면 진행 중인 목록 조회를 취소한다', async () => {
  const pending = Promise.withResolvers<{ data: [] }>();
  const request = vi.mocked(apiRequest);
  request.mockReturnValueOnce(pending.promise);

  const view = render(
    <MemoryRouter>
      <ReportsRoute />
    </MemoryRouter>,
  );
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  expect(screen.getByRole('searchbox')).toBeDisabled();
  const signal = request.mock.calls[0][1]?.signal;
  expect(request).toHaveBeenLastCalledWith('/api/interview-reports', { signal });
  expect(signal?.aborted).toBe(false);
  view.unmount();
  expect(signal?.aborted).toBe(true);
  pending.resolve({ data: [] });
});

it('목록 API 한 번으로 카드를 그리고 선택하면 리포트가 있는 최신 세션으로 이동한다', async () => {
  const user = userEvent.setup();
  const request = vi.mocked(apiRequest);
  request.mockResolvedValueOnce({ data: [summary] });
  const router = createMemoryRouter(
    [
      { path: '/reports', element: <ReportsRoute /> },
      { path: '/reports/:sessionId', element: <p>선택 회차</p> },
    ],
    { initialEntries: ['/reports'] },
  );
  render(<RouterProvider router={router} />);
  const cardAction = await screen.findByRole('button', {
    name: '모래소프트 Engineer 리포트 확인하기',
  });
  expect(screen.getByText('1회 진행')).toBeVisible();
  await user.type(screen.getByRole('searchbox'), ' eng ');
  await user.click(cardAction);

  expect(router.state.location.pathname).toBe('/reports/b-2');
  expect(request.mock.calls.map(([path]) => path)).toEqual(['/api/interview-reports']);
});

it.each([
  new ApiError('로그인이 필요합니다', 401),
  new ApiError('재발급 실패', 403, undefined, undefined, { isReissueFailure: true }),
])('목록 조회가 인증 실패로 끝나면 로그인으로 이동한다', async (error) => {
  vi.mocked(apiRequest).mockRejectedValueOnce(error);
  const router = createMemoryRouter(
    [
      { path: '/reports', element: <ReportsRoute /> },
      { path: '/login', element: <h1>로그인 화면</h1> },
    ],
    { initialEntries: ['/reports'] },
  );
  render(<RouterProvider router={router} />);
  expect(await screen.findByRole('heading', { name: '로그인 화면' })).toBeVisible();
});
