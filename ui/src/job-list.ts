import type { CrontabJob } from '../../src/server/crontab';
import type { JobOutput } from './api';
import { nextRun } from './schedule';

export type Show = 'all' | 'active' | 'paused' | 'failed';
export type Sort = 'file' | 'name' | 'next';

export interface LastResult {
  result: 'running' | 'succeeded' | 'failed';
  time: string;
}

export interface ListedJob {
  job: CrontabJob;
  /** Position among the jobs in the file, which actions refer to. */
  index: number;
  next?: Date;
  last?: LastResult;
}

export const outputOf = (job: CrontabJob, output: JobOutput[]) =>
  output.find(
    ({ schedule, command }) =>
      schedule === job.schedule && command === job.command
  );

const resultOf = (text: string): LastResult['result'] => {
  if (text.startsWith('job succeeded')) return 'succeeded';
  return text.startsWith('error') ? 'failed' : 'running';
};

export const lastResult = (output?: JobOutput): LastResult | undefined => {
  const status = output?.lines
    .filter(({ stream }) => stream === 'status')
    .filter(({ text }) => /^(starting|job succeeded|error)/.test(text))
    .pop();
  return status && { result: resultOf(status.text), time: status.time };
};

const filters: Record<Show, (item: ListedJob) => boolean> = {
  all: () => true,
  active: ({ job }) => !job.paused,
  paused: ({ job }) => job.paused,
  failed: ({ last }) => last?.result === 'failed',
};

const label = ({ job }: ListedJob) => job.name ?? job.command;

const orders: Record<Sort, (a: ListedJob, b: ListedJob) => number> = {
  file: (a, b) => a.index - b.index,
  name: (a, b) => label(a).localeCompare(label(b)),
  next: (a, b) =>
    (a.next?.getTime() ?? Infinity) - (b.next?.getTime() ?? Infinity) || 0,
};

interface ListOptions {
  jobs: CrontabJob[];
  output: JobOutput[];
  search: string;
  show: Show;
  sort: Sort;
  timeZone: string;
  now: Date;
}

export const listJobs = ({
  jobs,
  output,
  search,
  show,
  sort,
  timeZone,
  now,
}: ListOptions): ListedJob[] =>
  jobs
    .map((job, index) => ({
      job,
      index,
      next: job.paused ? undefined : nextRun(job.schedule, timeZone, now),
      last: lastResult(outputOf(job, output)),
    }))
    .filter(({ job }) =>
      `${job.name ?? ''} ${job.command} ${job.schedule}`
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    )
    .filter(filters[show])
    .sort(orders[sort]);
