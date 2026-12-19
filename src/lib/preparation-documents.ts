import type { DocumentStatus } from '@/lib/document-progress';
import type { ApplicationDocument } from '@/pages/preparation/_types/job-posting-detail';
import { getResumeProgress } from '@/pages/preparation/resume/_model/master-resume';
import type { ResumeDraft } from '@/pages/preparation/resume/_model/resume-sections';

/**
 * 자기소개서·포트폴리오 상태는 서버 조회 결과를 받는다.
 * 모르면(조회 중·실패) 생략해 상태 배지를 숨긴다.
 */
export function getPostingDocuments(
  state: { resumes: Record<string, ResumeDraft> },
  postingId: string,
  coverLetterStatus?: DocumentStatus,
  portfolioStatus?: DocumentStatus,
): ApplicationDocument[] {
  return [
    { kind: 'resume', required: true, status: getResumeProgress(state.resumes[postingId]).status },
    { kind: 'coverLetter', required: true, status: coverLetterStatus },
    { kind: 'portfolio', required: false, status: portfolioStatus },
  ];
}
