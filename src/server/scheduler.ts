import type { ChildProcess } from 'child_process';

export interface SchedulerStatus {
  running: boolean;
  /** Why the scheduler is not running. */
  error?: string;
  /** Latest lines logged by the scheduler and its jobs. */
  output: string[];
}

export interface SchedulerOptions {
  launch: () => ChildProcess;
  /** Resolves with the reason the crontab is invalid, or undefined. */
  validate: () => Promise<string | undefined>;
  retryMs?: number;
  log?: (chunk: string) => void;
}

export type Scheduler = ReturnType<typeof createScheduler>;

const OUTPUT_LINES = 200;

/**
 * Keeps the scheduler process alive. It exits when the crontab is invalid, so
 * it is started again only once the file passes validation.
 */
export const createScheduler = ({
  launch,
  validate,
  retryMs = 2000,
  log = (chunk) => process.stderr.write(chunk),
}: SchedulerOptions) => {
  let child: ChildProcess | undefined;
  let closed: Promise<void> = Promise.resolve();
  let timer: NodeJS.Timeout | undefined;
  let error: string | undefined;
  let output: string[] = [];
  let stopping = false;

  const collect = (chunk: Buffer) => {
    log(chunk.toString());
    output = output
      .concat(chunk.toString().split('\n').filter(Boolean))
      .slice(-OUTPUT_LINES);
  };

  const retry = () => {
    timer = setTimeout(async () => {
      const problem = await validate();
      if (stopping) return;
      if (problem === undefined) return run();
      error = problem;
      retry();
    }, retryMs);
  };

  const run = () => {
    const started = launch();
    child = started;
    error = undefined;
    started.stdout?.on('data', collect);
    started.stderr?.on('data', collect);
    started.on('error', (reason) =>
      collect(Buffer.from(`${reason.message}\n`))
    );
    closed = new Promise((done) => {
      started.once('close', (code) => {
        child = undefined;
        done();
        if (stopping) return;
        error = `Scheduler exited (${code}): ${output.slice(-3).join('\n')}`;
        retry();
      });
    });
  };

  return {
    start: run,
    stop: () => {
      stopping = true;
      clearTimeout(timer);
      child?.kill('SIGTERM');
      return closed;
    },
    status: (): SchedulerStatus => ({
      running: child !== undefined,
      error,
      output,
    }),
  };
};
