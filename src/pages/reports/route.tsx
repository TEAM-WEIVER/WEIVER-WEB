import { useSyncExternalStore } from 'react';

import { useApiResource } from '@/hooks/use-api-resource';
import { loadReportSummaries } from '@/lib/reports-api';
import { HeaderPoints } from '@/pages/home/_components/points-summary';
import { Navigate, useNavigate } from 'react-router';
import { LOGIN_PATH } from '@/lib/auth-paths';
import { reportDetailPath } from '@/lib/report-paths';

import { needsLogin } from './detail/needs-login';
import { useReportNavigation } from './report-navigation';
import ReportsPage from './page';

const pointsViewport = () => window.matchMedia('(min-width: 40rem)');

function subscribeToPointsViewport(onChange: () => void) {
  const viewport = pointsViewport();
  viewport.addEventListener('change', onChange);
  return () => viewport.removeEventListener('change', onChange);
}

export function ReportHeaderPoints() {
  const visible = useSyncExternalStore(subscribeToPointsViewport, () => pointsViewport().matches);
  // 서버에 포인트 API가 없어 조회하지 않고 준비 중으로 보인다.
  return visible ? <HeaderPoints state={{ status: 'unavailable' }} /> : null;
}

export default function ReportsRoute() {
  const navigate = useNavigate();
  const navigation = useReportNavigation();
  const { state, retry } = useApiResource(loadReportSummaries);
  if (needsLogin(state)) return <Navigate to={LOGIN_PATH} replace />;
  return (
    <ReportsPage
      state={state}
      onRetry={retry}
      onOpenReport={(report) => {
        navigation?.selectReport(report);
        navigate(reportDetailPath(report.latestSessionId));
      }}
    />
  );
}
