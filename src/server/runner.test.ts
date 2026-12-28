import { describe, expect, it } from '@jest/globals';
import { createJobLog } from './job-log';
import { createRunner } from './runner';

const texts = (log: ReturnType<typeof createJobLog>) =>
  log.all()[0]?.lines.map(({ stream, text }) => `${stream}: ${text}`);

const run = async (command: string, env: Record<string, string> = {}) => {
  const log = createJobLog();
  const runner = createRunner(log);
  runner.run({ schedule: '@daily', command }, env);
  await runner.idle();
  return { log, lines: texts(log) };
};

describe('createRunner', () => {
  it('records output and success, with the crontab variables', async () => {
    const { lines, log } = await run('echo "$GREETING"; echo oops >&2', {
      GREETING: 'hello',
    });
    expect(lines).toEqual(
      expect.arrayContaining([
        'status: starting (run now)',
        'stdout: hello',
        'stderr: oops',
      ])
    );
    expect(lines?.slice(-1)[0]).toBe('status: job succeeded');
    expect(log.all()[0]?.running).toBe(false);
  });

  it('records the exit code of a failure', async () => {
    const { lines } = await run('exit 3');
    expect(lines?.slice(-1)[0]).toBe(
      'status: error running command: exit status 3'
    );
  });

  it('records a shell that cannot be started', async () => {
    const { lines } = await run('true', { SHELL: '/does/not/exist' });
    expect(lines?.join()).toContain('ENOENT');
  });

  it('does not start a job that is still running', async () => {
    const runner = createRunner(createJobLog());
    const job = { schedule: '@daily', command: 'sleep 0.2' };
    expect(runner.run(job, {})).toBe(true);
    expect(runner.run(job, {})).toBe(false);
    await runner.idle();
    expect(runner.run(job, {})).toBe(true);
    await runner.idle();
  });
});
