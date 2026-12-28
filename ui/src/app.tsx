import { useEffect, useState } from 'react';
import { loadDashboard, type DashboardData } from './api';
import { Dashboard } from './dashboard';

const REFRESH_MS = 5000;

interface State {
  data?: DashboardData;
  error?: string;
}

/** Reloads regularly, so edits made to the file by hand show up. */
export const App = () => {
  const [{ data, error }, setState] = useState<State>({});

  useEffect(() => {
    const refresh = () =>
      loadDashboard().then(
        (loaded) => setState({ data: loaded }),
        // The last good data stays on screen next to the error.
        (reason: unknown) =>
          setState((state) => ({ ...state, error: String(reason) }))
      );
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  return <Dashboard data={data} error={error} now={new Date()} />;
};
