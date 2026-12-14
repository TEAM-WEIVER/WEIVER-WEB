import type { DocumentStatus } from '@/lib/document-progress';
import type { CoverLetterQuestion } from '@/pages/preparation/cover-letter/_model/cover-letter';

import { apiRequest } from './api-client';

export type CoverLetterStatus = 'EMPTY' | 'DRAFT' | 'FINAL';

type EssayResponse = {
  status: CoverLetterStatus;
  hasFinal: boolean;
  items: { question: string; answer: string }[];
};

export type SavedCoverLetter = {
  status: CoverLetterStatus;
  questions: CoverLetterQuestion[];
};

const documentStatuses = {
  EMPTY: 'notStarted',
  DRAFT: 'inProgress',
  FINAL: 'complete',
} satisfies Record<CoverLetterStatus, DocumentStatus>;

function essayPath(postingId: string) {
  return `/api/job-postings/${encodeURIComponent(postingId)}/essay`;
}

/** 서버 문항에는 ID가 없으므로 화면에서 쓸 임시 ID를 붙인다. */
function toCoverLetter({ status, items }: EssayResponse): SavedCoverLetter {
  return {
    status,
    questions: items.map(({ question, answer }) => ({
      id: crypto.randomUUID(),
      question,
      answer,
    })),
  };
}

export function toCoverLetterDocumentStatus(status: CoverLetterStatus): DocumentStatus {
  return documentStatuses[status];
}

export async function loadCoverLetter(postingId: string, signal?: AbortSignal) {
  const { data } = await apiRequest<{ data: EssayResponse }>(essayPath(postingId), { signal });
  return toCoverLetter(data);
}

export async function saveCoverLetter(
  postingId: string,
  questions: CoverLetterQuestion[],
  signal?: AbortSignal,
) {
  const { data } = await apiRequest<{ data: EssayResponse }>(essayPath(postingId), {
    method: 'PUT',
    body: { items: questions.map(({ question, answer }) => ({ question, answer })) },
    signal,
  });
  return toCoverLetter(data);
}
