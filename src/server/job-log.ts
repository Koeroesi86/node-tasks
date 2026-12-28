export type OutputStream = 'stdout' | 'stderr' | 'status';

export interface OutputLine {
  time: string;
  stream: OutputStream;
  text: string;
}

export interface JobOutput {
  schedule: string;
  command: string;
  running: boolean;
  lines: OutputLine[];
}

type JobId = Pick<JobOutput, 'schedule' | 'command'>;

export type JobLog = ReturnType<typeof createJobLog>;

const MAX_LINES = 100;
const MAX_LENGTH = 2000;
const MAX_JOBS = 200;
const FINISHED = /^(job succeeded|error running command)/;

const parseJson = (line: string): Record<string, unknown> => {
  try {
    return JSON.parse(line) ?? {};
  } catch {
    return {};
  }
};

/**
 * Keeps the latest output of each job in memory. Jobs are told apart by their
 * schedule and command, so identical jobs share their output.
 */
export const createJobLog = () => {
  const jobs = new Map<string, JobOutput>();

  const add = (
    { schedule, command }: JobId,
    stream: OutputStream,
    text: string,
    time = new Date().toISOString()
  ) => {
    const key = JSON.stringify([schedule, command]);
    const job = jobs.get(key) ?? {
      schedule,
      command,
      running: false,
      lines: [],
    };
    const isStatus = stream === 'status';
    // Re-inserted, so that the job quiet for longest is the first to be dropped.
    jobs.delete(key);
    jobs.set(key, {
      ...job,
      running: isStatus ? !FINISHED.test(text) : job.running,
      lines: job.lines
        .concat({ time, stream, text: text.slice(0, MAX_LENGTH) })
        .slice(-MAX_LINES),
    });
    const [oldest] = jobs.keys();
    if (jobs.size > MAX_JOBS && oldest) jobs.delete(oldest);
  };

  /** Records a supercronic JSON log line and returns it in readable form. */
  const ingest = (line: string): string => {
    const {
      time,
      level,
      msg,
      channel,
      'job.schedule': schedule,
      'job.command': command,
    } = parseJson(line);
    if (typeof msg !== 'string') return line;

    const isJobLine =
      typeof schedule === 'string' && typeof command === 'string';
    if (isJobLine) {
      const stream =
        channel === 'stdout' || channel === 'stderr' ? channel : 'status';
      add({ schedule, command }, stream, msg, String(time));
    }
    return [time, level, isJobLine ? `[${command}]` : undefined, msg]
      .filter(Boolean)
      .join(' ');
  };

  return { add, ingest, all: () => Array.from(jobs.values()) };
};
