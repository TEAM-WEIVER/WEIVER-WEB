import { delay, http, HttpResponse } from 'msw';

import type { CoverLetterStatus } from '@/lib/cover-letter-api';
import type { SavedPortfolio } from '@/lib/portfolio-api';
import { ANSWER_MAX_LENGTH } from '@/pages/preparation/cover-letter/_model/cover-letter';
import { hasMasterResume } from '@/pages/preparation/resume/_model/master-resume';
import {
  resumeSections,
  type ResumeDraft,
} from '@/pages/preparation/resume/_model/resume-sections';
import { usePreparationStore } from '@/store/preparation-store';

import {
  addJobPosting,
  allJobPostings,
  registeredJobPostings,
  updateJobPosting,
  type MockJobPostingUpdate,
} from '../fixtures/job-postings';
import { reportPostingFixtures } from '../fixtures/report-postings';

const ok = (data: unknown) => HttpResponse.json({ status: 'OK', code: 200, data, message: 'OK' });
const unauthorized = () => HttpResponse.json({ message: '로그인이 필요해요.' }, { status: 401 });
const isMember = () => sessionStorage.getItem('weiver.auth.role') === 'APPLICANT';

function isDraft(value: unknown): value is ResumeDraft {
  if (!value || typeof value !== 'object') return false;
  const draft = value as Record<string, unknown>;
  return Object.entries(resumeSections).every(([section, config]) => {
    const rows = draft[section];
    return (
      Array.isArray(rows) &&
      rows.every(
        (row) =>
          row &&
          typeof row === 'object' &&
          (row.entryId === undefined || typeof row.entryId === 'string') &&
          config.fields.every(({ name }) => typeof row[name] === 'string'),
      )
    );
  });
}

type MockEssay = { status: CoverLetterStatus; items: { question: string; answer: string }[] };
const ESSAY_STORAGE_KEY = 'weiver.mock.essays';

/** 개발 mock의 공고별 자기소개서. 공고 목록처럼 탭에서만 유지한다. */
function savedEssays(): Record<string, MockEssay> {
  return JSON.parse(sessionStorage.getItem(ESSAY_STORAGE_KEY) ?? '{}');
}

function essayOf(postingId: string): MockEssay {
  return savedEssays()[postingId] ?? { status: 'EMPTY', items: [] };
}

function isPosting(postingId: unknown) {
  return allJobPostings().some((posting) => posting.postingPublicId === postingId);
}

function isEssayItems(value: unknown): value is MockEssay['items'] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (item) =>
        typeof item?.question === 'string' &&
        typeof item?.answer === 'string' &&
        item.question.trim() &&
        item.answer.trim() &&
        [...item.answer].length <= ANSWER_MAX_LENGTH,
    )
  );
}

type MockPortfolio = Omit<SavedPortfolio, 'downloadUrl'>;
const PORTFOLIO_STORAGE_KEY = 'weiver.mock.portfolios';
const MOCK_PORTFOLIO_MAX_SIZE = 10 * 1024 * 1024;
/** 파일 내용은 보관하지 않으므로 다운로드 주소는 더미다. */
const MOCK_DOWNLOAD_URL = 'https://example.com/mock-portfolio.pdf';

/** 개발 mock의 공고별 포트폴리오 메타데이터. 공고 목록처럼 탭에서만 유지한다. */
function savedPortfolios(): Record<string, MockPortfolio> {
  return JSON.parse(sessionStorage.getItem(PORTFOLIO_STORAGE_KEY) ?? '{}');
}

function storePortfolio(postingId: string, portfolio: MockPortfolio | null) {
  const { [postingId]: _previous, ...rest } = savedPortfolios();
  sessionStorage.setItem(
    PORTFOLIO_STORAGE_KEY,
    JSON.stringify(portfolio ? { ...rest, [postingId]: portfolio } : rest),
  );
}

function portfolioOf(postingId: string): SavedPortfolio | null {
  const portfolio = savedPortfolios()[postingId];
  return portfolio ? { ...portfolio, downloadUrl: MOCK_DOWNLOAD_URL } : null;
}

const apiError = (status: number, errorCode: string, message: string) =>
  HttpResponse.json({ errorCode, message }, { status });

/** 서버처럼 multipart의 `requestDTO`(JSON)·`portfolio`(파일)를 읽고 검증한다. */
async function readPortfolioForm(request: Request) {
  const form = await request.formData();
  const dto = form.get('requestDTO');
  const title =
    dto instanceof Blob ? (JSON.parse(await dto.text()) as { title?: unknown }).title : undefined;
  const file = form.get('portfolio');
  if (dto !== null && (typeof title !== 'string' || !title.trim() || title.length > 255))
    return { error: apiError(400, 'VALIDATION_FAILED', '입력값을 확인해주세요.') };
  if (file !== null && !(file instanceof File))
    return { error: apiError(400, 'VALIDATION_FAILED', '입력값을 확인해주세요.') };
  if (file && !/\.pdf$/i.test(file.name))
    return { error: apiError(400, 'PORTFOLIO_INVALID_FILE_TYPE', 'PDF 파일만 올릴 수 있어요.') };
  if (file && file.size > MOCK_PORTFOLIO_MAX_SIZE)
    return { error: apiError(413, 'PORTFOLIO_FILE_TOO_LARGE', '파일이 너무 커요.') };
  return { title: typeof title === 'string' ? title.trim() : undefined, file };
}

