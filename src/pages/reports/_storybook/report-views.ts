import {
  type ReportTranscript,
  type ReportView,
  toReportTranscript,
  toReportView,
} from '@/lib/report-view-api';
import {
  legacyReportFit,
  reportFitA,
  reportFitB,
  reportTranscriptA,
  reportTranscriptB,
} from '@/mocks/fixtures/report-analysis';

const sessionId = '23400000-0000-4000-8000-0000000000aa';

/** 가공 API fixture(snake_case)를 화면 타입으로 바꾼 값. stories·테스트에서 함께 쓴다. */
export function viewOf(fit: object): ReportView {
  const view = toReportView({ interview_session_id: sessionId, ...fit }, sessionId);
  if (!view) throw new Error('가공 리포트 fixture가 올바르지 않습니다.');
  return view;
}

function transcriptOf(transcript: object): ReportTranscript {
  const result = toReportTranscript({ interview_session_id: sessionId, ...transcript }, sessionId);
  if (!result) throw new Error('스크립트 fixture가 올바르지 않습니다.');
  return result;
}

export const viewA = viewOf(reportFitA);
export const viewB = viewOf(reportFitB);
export const legacyView = viewOf(legacyReportFit);
export const transcriptA = transcriptOf(reportTranscriptA);
export const transcriptB = transcriptOf(reportTranscriptB);
