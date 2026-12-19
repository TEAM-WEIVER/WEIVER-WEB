import { afterEach, describe, expect, it, vi } from 'vitest';

import { jobPostingSchema } from '@/schemas/job-posting';
import * as client from '../api-client';
import {
  createJobPosting,
  isJobPostingNotFound,
  loadJobPosting,
  loadJobPostings,
  toJobPostingUpdateBody,
  updateJobPosting,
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

  describe('수정 본문', () => {
    const current = posting;
    const same = {
      companyName: '위버',
      positionName: '개발자',
      content: '공고 내용',
      sourceUrl: 'https://example.com/job',
    };

    it('바뀐 항목만 서버 필드명으로 담는다', () => {
      expect(toJobPostingUpdateBody(current, { ...same, companyName: '새 회사' })).toEqual({
        companyName: '새 회사',
      });
      expect(toJobPostingUpdateBody(current, { ...same, positionName: '디자이너' })).toEqual({
        positionName: '디자이너',
      });
      expect(toJobPostingUpdateBody(current, { ...same, content: '새 본문' })).toEqual({
        description: '새 본문',
      });
    });

    it('URL을 비우면 null, 새로 입력하거나 바꾸면 문자열을 보낸다', () => {
      expect(toJobPostingUpdateBody(current, { ...same, sourceUrl: '' })).toEqual({ url: null });
      expect(
        toJobPostingUpdateBody(current, { ...same, sourceUrl: 'https://example.com/new' }),
      ).toEqual({ url: 'https://example.com/new' });
      expect(
        toJobPostingUpdateBody(
          { ...current, sourceUrl: '' },
          { ...same, sourceUrl: 'https://example.com/new' },
        ),
      ).toEqual({ url: 'https://example.com/new' });
    });

    it('앞뒤 공백 차이만 있으면 바뀐 것이 없다', () => {
      expect(toJobPostingUpdateBody(current, same)).toBeNull();
      expect(
        toJobPostingUpdateBody(current, {
          companyName: ' 위버 ',
          positionName: '개발자  ',
          content: '\n공고 내용\n',
          sourceUrl: ' https://example.com/job ',
        }),
      ).toBeNull();
      expect(
        toJobPostingUpdateBody(
          { ...current, companyName: ' 위버 ', content: '공고 내용\n', sourceUrl: '' },
          { ...same, sourceUrl: ' ' },
        ),
      ).toBeNull();
    });

    it('바뀐 항목을 인코딩한 ID로 PATCH 하고, 없으면 요청하지 않는다', async () => {
      const signal = new AbortController().signal;
      request.mockResolvedValue({ data: { postingPublicId: 'a/b', jdVersion: 2 } });
      await expect(
        updateJobPosting('a/b', current, { ...same, companyName: '새 회사' }, signal),
      ).resolves.toBe(true);
      expect(request).toHaveBeenCalledWith('/api/job-postings/a%2Fb', {
        method: 'PATCH',
        body: { companyName: '새 회사' },
        signal,
      });
      request.mockClear();
      await expect(updateJobPosting('a/b', current, same)).resolves.toBe(false);
      expect(request).not.toHaveBeenCalled();
    });

    it('수정 실패는 그대로 전달한다', async () => {
      request.mockRejectedValue(new client.ApiError('none', 404, 'JOB_POSTING_NOT_FOUND'));
      await expect(
        updateJobPosting('posting-a', current, { ...same, companyName: '새 회사' }),
      ).rejects.toMatchObject({ status: 404 });
    });
  });
});
