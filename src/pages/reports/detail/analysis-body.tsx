import { Navigate } from 'react-router';

import { useApiResource } from '@/hooks/use-api-resource';
import { LOGIN_PATH } from '@/lib/auth-paths';
import type { InterviewReport } from '@/lib/report-detail-api';
import type { ReportTranscript, ReportView } from '@/lib/report-view-api';

import { CultureFitPanel } from './culture-fit-panel';
import { needsLogin } from './needs-login';
import { SkillFitPanel } from './skill-fit-panel';

export type ReportAnalysisPanelProps = {
  interviewSessionId: string;
  view: ReportView;
  report: InterviewReport | null;
  /** 세션마다 성공 결과를 재사용하는 스크립트 로더. 탭을 다시 열어도 재요청하지 않는다. */
  loadTranscript: (signal?: AbortSignal) => Promise<ReportTranscript>;
};

type AnalysisBodyProps = ReportAnalysisPanelProps & { tab: 'skill' | 'culture' };

function ConnectedSkillFitPanel({ view, loadTranscript, ...props }: ReportAnalysisPanelProps) {
  const { state, retry } = useApiResource(loadTranscript);
  if (needsLogin(state)) return <Navigate to={LOGIN_PATH} replace />;
  return (
    <SkillFitPanel
      {...props}
      skillFit={view.skillFit}
      transcript={state}
      onRetryTranscript={retry}
    />
  );
}

export function ReportAnalysisBody({ tab, ...panelProps }: AnalysisBodyProps) {
  return tab === 'skill' ? (
    <ConnectedSkillFitPanel {...panelProps} />
  ) : (
    <CultureFitPanel
      interviewSessionId={panelProps.interviewSessionId}
      cultureFit={panelProps.view.cultureFit}
    />
  );
}
