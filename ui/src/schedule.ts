import { CronExpressionParser } from 'cron-parser';
import cronstrue from 'cronstrue';

const SHORTCUTS: Record<string, string> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@hourly': '0 * * * *',
};

/*
 * supercronic reads 5 fields as usual, a 6th as the year, and 7 as seconds,
 * the usual five and the year. The libraries below read 6 fields as starting
 * with seconds, so the fields are rearranged for them.
 */
const toFields = (schedule: string) =>
  (SHORTCUTS[schedule] ?? schedule).trim().split(/\s+/);

export const describeSchedule = (schedule: string): string | undefined => {
  const fields = toFields(schedule);
  const expression = fields.length === 6 ? ['0', ...fields] : fields;
  try {
    return cronstrue.toString(expression.join(' '), {
      use24HourTimeFormat: true,
    });
  } catch {
    return undefined;
  }
};

/** Undefined when the next run cannot be worked out reliably. */
export const nextRun = (
  schedule: string,
  timeZone: string,
  now: Date
): Date | undefined => {
  const fields = toFields(schedule);
  if (fields.length < 5 || fields.length > 7) return undefined;
  // Schedules limited to certain years are not worked out.
  if (fields.length > 5 && fields[fields.length - 1] !== '*') return undefined;

  const expression = fields.length === 5 ? fields : fields.slice(0, -1);
  try {
    return CronExpressionParser.parse(expression.join(' '), {
      currentDate: now,
      tz: timeZone,
    })
      .next()
      .toDate();
  } catch {
    return undefined;
  }
};

export const nextRuns = (
  schedule: string,
  timeZone: string,
  from: Date,
  count: number
): Date[] => {
  const next = count ? nextRun(schedule, timeZone, from) : undefined;
  return next ? [next, ...nextRuns(schedule, timeZone, next, count - 1)] : [];
};
