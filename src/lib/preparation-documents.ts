import type { DocumentStatus } from '@/lib/document-progress';
import type { ApplicationDocument } from '@/pages/preparation/_types/job-posting-detail';
import type { PortfolioDraft } from '@/pages/preparation/portfolio/portfolio-editor';
import { getResumeProgress } from '@/pages/preparation/resume/_model/master-resume';
import type { ResumeDraft } from '@/pages/preparation/resume/_model/resume-sections';

/** 자기소개서 상태는 서버 조회 결과를 받는다. 모르면 생략해 상태 배지를 숨긴다. */
export function getPostingDocuments(
  state: {
    resumes: Record<string, ResumeDraft>;
    portfolios: Record<string, PortfolioDraft>;
  },
  postingId: string,
  coverLetterStatus?: DocumentStatus,
): ApplicationDocument[] {
  const portfolio = state.portfolios[postingId];
  return [
    { kind: 'resume', required: true, status: getResumeProgress(state.resumes[postingId]).status },
    { kind: 'coverLetter', required: true, status: coverLetterStatus },
    {
      kind: 'portfolio',
      required: false,
      status: portfolio?.items.length
        ? 'complete'
        : portfolio?.editingItem?.file
          ? 'inProgress'
          : 'notStarted',
    },
  ];
}
