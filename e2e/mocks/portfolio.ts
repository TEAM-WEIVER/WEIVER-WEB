import type { Page } from '@playwright/test';

export type MockPortfolio = {
  portfolioPublicId: string;
  title: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  downloadUrl: string;
};

/** 화면이 보낸 multipart 본문. `requestDTO`는 JSON 파트, `portfolio`는 파일 파트다. */
export type PortfolioWrite = {
  method: 'POST' | 'PATCH';
  postingId: string;
  contentType: string;
  requestDTO: { type: string; json: unknown } | null;
  file: { name: string; type: string; size: number; head: string } | null;
};

export const mockDownloadUrl = (postingId: string) =>
  `https://files.example.com/${postingId}/portfolio.pdf?signature=mock`;

async function readMultipart(contentType: string, body: Buffer) {
  // Node의 Request가 multipart를 표준대로 해석한다.
  const form = await new Request('http://mock.local', {
    method: 'POST',
    headers: { 'content-type': contentType },
    body: new Uint8Array(body),
  }).formData();
  const dto = form.get('requestDTO');
  const file = form.get('portfolio');
  return {
    requestDTO:
      dto instanceof Blob
        ? { type: dto.type, json: JSON.parse(await dto.text()) as unknown }
        : null,
    file:
      file instanceof File
        ? {
            name: file.name,
            type: file.type,
            size: file.size,
            head: (await file.slice(0, 5).text()) as string,
          }
        : null,
  };
}

/**
 * 공고별 포트폴리오 조회·등록·수정·삭제 API. 결과는 새로고침에도 유지한다.
 * 없는 공고(`knownPostingIds`에 없는 ID)는 404 `JOB_POSTING_NOT_FOUND`로 응답한다.
 */
export async function mockPortfolioApis(
  page: Page,
  knownPostingIds: () => string[],
  initial: Record<string, MockPortfolio> = {},
) {
  const portfolios: Record<string, MockPortfolio> = structuredClone(initial);
  const writes: PortfolioWrite[] = [];
  const deletes: string[] = [];
  let created = 0;
  await page.route('**/api/job-postings/*/portfolio', async (route) => {
    const request = route.request();
    const postingId = new URL(request.url()).pathname.split('/').at(-2)!;
    if (!knownPostingIds().includes(postingId))
      return route.fulfill({
        status: 404,
        json: { errorCode: 'JOB_POSTING_NOT_FOUND', message: '공고를 찾을 수 없습니다.' },
      });
    const method = request.method();
    if (method === 'GET') {
      const portfolio = portfolios[postingId];
      return portfolio
        ? route.fulfill({ json: { data: portfolio } })
        : route.fulfill({
            status: 404,
            json: { errorCode: 'PORTFOLIO_NOT_FOUND', message: '포트폴리오가 없습니다.' },
          });
    }
    if (method === 'DELETE') {
      deletes.push(postingId);
      delete portfolios[postingId];
      return route.fulfill({ json: { status: 'OK', code: 200, message: 'OK' } });
    }
    const contentType = (await request.headerValue('content-type')) ?? '';
    const parts = await readMultipart(contentType, request.postDataBuffer() ?? Buffer.alloc(0));
    writes.push({ method: method as PortfolioWrite['method'], postingId, contentType, ...parts });
    const title = (parts.requestDTO?.json as { title?: string } | undefined)?.title;
    const current = portfolios[postingId];
    if (method === 'POST' && current)
      return route.fulfill({
        status: 409,
        json: { errorCode: 'PORTFOLIO_ALREADY_EXISTS', message: '이미 있습니다.' },
      });
    portfolios[postingId] = {
      portfolioPublicId: current?.portfolioPublicId ?? `portfolio-${++created}`,
      title: title ?? current!.title,
      fileName: parts.file?.name ?? current!.fileName,
      fileType: 'application/pdf',
      fileSize: parts.file?.size ?? current!.fileSize,
      downloadUrl: mockDownloadUrl(postingId),
    };
    return route.fulfill({
      status: method === 'POST' ? 201 : 200,
      json: { status: 'OK', code: method === 'POST' ? 201 : 200, message: 'OK' },
    });
  });
  return { portfolios, writes, deletes };
}
