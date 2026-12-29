import type { JobOutput } from '../../src/server/job-log';

export type { JobOutput };

export interface SchedulerState {
  running: boolean;
  error?: string;
  output: string[];
  timeZone: string;
}

export interface Snapshot {
  content: string;
  version: string;
}

export interface DashboardData extends Snapshot {
  scheduler: SchedulerState;
  output: JobOutput[];
}

const failureOf = async (response: Response) => {
  const { error, status } = await response.json().catch(() => ({}));
  if (status === 'conflict')
    return 'The crontab changed in the meantime. Close this and try again.';
  return error ?? `Request failed (${response.status})`;
};

const request = async (url: string, init?: RequestInit) => {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(await failureOf(response));
  return response.json();
};

const write = (url: string, method: string, body: object) =>
  request(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

export const loadDashboard = async (): Promise<DashboardData> => {
  const [crontab, scheduler, output] = await Promise.all([
    request('api/crontab'),
    request('api/scheduler'),
    request('api/output'),
  ]);
  return { ...crontab, scheduler, output };
};

type JobId = Pick<JobOutput, 'schedule' | 'command'>;

/** `moved` names a job that was edited, so that its output follows it. */
export const saveCrontab = (
  content: string,
  version: string,
  moved?: { from: JobId; to: JobId }
) => write('api/crontab', 'PUT', { content, version, moved });

export const runJob = (job: number, version: string) =>
  write('api/run', 'POST', { job, version });

export interface Version {
  id: string;
  time: string;
}

export const loadHistory = (): Promise<Version[]> => request('api/history');

export const loadVersion = async (id: string): Promise<string> =>
  (await request(`api/history/${id}`)).content;
