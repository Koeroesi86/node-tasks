import { spawn } from 'child_process';
import { createInterface } from 'readline';
import type { CrontabJob } from './crontab';
import type { JobLog } from './job-log';

export type Runner = ReturnType<typeof createRunner>;

type Job = Pick<CrontabJob, 'schedule' | 'command'>;

/** Runs a job on demand, the way supercronic would: through the shell. */
export const createRunner = (log: JobLog) => {
  const running = new Map<string, Promise<void>>();

  const execute = (job: Job, env: Record<string, string>) =>
    new Promise<void>((done) => {
      log.add(job, 'status', 'starting (run now)');
      const child = spawn(env.SHELL || '/bin/sh', ['-c', job.command], {
        env: { ...process.env, ...env },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      (['stdout', 'stderr'] as const).forEach((stream) =>
        createInterface({ input: child[stream] }).on('line', (line) =>
          log.add(job, stream, line)
        )
      );
      let failure: string | undefined;
      child.on('error', (error) => (failure = error.message));
      child.on('close', (code, signal) => {
        const reason = failure ?? `exit status ${signal ?? code}`;
        log.add(
          job,
          'status',
          code === 0 ? 'job succeeded' : `error running command: ${reason}`
        );
        done();
      });
    });

  return {
    /** Starts the job, unless it is already running from an earlier request. */
    run: (job: Job, env: Record<string, string>) => {
      const key = JSON.stringify([job.schedule, job.command]);
      if (running.has(key)) return false;
      running.set(
        key,
        execute(job, env).then(() => void running.delete(key))
      );
      return true;
    },
    idle: () => Promise.all(running.values()),
  };
};
