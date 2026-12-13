import { afterEach, describe, expect, it, vi } from 'vitest';

import { jobPostingSchema } from '@/schemas/job-posting';
import * as client from '../api-client';
import {
  createJobPosting,
  isJobPostingNotFound,
  loadJobPosting,
  loadJobPostings,
} from '../job-posting-api';

const request = vi.spyOn(client, 'apiRequest');
afterEach(() => request.mockReset());

const response = {
  postingPublicId: 'posting-a',
  companyName: '위버',
  positionName: '개발자',
  description: '공고 내용',
  url: 'https://example.com/job',
};
const posting = {
  id: 'posting-a',
  companyName: '위버',
  positionName: '개발자',
  content: '공고 내용',
  sourceUrl: 'https://example.com/job',
};
const values = { companyName: '위버', positionName: '개발자', content: '공고 내용', sourceUrl: '' };

describe('job-posting-api', () => {
  it('목록을 화면 모델로 바꾸고 서버 순서를 유지한다', async () => {
    const signal = new AbortController().signal;
    request.mockResolvedValue({
      data: [response, { ...response, postingPublicId: 'posting-b', url: undefined }],
    });
    await expect(loadJobPostings(signal)).resolves.toEqual([
      posting,
      { ...posting, id: 'posting-b', sourceUrl: '' },
    ]);
    expect(request).toHaveBeenCalledWith('/api/job-postings', { signal });
  });

  it('상세는 ID를 인코딩해 조회하고 null URL은 빈 문자열로 바꾼다', async () => {
    const signal = new AbortController().signal;
    request.mockResolvedValue({ data: { ...response, url: null } });
    await expect(loadJobPosting('a/b', signal)).resolves.toEqual({ ...posting, sourceUrl: '' });
    expect(request).toHaveBeenCalledWith('/api/job-postings/a%2Fb', { signal });
  });

  it('등록은 빈 URL을 생략하고 새 ID를 반환한다', async () => {
    request.mockResolvedValue({ data: { postingPublicId: 'new-id' } });
    await expect(createJobPosting(values)).resolves.toBe('new-id');
    expect(request).toHaveBeenLastCalledWith('/api/job-postings', {
      method: 'POST',
      body: { companyName: '위버', positionName: '개발자', description: '공고 내용' },
    });
    await createJobPosting({ ...values, sourceUrl: 'https://example.com/job' });
    expect(request).toHaveBeenLastCalledWith('/api/job-postings', {
      method: 'POST',
      body: {
        companyName: '위버',
        positionName: '개발자',
        description: '공고 내용',
        url: 'https://example.com/job',
      },
    });
  });

  it('재발급 실패가 아닌 404만 없는 공고로 판정한다', () => {
    const { ApiError } = client;
    expect(isJobPostingNotFound(new ApiError('none', 404, 'JOB_POSTING_NOT_FOUND'))).toBe(true);
    expect(isJobPostingNotFound(new ApiError('fail', 500))).toBe(false);
    expect(
      isJobPostingNotFound(
        new ApiError('reissue', 404, undefined, undefined, { isReissueFailure: true }),
      ),
    ).toBe(false);
    expect(isJobPostingNotFound(new Error('network'))).toBe(false);
  });

  it('회사명·포지션명은 255자까지 허용한다', () => {
    const max = { ...values, companyName: '가'.repeat(255), positionName: '가'.repeat(255) };
    expect(jobPostingSchema.safeParse(max).success).toBe(true);
    for (const name of ['companyName', 'positionName'] as const) {
      expect(jobPostingSchema.safeParse({ ...max, [name]: '가'.repeat(256) }).success).toBe(false);
    }
  });
});
