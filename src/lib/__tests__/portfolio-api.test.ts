import { afterEach, describe, expect, it, vi } from 'vitest';

import * as client from '../api-client';
import {
  createPortfolio,
  deletePortfolio,
  loadPortfolio,
  toPortfolioDocumentStatus,
  toPortfolioErrorMessage,
  updatePortfolio,
} from '../portfolio-api';

const request = vi.spyOn(client, 'apiRequest');
afterEach(() => request.mockReset());

const saved = {
  portfolioPublicId: 'portfolio-1',
  title: '포트폴리오',
  fileName: 'portfolio.pdf',
  fileType: 'application/pdf',
  fileSize: 1024,
  downloadUrl: 'https://example.com/portfolio.pdf',
};
const pdf = new File(['%PDF-1.7'], '포트폴리오.pdf', { type: 'application/pdf' });

/** `apiRequest`에 넘긴 multipart 본문을 꺼낸다. */
async function sentForm(index = 0) {
  const body = request.mock.calls[index][1]?.body;
  expect(body).toBeInstanceOf(FormData);
  const form = body as FormData;
  const dto = form.get('requestDTO') as Blob;
  return { form, dto, json: JSON.parse(await dto.text()) as unknown };
}

describe('portfolio-api', () => {
  it('공고 ID를 인코딩해 조회하고 응답 데이터를 그대로 쓴다', async () => {
    const signal = new AbortController().signal;
    request.mockResolvedValue({ data: saved });
    await expect(loadPortfolio('a/b', signal)).resolves.toEqual(saved);
    expect(request).toHaveBeenCalledWith('/api/job-postings/a%2Fb/portfolio', { signal });
  });

  it('404 PORTFOLIO_NOT_FOUND는 미등록(null)으로 바꾼다', async () => {
    request.mockRejectedValue(new client.ApiError('none', 404, 'PORTFOLIO_NOT_FOUND'));
    await expect(loadPortfolio('posting-1')).resolves.toBeNull();
  });

  it('공고 404와 그 밖의 오류는 그대로 전달한다', async () => {
    request.mockRejectedValueOnce(new client.ApiError('none', 404, 'JOB_POSTING_NOT_FOUND'));
    await expect(loadPortfolio('posting-1')).rejects.toMatchObject({
      apiStatus: 'JOB_POSTING_NOT_FOUND',
    });
    request.mockRejectedValueOnce(new client.ApiError('failed', 500));
    await expect(loadPortfolio('posting-1')).rejects.toMatchObject({ status: 500 });
  });

  it('등록은 requestDTO(JSON)와 파일을 multipart로 POST 한다', async () => {
    const signal = new AbortController().signal;
    request.mockResolvedValue(undefined);
    await createPortfolio('posting-1', { title: '제목', file: pdf }, signal);
    expect(request).toHaveBeenCalledWith('/api/job-postings/posting-1/portfolio', {
      method: 'POST',
      body: expect.any(FormData),
      signal,
    });
    const { form, dto, json } = await sentForm();
    expect(dto.type).toBe('application/json');
    expect(json).toEqual({ title: '제목' });
    const file = form.get('portfolio') as File;
    expect(file.name).toBe('포트폴리오.pdf');
    expect(file.size).toBe(pdf.size);
  });

  it('수정은 requestDTO를 항상 보내고 파일은 바꿀 때만 PATCH 한다', async () => {
    request.mockResolvedValue(undefined);
    await updatePortfolio('posting-1', { title: '제목만' });
    await updatePortfolio('posting-1', { title: '파일도', file: pdf });
    expect(request.mock.calls.map(([, options]) => options?.method)).toEqual(['PATCH', 'PATCH']);
    const titleOnly = await sentForm(0);
    expect(titleOnly.json).toEqual({ title: '제목만' });
    expect(titleOnly.form.has('portfolio')).toBe(false);
    const withFile = await sentForm(1);
    expect(withFile.json).toEqual({ title: '파일도' });
    expect((withFile.form.get('portfolio') as File).name).toBe('포트폴리오.pdf');
  });

  it('삭제는 DELETE 한다', async () => {
    request.mockResolvedValue(undefined);
    await deletePortfolio('posting-1');
    expect(request).toHaveBeenCalledWith('/api/job-postings/posting-1/portfolio', {
      method: 'DELETE',
      signal: undefined,
    });
  });

  it.each([
    [
      'PORTFOLIO_ALREADY_EXISTS',
      409,
      '이미 등록된 포트폴리오가 있어요. 새로고침 후 다시 시도해주세요.',
    ],
    [
      'PORTFOLIO_FILE_LOCKED',
      409,
      '포트폴리오를 분석하고 있어 파일을 바꿀 수 없어요. 잠시 후 다시 시도해주세요.',
    ],
    ['PORTFOLIO_FILE_TOO_LARGE', 413, '10MB 이하의 PDF 파일을 선택해주세요.'],
    ['PORTFOLIO_INVALID_FILE_TYPE', 400, 'PDF 파일을 선택해주세요.'],
    ['VALIDATION_FAILED', 400, '저장하지 못했어요. 다시 시도해주세요.'],
  ])('%s 오류는 화면 문구로 바꾼다', (code, status, message) => {
    expect(toPortfolioErrorMessage(new client.ApiError('failed', status, code))).toBe(message);
  });

  it('시간 초과·서버 오류는 저장·삭제 기본 문구를 쓴다', () => {
    const timeout = new DOMException('Request timed out', 'TimeoutError');
    expect(toPortfolioErrorMessage(timeout)).toBe('저장하지 못했어요. 다시 시도해주세요.');
    expect(toPortfolioErrorMessage(new client.ApiError('failed', 500), 'delete')).toBe(
      '삭제하지 못했어요. 다시 시도해주세요.',
    );
  });

  it('등록돼 있으면 작성 완료, 없으면 미작성이다', () => {
    expect(toPortfolioDocumentStatus(saved)).toBe('complete');
    expect(toPortfolioDocumentStatus(null)).toBe('notStarted');
  });
});
