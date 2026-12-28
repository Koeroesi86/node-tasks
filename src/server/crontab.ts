/**
 * Lossless reader and writer for the crontab, which is the only store of jobs.
 * Job metadata lives in comments, so the file stays valid for supercronic:
 *
 *     # name: LED off
 *     # paused
 *     #0 18 * * * node led_off.js
 *
 * Lines that are not jobs are kept as they are. Whether a schedule is valid is
 * decided by `supercronic -test`, not here.
 */

export interface CrontabJob {
  type: 'job';
  name?: string;
  paused: boolean;
  schedule: string;
  command: string;
  /** Lines the job was read from, reused while the job is unchanged. */
  source?: string[];
}

export interface CrontabText {
  type: 'text';
  line: string;
}

export type CrontabEntry = CrontabJob | CrontabText;

export interface Crontab {
  entries: CrontabEntry[];
  finalNewline: boolean;
}

const NAME_LINE = /^[ \t]*#[ \t]*name:(.*)$/;
const PAUSED_LINE = /^[ \t]*#[ \t]*paused[ \t]*$/;
const COMMENTED_LINE = /^[ \t]*#(.*)$/;
const ENV_LINE = /^[^\s=]+\s*=/;
const FIELD_NAMES =
  /JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC|SUN|MON|TUE|WED|THU|FRI|SAT/gi;
const FIELD = /^[\d*?,/#LW-]+$/i;
/** Field counts in the order supercronic tries them. */
const FIELD_COUNTS = [7, 6, 5];

const isField = (token: string) => FIELD.test(token.replace(FIELD_NAMES, '1'));

const parseJobLine = (line: string) => {
  const text = line.replace(/\r$/, '').replace(/^[ \t]+/, '');
  if (text.startsWith('#') || ENV_LINE.test(text)) return undefined;

  const tokens = Array.from(text.matchAll(/\S+/g));
  const count = text.startsWith('@')
    ? 1
    : FIELD_COUNTS.find(
        (size) =>
          tokens.length > size &&
          tokens.slice(0, size).every(([token]) => isField(token))
      );
  const last = count ? tokens[count - 1] : undefined;
  const next = count ? tokens[count] : undefined;
  if (!last || !next) return undefined;

  return {
    schedule: text.slice(0, (last.index ?? 0) + last[0].length),
    command: text.slice(next.index),
  };
};

/** Reads the job starting at `start`, including its metadata comments. */
const readJob = (lines: string[], start: number): CrontabJob | undefined => {
  const name = NAME_LINE.exec(lines[start]?.trimEnd() ?? '')?.[1]?.trim();
  const marker = name === undefined ? start : start + 1;
  const paused = PAUSED_LINE.test(lines[marker]?.trimEnd() ?? '');
  const position = paused ? marker + 1 : marker;
  const line = lines[position] ?? '';
  const parsed = parseJobLine(
    paused ? (COMMENTED_LINE.exec(line.trimEnd())?.[1] ?? '') : line
  );
  if (!parsed) return undefined;

  return {
    type: 'job',
    name: name || undefined,
    paused,
    ...parsed,
    source: lines.slice(start, position + 1),
  };
};

export const parseCrontab = (content: string): Crontab => {
  const finalNewline = content.endsWith('\n');
  const lines = (finalNewline ? content.slice(0, -1) : content).split('\n');
  const entries: CrontabEntry[] = [];

  let index = 0;
  while (content && index < lines.length) {
    const job = readJob(lines, index);
    entries.push(job ?? { type: 'text', line: lines[index] ?? '' });
    index += job?.source?.length ?? 1;
  }

  return { entries, finalNewline };
};

const isSameJob = (a: CrontabJob | undefined, b: CrontabJob) =>
  a?.name === b.name &&
  a?.paused === b.paused &&
  a?.schedule === b.schedule &&
  a?.command === b.command;

const formatJob = (job: CrontabJob): string[] => {
  const { name, paused, schedule, command, source } = job;
  if (source && isSameJob(readJob(source, 0), job)) return source;

  const lines = [
    ...(name ? [`# name: ${name}`] : []),
    ...(paused
      ? ['# paused', `#${schedule} ${command}`]
      : [`${schedule} ${command}`]),
  ];
  // Anything that reads back differently could smuggle in extra lines or jobs.
  const written = readJob(lines, 0);
  if (/[\r\n]/.test(`${name}${schedule}${command}`) || !isSameJob(written, job))
    throw new Error(`Invalid job: ${JSON.stringify({ schedule, command })}`);

  return lines;
};

export const serializeCrontab = ({ entries, finalNewline }: Crontab): string =>
  entries
    .map((entry) =>
      entry.type === 'job' ? formatJob(entry).join('\n') : entry.line
    )
    .join('\n') + (finalNewline ? '\n' : '');

const ENV_VALUE = /^([^\s=]+)\s*=\s*(.*)$/;

export const isJob = (entry: CrontabEntry): entry is CrontabJob =>
  entry.type === 'job';

/** The variables set in the file, which apply to every job. */
export const crontabEnv = (entries: CrontabEntry[]): Record<string, string> =>
  entries.reduce<Record<string, string>>((env, entry) => {
    const text = entry.type === 'text' ? entry.line.trim() : '';
    const match = text.startsWith('#') ? null : ENV_VALUE.exec(text);
    if (!match) return env;
    const [, key = '', value = ''] = match;
    return { ...env, [key]: value.replace(/^(["'])(.*)\1$/, '$2') };
  }, {});
