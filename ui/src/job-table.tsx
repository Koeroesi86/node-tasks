import {
  parseCrontab,
  type CrontabEntry,
  type CrontabJob,
} from '../../src/server/crontab';
import { Badge } from './components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './components/ui/table';
import { describeSchedule, nextRun } from './schedule';

const CRON_TZ = /^\s*CRON_TZ\s*=\s*["']?([^"'\s]+)/;

const isJob = (entry: CrontabEntry): entry is CrontabJob =>
  entry.type === 'job';

const timeZoneOf = (entries: CrontabEntry[], fallback: string) =>
  entries
    .map((entry) =>
      entry.type === 'text' ? CRON_TZ.exec(entry.line)?.[1] : undefined
    )
    .filter(Boolean)
    .pop() ?? fallback;

const formatDate = (date: Date | undefined, timeZone: string) =>
  date
    ? new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone,
      }).format(date)
    : '—';

interface JobTableProps {
  content: string;
  timeZone: string;
  now: Date;
}

export const JobTable = ({ content, timeZone, now }: JobTableProps) => {
  const { entries } = parseCrontab(content);
  const jobs = entries.filter(isJob);
  const zone = timeZoneOf(entries, timeZone);

  if (!jobs.length)
    return <p className="text-muted-foreground p-6 text-sm">No jobs yet.</p>;

  // Narrow screens stack each row instead of scrolling sideways.
  return (
    <Table className="max-sm:block max-sm:[&_tbody]:block max-sm:[&_td]:block max-sm:[&_td]:py-1 max-sm:[&_td]:whitespace-normal max-sm:[&_tr]:block max-sm:[&_tr]:py-2">
      <TableHeader className="max-sm:sr-only">
        <TableRow>
          <TableHead>Job</TableHead>
          <TableHead>Schedule</TableHead>
          <TableHead>Next run ({zone})</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {jobs.map(({ name, schedule, command, paused }, index) => (
          <TableRow key={index} className={paused ? 'opacity-60' : undefined}>
            <TableCell className="max-w-md max-sm:max-w-none">
              <div className="font-medium">{name ?? 'Unnamed job'}</div>
              <code
                className="text-muted-foreground block truncate text-xs"
                title={command}
              >
                {command}
              </code>
            </TableCell>
            <TableCell>
              <div>{describeSchedule(schedule) ?? 'Custom schedule'}</div>
              <code className="text-muted-foreground text-xs">{schedule}</code>
            </TableCell>
            <TableCell className="max-sm:before:content-['Next_run:_']">
              {formatDate(
                paused ? undefined : nextRun(schedule, zone, now),
                zone
              )}
            </TableCell>
            <TableCell>
              <Badge variant={paused ? 'outline' : 'default'}>
                {paused ? 'Paused' : 'Active'}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};
