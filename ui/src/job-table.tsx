import { isJob, parseCrontab, type CrontabJob } from '../../src/server/crontab';
import { Badge } from './components/ui/badge';
import { Button } from './components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './components/ui/table';
import { describeSchedule, nextRun } from './schedule';
import { formatDate, timeZoneOf } from './time-zone';

/** Jobs are referred to by their position among the jobs. */
export interface JobActions {
  edit: (index: number) => void;
  toggle: (index: number) => void;
  remove: (index: number) => void;
  run: (index: number) => void;
  output: (job: CrontabJob) => void;
}

interface JobTableProps {
  content: string;
  timeZone: string;
  now: Date;
  actions: JobActions;
}

export const JobTable = ({
  content,
  timeZone,
  now,
  actions,
}: JobTableProps) => {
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
          <TableHead>
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {jobs.map((job, index) => {
          const { name, schedule, command, paused } = job;
          const buttons = [
            { label: 'Run now', onClick: () => actions.run(index) },
            { label: 'Output', onClick: () => actions.output(job) },
            { label: 'Edit', onClick: () => actions.edit(index) },
            {
              label: paused ? 'Resume' : 'Pause',
              onClick: () => actions.toggle(index),
            },
            { label: 'Delete', onClick: () => actions.remove(index) },
          ];
          return (
            <TableRow
              key={index}
              className={paused ? 'bg-muted/40' : undefined}
            >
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
                <code className="text-muted-foreground text-xs">
                  {schedule}
                </code>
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
              <TableCell>
                <div className="flex max-w-52 flex-wrap gap-1 max-sm:max-w-none">
                  {buttons.map(({ label, onClick }) => (
                    <Button
                      key={label}
                      variant="outline"
                      size="xs"
                      onClick={onClick}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
};
