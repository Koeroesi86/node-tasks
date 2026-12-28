import {
  isJob,
  parseCrontab,
  serializeCrontab,
  type Crontab,
  type CrontabJob,
} from '../../src/server/crontab';

export type JobFields = Pick<CrontabJob, 'paused' | 'schedule' | 'command'> & {
  name: string;
};

/** Applies a change to the job at `index`, counting jobs only. */
const changeJob = (
  content: string,
  index: number,
  change: (job: CrontabJob) => CrontabJob[]
) => {
  const crontab = parseCrontab(content);
  const target = crontab.entries.filter(isJob)[index];
  if (!target) throw new Error('No such job');
  const entries = crontab.entries.reduce<Crontab['entries']>(
    (result, entry) =>
      result.concat(entry === target ? change(target) : [entry]),
    []
  );
  return serializeCrontab({ ...crontab, entries });
};

const toJob = ({ name, ...fields }: JobFields): CrontabJob => ({
  type: 'job',
  name: name || undefined,
  ...fields,
});

/** Replaces the job at `index`, or appends a new one without it. */
export const saveJob = (content: string, fields: JobFields, index?: number) => {
  if (index !== undefined)
    return changeJob(content, index, (job) => [{ ...job, ...toJob(fields) }]);

  const { entries } = parseCrontab(content);
  return serializeCrontab({
    entries: entries.concat(toJob(fields)),
    finalNewline: true,
  });
};

export const removeJob = (content: string, index: number) =>
  changeJob(content, index, () => []);

export const togglePaused = (content: string, index: number) =>
  changeJob(content, index, (job) => [{ ...job, paused: !job.paused }]);
