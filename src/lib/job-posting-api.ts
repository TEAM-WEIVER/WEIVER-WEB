import type { JobPostingDetail } from '@/pages/preparation/_types/job-posting-detail';
import type { JobPostingValues } from '@/schemas/job-posting';

import { ApiError, apiRequest } from './api-client';

const JOB_POSTINGS_API_PATH = '/api/job-postings';

type JobPostingResponse = {
  postingPublicId: string;
  companyName: string;
  positionName: string;
  description: string;
  url?: string | null;
};

function toJobPosting({
  postingPublicId,
  companyName,
  positionName,
  description,
  url,
}: JobPostingResponse): JobPostingDetail {
  return {
    id: postingPublicId,
    companyName,
    positionName,
    content: description,
    sourceUrl: url ?? '',
  };
}

export async function loadJobPostings(signal?: AbortSignal) {
  const { data } = await apiRequest<{ data: JobPostingResponse[] }>(JOB_POSTINGS_API_PATH, {
    signal,
  });
  return data.map(toJobPosting);
}

export async function loadJobPosting(id: string, signal?: AbortSignal) {
  const { data } = await apiRequest<{ data: JobPostingResponse }>(
    `${JOB_POSTINGS_API_PATH}/${encodeURIComponent(id)}`,
    { signal },
  );
  return toJobPosting(data);
}

export async function createJobPosting({
  companyName,
  positionName,
  content,
  sourceUrl,
}: JobPostingValues) {
  const { data } = await apiRequest<{ data: { postingPublicId: string } }>(JOB_POSTINGS_API_PATH, {
    method: 'POST',
    body: {
      companyName,
      positionName,
      description: content,
      ...(sourceUrl ? { url: sourceUrl } : {}),
    },
  });
  return data.postingPublicId;
}

export type JobPostingUpdateBody = {
  companyName?: string;
  positionName?: string;
  description?: string;
  url?: string | null;
};

/**
 * 조회한 공고와 폼 값을 비교해 바뀐 항목만 담는다. 양쪽 모두 앞뒤 공백을 지우고 비교하며
 * 빈 URL과 없는 URL은 같게 본다. 바뀐 항목이 없으면 `null`을 돌려준다.
 */
export function toJobPostingUpdateBody(
  current: JobPostingDetail,
  values: JobPostingValues,
): JobPostingUpdateBody | null {
  const body: JobPostingUpdateBody = {};
  const companyName = values.companyName.trim();
  const positionName = values.positionName.trim();
  const description = values.content.trim();
  const url = values.sourceUrl.trim();
  if (companyName !== current.companyName.trim()) body.companyName = companyName;
  if (positionName !== current.positionName.trim()) body.positionName = positionName;
  if (description !== current.content.trim()) body.description = description;
  if (url !== current.sourceUrl.trim()) body.url = url || null;
  return Object.keys(body).length ? body : null;
}

/** 바뀐 항목만 PATCH 한다. 바뀐 항목이 없으면 요청하지 않고 `false`를 돌려준다. */
export async function updateJobPosting(
  id: string,
  current: JobPostingDetail,
  values: JobPostingValues,
  signal?: AbortSignal,
) {
  const body = toJobPostingUpdateBody(current, values);
  if (!body) return false;
  await apiRequest<unknown>(`${JOB_POSTINGS_API_PATH}/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body,
    signal,
  });
  return true;
}

export function isJobPostingNotFound(error: unknown) {
  return error instanceof ApiError && !error.isReissueFailure && error.status === 404;
}
