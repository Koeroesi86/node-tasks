import { describe, expect, it } from '@jest/globals';
import { jobSchema } from './job-schema';

const job = {
  name: ' Backup ',
  paused: false,
  schedule: ' @daily ',
  variables: [],
};

describe('jobSchema', () => {
  it('trims what was typed', () => {
    expect(jobSchema.parse({ ...job, command: ' run ' })).toEqual({
      name: 'Backup',
      paused: false,
      schedule: '@daily',
      command: 'run',
      variables: [],
    });
  });

  it.each([
    [{ command: '  ' }],
    [{ command: 'a\nb' }],
    [{ command: 'a', schedule: '' }],
    [{ command: 'a', name: 'a\nb' }],
    [{ command: 'a', variables: [{ name: '1A', value: '' }] }],
    [{ command: 'a', variables: [{ name: 'A', value: 'a\nb' }] }],
    [
      {
        command: 'a',
        variables: [
          { name: 'A', value: '1' },
          { name: 'A', value: '2' },
        ],
      },
    ],
  ])('rejects %p', (change) => {
    expect(jobSchema.safeParse({ ...job, ...change }).success).toBe(false);
  });
});
