import { delay, http, HttpResponse } from 'msw';

import { toCoverLetterDocumentStatus, type CoverLetterStatus } from '@/lib/cover-letter-api';
import { getPostingDocuments } from '@/lib/preparation-documents';
import { ANSWER_MAX_LENGTH } from '@/pages/preparation/cover-letter/_model/cover-letter';
import { hasMasterResume } from '@/pages/preparation/resume/_model/master-resume';
import {
  resumeSections,
  type ResumeDraft,
} from '@/pages/preparation/resume/_model/resume-sections';
import { usePreparationStore } from '@/store/preparation-store';

import { addJobPosting, allJobPostings, registeredJobPostings } from '../fixtures/job-postings';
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
  http.get('*/api/home/points', async () => {
    await delay(150);
    return isMember() ? ok({ balance: 300, interviewCost: 100 }) : unauthorized();
  }),
  http.get('*/api/home/postings', async () => {
    await delay(150);
    if (!isMember()) return unauthorized();
    const state = usePreparationStore.getState();
    const registered = registeredJobPostings();
    return ok({
      total: registered.length,
      postings: registered.slice(0, 3).map(({ postingPublicId, companyName, positionName }) => ({
        id: postingPublicId,
        companyName,
        positionName,
        documents: getPostingDocuments(
          state,
          postingPublicId,
          toCoverLetterDocumentStatus(essayOf(postingPublicId).status),
        ),
        interviewCount: 0,
      })),
    });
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
