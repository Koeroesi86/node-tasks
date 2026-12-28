export interface SchedulerState {
  running: boolean;
  error?: string;
  output: string[];
  timeZone: string;
}

export interface DashboardData {
  content: string;
  scheduler: SchedulerState;
}

const getJson = async <T>(url: string): Promise<T> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return response.json();
};

export const loadDashboard = async (): Promise<DashboardData> => {
  const [{ content }, scheduler] = await Promise.all([
    getJson<{ content: string }>('/api/crontab'),
    getJson<SchedulerState>('/api/scheduler'),
  ]);
  return { content, scheduler };
};
