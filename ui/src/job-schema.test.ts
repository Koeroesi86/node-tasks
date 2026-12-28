import { describe, expect, it } from '@jest/globals';
import { jobSchema } from './job-schema';

const job = { name: ' Backup ', paused: false, schedule: ' @daily ' };

describe('jobSchema', () => {
  it('trims what was typed', () => {
    expect(jobSchema.parse({ ...job, command: ' run ' })).toEqual({
      name: 'Backup',
      paused: false,
      schedule: '@daily',
      command: 'run',
    });
  });

  it.each([
    [{ command: '  ' }],
    [{ command: 'a\nb' }],
    [{ command: 'a', schedule: '' }],
    [{ command: 'a', name: 'a\nb' }],
  ])('rejects %p', (change) => {
    expect(jobSchema.safeParse({ ...job, ...change }).success).toBe(false);
  });
});