function toMockPortfolio(
  title: string,
  file: File,
  portfolioPublicId: string = crypto.randomUUID(),
) {
  return {
    portfolioPublicId,
    title,
    fileName: file.name,
    fileType: 'application/pdf',
    fileSize: file.size,
  } satisfies MockPortfolio;
}

const UPDATE_FIELDS = ['companyName', 'positionName', 'description'] as const;

/** 서버 PATCH 검증과 같게 `{}`·공백 문자열·NUL·255자 초과·잘못된 URL을 거절한다. */
function isJobPostingUpdate(value: unknown): value is MockJobPostingUpdate {
  if (!value || typeof value !== 'object') return false;
  const body = value as Record<string, unknown>;
  const keys = [...UPDATE_FIELDS, 'url'].filter((key) => body[key] !== undefined);
  if (!keys.length) return false;
  const isText = (text: unknown, max?: number) =>
    typeof text === 'string' &&
    Boolean(text.trim()) &&
    !text.includes('\0') &&
    (max === undefined || text.length <= max);
  if (body.companyName !== undefined && !isText(body.companyName, 255)) return false;
  if (body.positionName !== undefined && !isText(body.positionName, 255)) return false;
  if (body.description !== undefined && !isText(body.description)) return false;
  if (body.url === undefined || body.url === null) return true;
  return isText(body.url) && URL.canParse(String(body.url));
}

const postingNotFound = () =>
  HttpResponse.json(
    { errorCode: 'JOB_POSTING_NOT_FOUND', message: '공고를 찾을 수 없어요.' },
    { status: 404 },
  );

