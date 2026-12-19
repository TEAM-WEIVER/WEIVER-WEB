import { apiRequest } from './api-client';
import { loadJobPostings } from './job-posting-api';
import { getResumeProgress } from '@/pages/preparation/resume/_model/master-resume';
import type { ResumeDraft } from '@/pages/preparation/resume/_model/resume-sections';
import type { HomePostings, ResumeSummary } from '@/pages/home/_types/home';
import type { JobPostingSummary } from '@/pages/preparation/_types/job-posting-detail';

/** #202 화면 연동 계약. 백엔드 확정 DTO는 이 어댑터에서 변환한다. */
type Response<Data> = { data: Data };
export const MASTER_RESUME_API_PATH = '/api/resumes/master';
/** 홈에 미리 보여줄 공고 수. 나머지는 `전체 보기`에서 확인한다. */
export const HOME_POSTING_LIMIT = 3;

export async function loadMasterResume(signal?: AbortSignal) {
  const response = await apiRequest<Response<{ draft: ResumeDraft | null }>>(
    MASTER_RESUME_API_PATH,
    { signal },
  );
  return response.data.draft;
}

export function summarizeMasterResume(draft: ResumeDraft | null): ResumeSummary {
  const hasInput =
    draft &&
    Object.values(draft).some((rows) =>
      rows.some((row) =>
        Object.entries(row).some(([name, value]) => name !== 'entryId' && value?.trim()),
      ),
    );
  const progress = getResumeProgress(draft ?? undefined);
  return { status: progress.status === 'notStarted' && hasInput ? 'inProgress' : progress.status };
}

export async function loadResumeSummary(signal?: AbortSignal) {
  return summarizeMasterResume(await loadMasterResume(signal));
}

export async function saveMasterResume(
  draft: ResumeDraft,
  complete: boolean,
  signal?: AbortSignal,
) {
  const response = await apiRequest<Response<{ draft: ResumeDraft }>>(MASTER_RESUME_API_PATH, {
    method: 'PUT',
    signal,
    body: { draft, complete },
  });
  return response.data.draft;
}

/** 서버 순서(최근 등록순)를 유지하며 앞의 공고만 홈에 보인다. 전체 수는 목록 길이다. */
export function toHomePostings(postings: readonly JobPostingSummary[]): HomePostings {
  return {
    total: postings.length,
    postings: postings
      .slice(0, HOME_POSTING_LIMIT)
      .map(({ id, companyName, positionName }) => ({ id, companyName, positionName })),
  };
}

export async function loadHomePostings(signal?: AbortSignal) {
  return toHomePostings(await loadJobPostings(signal));
}
