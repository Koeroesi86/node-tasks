import type { CrontabEntry } from '../../src/server/crontab';
import { crontabEnv } from '../../src/server/crontab';

export const timeZoneOf = (entries: CrontabEntry[], fallback: string) =>
  crontabEnv(entries).CRON_TZ || fallback;

export const formatDate = (date: Date | undefined, timeZone: string) =>
  date
    ? new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone,
      }).format(date)
    : '—';
