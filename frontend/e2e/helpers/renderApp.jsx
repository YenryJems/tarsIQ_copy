import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { queryClient } from '@/app/queryClient';
import { clearDevelopmentDemoSession } from '@/features/auth';
import { setAccessToken } from '@/lib/accessToken';
import { resetMatchMedia } from './setupE2e';

export function resetAppEnvironment() {
  cleanup();
  clearDevelopmentDemoSession();
  setAccessToken(null);
  resetMatchMedia();
  queryClient.clear();
  window.sessionStorage.clear();
  window.localStorage.clear();
  window.history.replaceState({}, '', '/');
}

export function renderApp({ route = '/', userEventOptions } = {}) {
  queryClient.setDefaultOptions({
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: false,
    },
  });
  queryClient.clear();
  window.history.replaceState({}, '', route);

  const renderResult = render(
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  );

  return {
    ...renderResult,
    user: userEvent.setup(userEventOptions),
    queryClient,
  };
}
