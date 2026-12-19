import type { ReportSummary } from '@/lib/reports-api';

export const sampleReports: ReportSummary[] = [
  {
    postingPublicId: 'kakaopay',
    companyName: '카카오페이',
    positionName: 'AI 서비스 기획',
    interviewCount: 2,
    latestSessionId: 'kakaopay-1',
  },
  {
    postingPublicId: 'naver',
    companyName: '네이버',
    positionName: 'Frontend Engineer',
    interviewCount: 1,
    latestSessionId: 'naver-1',
  },
  {
    postingPublicId: 'toss',
    companyName: '토스',
    positionName: 'Product Designer',
    interviewCount: 3,
    latestSessionId: 'toss-3',
  },
];
