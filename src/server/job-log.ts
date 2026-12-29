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

export type JobId = Pick<JobOutput, 'schedule' | 'command'>;

export type JobLog = ReturnType<typeof createJobLog>;

const MAX_LINES = 100;
const MAX_LENGTH = 2000;
const MAX_JOBS = 200;
const FINISHED = /^(job succeeded|error running command)/;

const keyOf = ({ schedule, command }: JobId) =>
  JSON.stringify([schedule, command]);

const parseJson = (line: string): Record<string, unknown> => {
  try {
    return JSON.parse(line) ?? {};
  } catch {
    return {};
  }
};

const isJobOutput = (value: unknown): value is JobOutput =>
  typeof value === 'object' &&
  value !== null &&
  'schedule' in value &&
  typeof value.schedule === 'string' &&
  'command' in value &&
  typeof value.command === 'string' &&
  'lines' in value &&
  Array.isArray(value.lines);

/**
 * Keeps the latest output of each job in memory. Jobs are told apart by their
 * schedule and command, so identical jobs share their output.
 */
export const createJobLog = (saved?: unknown) => {
  // Nothing is running yet, whatever was true when the output was saved.
  const jobs = new Map<string, JobOutput>(
    (Array.isArray(saved) ? saved : [])
      .filter(isJobOutput)
      .map((job) => [
        JSON.stringify([job.schedule, job.command]),
        { ...job, running: false },
      ])
  );

  /** Where the rest of a run goes, for jobs edited while they were running. */
  const aliases = new Map<string, JobId>();

  const add = (
    id: JobId,
    stream: OutputStream,
    text: string,
    time = new Date().toISOString()
  ) => {
    const alias = aliases.get(keyOf(id));
    const { schedule, command } = alias ?? id;
    const key = keyOf({ schedule, command });
    const job = jobs.get(key) ?? {
      schedule,
      command,
      running: false,
      lines: [],
    };
    const isStatus = stream === 'status';
    // The old run is over, so its schedule and command are free again.
    if (isStatus && FINISHED.test(text)) aliases.delete(keyOf(id));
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

  /** Gives the output of an edited job to what it has become. */
  const move = (from: JobId, to: JobId) => {
    const source = jobs.get(keyOf(from));
    aliases.delete(keyOf(to));
    aliases.forEach((target, key) => {
      if (keyOf(target) === keyOf(from)) aliases.set(key, to);
    });
    if (!source) return;

    const target = jobs.get(keyOf(to));
    jobs.delete(keyOf(from));
    jobs.set(keyOf(to), {
      schedule: to.schedule,
      command: to.command,
      running: source.running || Boolean(target?.running),
      lines: source.lines
        .concat(target?.lines ?? [])
        .sort((a, b) => a.time.localeCompare(b.time))
        .slice(-MAX_LINES),
    });
    if (source.running) aliases.set(keyOf(from), to);
  };

  return { add, ingest, move, all: () => Array.from(jobs.values()) };
};
