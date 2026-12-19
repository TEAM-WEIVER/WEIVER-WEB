import type { ApiResourceState } from '@/hooks/use-api-resource';
import { ApiError } from '@/lib/api-client';

export function needsLogin(state: ApiResourceState<unknown>) {
  return (
    state.status === 'error' &&
    state.error instanceof ApiError &&
    (state.error.status === 401 || state.error.isReissueFailure)
  );
}
