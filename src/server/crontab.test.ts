import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  crontabEnv,
  parseCrontab,
  serializeCrontab,
  type CrontabJob,
} from './crontab';

const example = readFileSync(join(__dirname, 'example.crontab'), 'utf8');

const jobs = (content: string) =>
  parseCrontab(content).entries.filter(
    (entry): entry is CrontabJob => entry.type === 'job'
  );

const format = (job: Omit<CrontabJob, 'type'>) =>
  serializeCrontab({
    entries: [{ type: 'job', ...job }],
    finalNewline: true,
  });

const job = { paused: false, schedule: '0 3 * * 1', command: 'true' };

describe('parseCrontab', () => {
  it('reads names, paused jobs and schedules', () => {
    expect(
      jobs(example).map(({ name, paused, schedule }) => ({
        name,
        paused,
        schedule,
      }))
    ).toEqual([
      { name: 'Router restart', paused: false, schedule: '0 3 * * 1' },
      { name: 'LED off', paused: true, schedule: '0 18 * * *' },
      { name: undefined, paused: false, schedule: '@daily' },
      { name: undefined, paused: false, schedule: '*/30 * * * * * *' },
    ]);
  });

  it('keeps the spacing inside the command', () => {
    expect(jobs('  0 3 * * 1 \t echo "a   b" # c')[0]?.command).toBe(
      'echo "a   b" # c'
    );
  });

  it.each([
    ['0 3 * * MON-FRI echo', '0 3 * * MON-FRI'],
    ['0 3 L JAN,feb ? echo', '0 3 L JAN,feb ?'],
    ['0 3 * * 5#3 echo', '0 3 * * 5#3'],
    ['0 3 * * 1 2030 echo', '0 3 * * 1 2030'],
  ])('splits %p after the schedule', (line, schedule) => {
    expect(jobs(line)[0]).toMatchObject({ schedule, command: 'echo' });
  });

  it.each([
    ['# 0 3 * * 1 echo'],
    ['# name: orphan'],
    ['# paused'],
    ['# paused\n# just a comment'],
    ['SHELL=/bin/bash'],
    ['MAILTO = "a b c d e f"'],
    ['not a crontab line at all'],
    ['0 3 * * 1'],
  ])('leaves %p as text', (content) => {
    expect(jobs(content)).toEqual([]);
  });
});

describe('serializeCrontab', () => {
  it.each([
    [example],
    [''],
    ['\n'],
    ['0 3 * * 1 true'],
    ['0  3 * * 1\ttrue\r\n\r\n'],
    ['  #name:x\n  # paused\n# @daily true\n'],
  ])('round-trips %p unchanged', (content) => {
    expect(serializeCrontab(parseCrontab(content))).toBe(content);
  });

  it('formats a new job', () => {
    expect(format({ ...job, name: 'Restart' })).toBe(
      '# name: Restart\n0 3 * * 1 true\n'
    );
    expect(format({ ...job, paused: true })).toBe(
      '# paused\n#0 3 * * 1 true\n'
    );
  });

  it('rewrites only the job that changed', () => {
    const crontab = parseCrontab(example);
    const entries = crontab.entries.map((entry) =>
      entry.type === 'job' && entry.name === 'LED off'
        ? { ...entry, paused: false }
        : entry
    );
    expect(serializeCrontab({ ...crontab, entries })).toBe(
      example.replace('# paused\n#0 18', '0 18')
    );
  });

  it.each([
    [{ command: 'true\n* * * * * rm -rf /' }],
    [{ name: 'a\n* * * * * true' }],
    [{ schedule: 'often' }],
    [{ schedule: '0 3 * *' }],
    [{ command: '' }],
    [{ command: '2030 true' }],
  ])('refuses a job that would not read back: %p', (change) => {
    expect(() => format({ ...job, ...change })).toThrow('Invalid job');
  });
});

describe('crontabEnv', () => {
  it('reads variables the way supercronic does', () => {
    const { entries } = parseCrontab(
      'A=1\n  B = "two words" \r\n# C=3\nD=\'x\'\nE=\n* * * * * F=1 true\n'
    );
    expect(crontabEnv(entries)).toEqual({
      A: '1',
      B: 'two words',
      D: 'x',
      E: '',
    });
  });
});
