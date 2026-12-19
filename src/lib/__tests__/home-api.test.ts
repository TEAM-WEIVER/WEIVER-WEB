import { afterEach, expect, it, vi } from 'vitest';

import * as client from '../api-client';
import { loadHomePostings, toHomePostings } from '../home-api';

const request = vi.spyOn(client, 'apiRequest');
afterEach(() => request.mockReset());

const postings = ['a', 'b', 'c', 'd'].map((id) => ({
  id,
  companyName: `회사 ${id}`,
  positionName: `포지션 ${id}`,
}));

it('서버 순서를 유지해 앞의 3개만 보이고 전체 수는 목록 길이로 계산한다', () => {
  expect(toHomePostings(postings)).toEqual({ total: 4, postings: postings.slice(0, 3) });
  expect(toHomePostings([])).toEqual({ total: 0, postings: [] });
});

it('공고 목록 API 한 번으로 홈 공고를 만들고 카드에 필요한 값만 남긴다', async () => {
  request.mockResolvedValueOnce({
    data: [
      {
        postingPublicId: 'posting-a',
        companyName: '위버',
        positionName: '개발자',
        description: '공고 내용',
        url: 'https://example.com/job',
      },
    ],
  });
  const controller = new AbortController();

  await expect(loadHomePostings(controller.signal)).resolves.toEqual({
    total: 1,
    postings: [{ id: 'posting-a', companyName: '위버', positionName: '개발자' }],
  });
  expect(request).toHaveBeenCalledExactlyOnceWith('/api/job-postings', {
    signal: controller.signal,
  });
});
