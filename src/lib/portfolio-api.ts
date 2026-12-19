import type { DocumentStatus } from '@/lib/document-progress';

import { apiRequest, ApiError } from './api-client';

export type SavedPortfolio = {
  portfolioPublicId: string;
  title: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  /** 서버가 발급한 임시(presigned) 다운로드 주소 */
  downloadUrl: string;
};

/** 등록은 파일이 필수이고, 수정은 파일을 바꿀 때만 보낸다. */
export type PortfolioDraft =
  | { mode: 'create'; title: string; file: File }
  | { mode: 'update'; title: string; file?: File };

export const PORTFOLIO_SAVE_FAILED_MESSAGE = '저장하지 못했어요. 다시 시도해주세요.';
export const PORTFOLIO_DELETE_FAILED_MESSAGE = '삭제하지 못했어요. 다시 시도해주세요.';

const errorMessages: Record<string, string> = {
  PORTFOLIO_ALREADY_EXISTS: '이미 등록된 포트폴리오가 있어요. 새로고침 후 다시 시도해주세요.',
  PORTFOLIO_FILE_LOCKED:
    '포트폴리오를 분석하고 있어 파일을 바꿀 수 없어요. 잠시 후 다시 시도해주세요.',
  PORTFOLIO_FILE_TOO_LARGE: '10MB 이하의 PDF 파일을 선택해주세요.',
  PORTFOLIO_INVALID_FILE_TYPE: 'PDF 파일을 선택해주세요.',
  JOB_POSTING_NOT_FOUND: '공고를 찾을 수 없어요.',
};

function portfolioPath(postingId: string) {
  return `/api/job-postings/${encodeURIComponent(postingId)}/portfolio`;
}

function isPortfolioNotFound(error: unknown) {
  return (
    error instanceof ApiError &&
    !error.isReissueFailure &&
    error.status === 404 &&
    error.apiStatus === 'PORTFOLIO_NOT_FOUND'
  );
}

/** 서버는 `requestDTO`를 JSON 파트로, 파일은 `portfolio` 파트로 받는다. */
function toFormData(title: string, file?: File) {
  const body = new FormData();
  body.append('requestDTO', new Blob([JSON.stringify({ title })], { type: 'application/json' }));
  if (file) body.append('portfolio', file);
  return body;
}

export function toPortfolioDocumentStatus(portfolio: SavedPortfolio | null): DocumentStatus {
  return portfolio ? 'complete' : 'notStarted';
}

/** 쓰기 실패를 화면 문구로 바꾼다. 알 수 없는 오류(시간 초과 포함)는 기본 문구를 쓴다. */
export function toPortfolioErrorMessage(error: unknown, action: 'save' | 'delete' = 'save') {
  const code = error instanceof ApiError && !error.isReissueFailure ? error.apiStatus : undefined;
  return (
    (code && errorMessages[code]) ??
    (action === 'delete' ? PORTFOLIO_DELETE_FAILED_MESSAGE : PORTFOLIO_SAVE_FAILED_MESSAGE)
  );
}

/** 등록한 포트폴리오가 없으면(404 `PORTFOLIO_NOT_FOUND`) `null`을 반환한다. */
export async function loadPortfolio(postingId: string, signal?: AbortSignal) {
  try {
    const { data } = await apiRequest<{ data: SavedPortfolio }>(portfolioPath(postingId), {
      signal,
    });
    return data;
  } catch (error) {
    if (isPortfolioNotFound(error)) return null;
    throw error;
  }
}

export async function createPortfolio(
  postingId: string,
  { title, file }: { title: string; file: File },
  signal?: AbortSignal,
) {
  await apiRequest(portfolioPath(postingId), {
    method: 'POST',
    body: toFormData(title, file),
    signal,
  });
}

export async function updatePortfolio(
  postingId: string,
  { title, file }: { title: string; file?: File },
  signal?: AbortSignal,
) {
  await apiRequest(portfolioPath(postingId), {
    method: 'PATCH',
    body: toFormData(title, file),
    signal,
  });
}

export async function deletePortfolio(postingId: string, signal?: AbortSignal) {
  await apiRequest(portfolioPath(postingId), { method: 'DELETE', signal });
}
