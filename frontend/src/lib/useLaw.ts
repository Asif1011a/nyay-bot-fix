import { useEffect, useState } from 'react';
import { ApiError, fetchLaw } from './api';
import { t } from './i18n';

/** Load part of the library. The browser keeps the reply, so going back is instant. */
export function useLaw<T>(path: string) {
  const [state, setState] = useState<{ path: string; data?: T; error?: ApiError }>({ path });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetchLaw<T>(path, controller.signal)
      .then((data) => setState({ path, data }))
      .catch((e) => {
        if (!controller.signal.aborted) setState({ path, error: e instanceof ApiError ? e : new ApiError('unavailable', t('The library did not load. Please try again.')) });
      });
    return () => controller.abort();
  }, [path, attempt]);
  const current = state.path === path ? state : { path };
  return { data: current.data, error: current.error, retry: () => (setState({ path }), setAttempt((n) => n + 1)) };
}
