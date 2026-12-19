import type { DocumentStatus } from '@/lib/document-progress';
import type { JobPostingSummary } from '@/pages/preparation/_types/job-posting-detail';

/** API 계약과 독립적인 화면 상태. 미연결은 빈 데이터와 구분한다. */
export type HomeSectionState<Data> =
  | { status: 'ready'; data: Data }
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'unavailable' };

export type ResumeSummary = {
  status: DocumentStatus;
  required?: boolean;
};

export type HomePoints = {
  balance: number;
  /** 확정된 과금 정책이 있을 때만 표시한다. */
  interviewCost?: number;
};

/** 서버 목록에 서류 상태·면접 횟수가 없으므로 공고 요약만 보인다. */
export type HomeJobPosting = JobPostingSummary;

export type HomePostings = {
  postings: HomeJobPosting[];
  /** 홈에 표시된 공고 수와 구분되는 전체 공고 수. */
  total: number;
};
