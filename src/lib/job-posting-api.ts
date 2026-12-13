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

export function isJobPostingNotFound(error: unknown) {
  return error instanceof ApiError && !error.isReissueFailure && error.status === 404;
}
