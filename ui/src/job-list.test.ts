import { describe, expect, it } from '@jest/globals';
import { parseCrontab, isJob } from '../../src/server/crontab';
import { lastResult, listJobs } from './job-list';

const jobs = parseCrontab(
  '# name: Zeta\n0 3 * * * z\n# name: alpha\n# paused\n#0 1 * * * a\n@hourly backup\n'
).entries.filter(isJob);
const line = (text: string, time = '2026-06-10T12:00:00Z') => ({
  time,
  stream: 'status' as const,
  text,
});
const output = [
  {
    schedule: '@hourly',
    command: 'backup',
    running: false,
    lines: [line('starting'), line('error running command: exit status 1')],
  },
];
const base = {
  jobs,
  output,
  search: '',
  show: 'all' as const,
  sort: 'file' as const,
  timeZone: 'UTC',
  now: new Date('2026-06-10T12:30:00Z'),
};
const names = (change: object) =>
  listJobs({ ...base, ...change }).map(({ job }) => job.name ?? job.command);

describe('lastResult', () => {
  it.each([
    [['starting', 'job succeeded'], 'succeeded'],
    [['starting', 'error running command: x'], 'failed'],
    [['job succeeded', 'starting (run now)'], 'running'],
  ])('reads %p as %s', (texts, result) => {
    const lines = texts.map((text) => line(text));
    expect(lastResult({ ...output[0]!, lines })?.result).toBe(result);
  });

  it('is undefined before a job has run', () => {
    expect(lastResult(undefined)).toBeUndefined();
  });
});

describe('listJobs', () => {
  it('keeps each position in the file', () => {
    expect(
      listJobs({ ...base, sort: 'name' }).map(({ index }) => index)
    ).toEqual([1, 2, 0]);
  });

  it.each([
    [{}, ['Zeta', 'alpha', 'backup']],
    [{ sort: 'name' }, ['alpha', 'backup', 'Zeta']],
    // Paused jobs have no next run, so they come last.
    [{ sort: 'next' }, ['backup', 'Zeta', 'alpha']],
    [{ search: 'ALPH' }, ['alpha']],
    [{ search: 'backup' }, ['backup']],
    [{ show: 'paused' }, ['alpha']],
    [{ show: 'active' }, ['Zeta', 'backup']],
    [{ show: 'failed' }, ['backup']],
  ])('applies %p', (change, expected) => {
    expect(names(change)).toEqual(expected);
  });
});
