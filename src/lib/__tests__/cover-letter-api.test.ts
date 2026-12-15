import { afterEach, describe, expect, it, vi } from 'vitest';

import * as client from '../api-client';
import { loadCoverLetter, saveCoverLetter, toCoverLetterDocumentStatus } from '../cover-letter-api';

const request = vi.spyOn(client, 'apiRequest');
afterEach(() => request.mockReset());

const items = [
  { question: '지원 동기', answer: '답변 1' },
  { question: '협업 경험', answer: '답변 2' },
];

describe('cover-letter-api', () => {
  it('조회 결과의 순서를 유지하고 문항마다 화면용 임시 ID를 붙인다', async () => {
    const signal = new AbortController().signal;
    request.mockResolvedValue({ data: { status: 'FINAL', hasFinal: true, items } });
    const result = await loadCoverLetter('a/b', signal);
    expect(request).toHaveBeenCalledWith('/api/job-postings/a%2Fb/essay', { signal });
    expect(result.status).toBe('FINAL');
    expect(result.questions).toEqual(items.map((item) => ({ ...item, id: expect.any(String) })));
    expect(new Set(result.questions.map(({ id }) => id)).size).toBe(2);
  });

  it('EMPTY는 빈 문항으로 바꾼다', async () => {
    request.mockResolvedValue({ data: { status: 'EMPTY', hasFinal: false, items: [] } });
    await expect(loadCoverLetter('posting-a')).resolves.toEqual({ status: 'EMPTY', questions: [] });
  });

  it('저장은 화면 ID를 빼고 전체 문항을 순서대로 PUT 한다', async () => {
    const signal = new AbortController().signal;
    request.mockResolvedValue({ data: { status: 'FINAL', hasFinal: true, items } });
    const result = await saveCoverLetter(
      'posting-a',
      items.map((item, index) => ({ ...item, id: `local-${index}` })),
      signal,
    );
    expect(request).toHaveBeenCalledWith('/api/job-postings/posting-a/essay', {
      method: 'PUT',
      body: { items },
      signal,
    });
    expect(result.status).toBe('FINAL');
    expect(result.questions.map(({ question }) => question)).toEqual(['지원 동기', '협업 경험']);
  });

  it('실패는 그대로 전달한다', async () => {
    request.mockRejectedValue(new client.ApiError('failed', 400, 'ESSAY_ANSWER_TOO_LONG'));
    await expect(saveCoverLetter('posting-a', [])).rejects.toMatchObject({ status: 400 });
  });

  it.each([
    ['EMPTY', 'notStarted'],
    ['DRAFT', 'inProgress'],
    ['FINAL', 'complete'],
  ] as const)('%s 상태는 %s로 표시한다', (status, expected) => {
    expect(toCoverLetterDocumentStatus(status)).toBe(expected);
  });
});