/** 개발 모드 전용 HTTP mock. #203의 탭 단위 보관소를 mock DB로 공유한다. */
export const homeHandlers = [
  http.get('*/api/auth/csrf', () => ok({ csrfToken: 'mock-csrf-token' })),
  http.post('*/api/auth/applicants/login', () =>
    ok({ accessToken: 'mock-access-token', role: 'APPLICANT' }),
  ),
  http.post('*/api/auth/reissue', () =>
    isMember() ? ok({ accessToken: 'mock-access-token' }) : unauthorized(),
  ),
  http.get('*/api/applicants', () =>
    isMember() ? ok({ ApplicantDTO: { name: '김위버' } }) : unauthorized(),
  ),
  http.get('*/api/resumes/master', async () => {
    await delay(150);
    return isMember()
      ? ok({ draft: usePreparationStore.getState().masterResume ?? null })
      : unauthorized();
  }),
  http.put('*/api/resumes/master', async ({ request }) => {
    if (!isMember()) return unauthorized();
    const body = (await request.json()) as { draft?: unknown; complete?: boolean };
    if (!isDraft(body.draft) || (body.complete && !hasMasterResume(body.draft))) {
      return HttpResponse.json({ message: '이력서 입력값을 확인해주세요.' }, { status: 400 });
    }
    await delay(250);
    try {
      usePreparationStore.getState().saveMasterResume(body.draft);
      return ok({ draft: usePreparationStore.getState().masterResume });
    } catch {
      return HttpResponse.json({ message: '저장하지 못했어요.' }, { status: 500 });
    }
  }),
  http.get('*/api/job-postings', async () => {
    if (!isMember()) return unauthorized();
    await delay(150);
    return ok(allJobPostings());
  }),
  http.post('*/api/job-postings', async ({ request }) => {
    if (!isMember()) return unauthorized();
    const body = (await request.json()) as Parameters<typeof addJobPosting>[0];
    return ok({ postingPublicId: addJobPosting(body).postingPublicId });
  }),
  http.get('*/api/job-postings/:postingPublicId', async ({ params }) => {
    if (!isMember()) return unauthorized();
    await delay(150);
    const posting = allJobPostings().find(
      ({ postingPublicId }) => postingPublicId === params.postingPublicId,
    );
    return posting ? ok(posting) : postingNotFound();
  }),
  http.patch('*/api/job-postings/:postingPublicId', async ({ params, request }) => {
    if (!isMember()) return unauthorized();
    const postingId = String(params.postingPublicId);
    if (!isPosting(postingId)) return postingNotFound();
    const body = await request.json().catch(() => null);
    if (!isJobPostingUpdate(body))
      return apiError(400, 'VALIDATION_FAILED', '입력값을 확인해주세요.');
    await delay(250);
    const posting = updateJobPosting(postingId, body);
    if (!posting) return postingNotFound();
    // 회사명·포지션명·본문이 바뀌면 서버는 JD 버전을 올린다. mock은 버전을 보관하지 않는다.
    return ok({ postingPublicId: posting.postingPublicId, jdVersion: 1 });
  }),
  http.get('*/api/job-postings/:postingPublicId/interviews', async ({ params }) => {
    if (!isMember()) return unauthorized();
    await delay(150);
    const entry = reportPostingFixtures.find(
      ({ posting }) => posting.postingPublicId === params.postingPublicId,
    );
    if (entry) return ok(entry.sessions);
    const isRegistered = registeredJobPostings().some(
      ({ postingPublicId }) => postingPublicId === params.postingPublicId,
    );
    return isRegistered
      ? ok([])
      : HttpResponse.json({ message: '공고를 찾을 수 없어요.' }, { status: 404 });
  }),
  http.get('*/api/job-postings/:postingPublicId/essay', async ({ params }) => {
    if (!isMember()) return unauthorized();
    if (!isPosting(params.postingPublicId)) return postingNotFound();
    await delay(150);
    const { status, items } = essayOf(String(params.postingPublicId));
    return ok({ status, hasFinal: status === 'FINAL', items });
  }),
  http.put('*/api/job-postings/:postingPublicId/essay', async ({ params, request }) => {
    if (!isMember()) return unauthorized();
    if (!isPosting(params.postingPublicId)) return postingNotFound();
    const body = (await request.json()) as { items?: unknown };
    if (!isEssayItems(body.items))
      return HttpResponse.json(
        { errorCode: 'VALIDATION_FAILED', message: '입력값을 확인해주세요.' },
        { status: 400 },
      );
    await delay(250);
    const essay: MockEssay = { status: 'FINAL', items: body.items };
    sessionStorage.setItem(
      ESSAY_STORAGE_KEY,
      JSON.stringify({ ...savedEssays(), [String(params.postingPublicId)]: essay }),
    );
    return ok({ ...essay, hasFinal: true });
  }),
  http.get('*/api/job-postings/:postingPublicId/portfolio', async ({ params }) => {
    if (!isMember()) return unauthorized();
    if (!isPosting(params.postingPublicId)) return postingNotFound();
    await delay(150);
    const portfolio = portfolioOf(String(params.postingPublicId));
    return portfolio
      ? ok(portfolio)
      : apiError(404, 'PORTFOLIO_NOT_FOUND', '등록된 포트폴리오가 없어요.');
  }),
  http.post('*/api/job-postings/:postingPublicId/portfolio', async ({ params, request }) => {
    if (!isMember()) return unauthorized();
    const postingId = String(params.postingPublicId);
    if (!isPosting(postingId)) return postingNotFound();
    const body = await readPortfolioForm(request);
    if (body.error) return body.error;
    if (!body.title || !body.file)
      return apiError(400, 'VALIDATION_FAILED', '입력값을 확인해주세요.');
    if (portfolioOf(postingId))
      return apiError(409, 'PORTFOLIO_ALREADY_EXISTS', '이미 등록된 포트폴리오가 있어요.');
    await delay(400);
    storePortfolio(postingId, toMockPortfolio(body.title, body.file));
    return HttpResponse.json({ status: 'CREATED', code: 201, message: 'OK' }, { status: 201 });
  }),
  http.patch('*/api/job-postings/:postingPublicId/portfolio', async ({ params, request }) => {
    if (!isMember()) return unauthorized();
    const postingId = String(params.postingPublicId);
    if (!isPosting(postingId)) return postingNotFound();
    const current = savedPortfolios()[postingId];
    if (!current) return apiError(404, 'PORTFOLIO_NOT_FOUND', '등록된 포트폴리오가 없어요.');
    const body = await readPortfolioForm(request);
    if (body.error) return body.error;
    if (!body.title && !body.file)
      return apiError(400, 'VALIDATION_FAILED', '입력값을 확인해주세요.');
    await delay(400);
    storePortfolio(postingId, {
      ...(body.file
        ? toMockPortfolio(current.title, body.file, current.portfolioPublicId)
        : current),
      ...(body.title ? { title: body.title } : {}),
    });
    return ok(null);
  }),
  http.delete('*/api/job-postings/:postingPublicId/portfolio', async ({ params }) => {
    if (!isMember()) return unauthorized();
    const postingId = String(params.postingPublicId);
    if (!isPosting(postingId)) return postingNotFound();
    if (!portfolioOf(postingId))
      return apiError(404, 'PORTFOLIO_NOT_FOUND', '등록된 포트폴리오가 없어요.');
    await delay(150);
    storePortfolio(postingId, null);
    return ok(null);
  }),
  http.post('*/api/inquiries', async ({ request }) => {
    if (!isMember()) return unauthorized();
    const body = (await request.json()) as { title?: string; content?: string };
    if (!body.title?.trim() || !body.content?.trim())
      return HttpResponse.json({ message: '제목과 내용을 입력해주세요.' }, { status: 400 });
    return ok(null);
  }),
  // 명시적인 mock 모드에서 미구현 API를 실제 서버로 전달하지 않는다.
  http.all('*/api/*', () =>
    HttpResponse.json({ message: '개발 mock에서 지원하지 않는 API입니다.' }, { status: 501 }),
  ),
];
