import {
  Copy,
  FileText,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { isJob, parseCrontab, type CrontabJob } from '../../src/server/crontab';
import type { JobOutput } from './api';
import { Badge } from './components/ui/badge';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './components/ui/table';
import { listJobs, type LastResult, type Show, type Sort } from './job-list';
import { describeSchedule } from './schedule';
import { SelectField } from './select-field';
import { formatDate, timeZoneOf } from './time-zone';

/** Jobs are referred to by their position among the jobs. */
export interface JobActions {
  edit: (index: number) => void;
  duplicate: (index: number) => void;
  toggle: (index: number) => void;
  remove: (index: number) => void;
  run: (index: number) => void;
  output: (job: CrontabJob) => void;
}

interface JobTableProps {
  content: string;
  output: JobOutput[];
  timeZone: string;
  now: Date;
  actions: JobActions;
}

const RESULTS = {
  running: { label: 'Running', variant: 'secondary' },
  succeeded: { label: 'Succeeded', variant: 'outline' },
  failed: { label: 'Failed', variant: 'destructive' },
} as const;

const LastRun = ({ last, zone }: { last?: LastResult; zone: string }) =>
  last ? (
    <div className="space-y-1">
      <Badge variant={RESULTS[last.result].variant}>
        {RESULTS[last.result].label}
      </Badge>
      <div className="text-muted-foreground text-xs">
        {formatDate(new Date(last.time), zone)}
      </div>
    </div>
  ) : (
    <span className="text-muted-foreground text-xs">Not run yet</span>
  );

export const JobTable = ({
  content,
  output,
  timeZone,
  now,
  actions,
}: JobTableProps) => {
  const [search, setSearch] = useState('');
  const [show, setShow] = useState<Show>('all');
  const [sort, setSort] = useState<Sort>('file');
  const { entries } = parseCrontab(content);
  const jobs = entries.filter(isJob);
  const zone = timeZoneOf(entries, timeZone);
  const listed = listJobs({
    jobs,
    output,
    search,
    show,
    sort,
    timeZone: zone,
    now,
  });

  if (!jobs.length)
    return (
      <p className="text-muted-foreground p-8 text-center text-sm">
        No jobs yet. Use “Add job” to schedule the first one.
      </p>
    );

  return (
    <>
      <div className="flex flex-wrap gap-2 border-b p-3">
        <Input
          type="search"
          aria-label="Search jobs"
          placeholder="Search by name, command or schedule"
          className="min-w-48 flex-1"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <SelectField
          aria-label="Show"
          value={show}
          onChange={(event) => setShow(event.target.value as Show)}
        >
          <option value="all">All jobs</option>
          <option value="active">Active</option>
          <option value="paused">Paused</option>
          <option value="failed">Last run failed</option>
        </SelectField>
        <SelectField
          aria-label="Sort by"
          value={sort}
          onChange={(event) => setSort(event.target.value as Sort)}
        >
          <option value="file">File order</option>
          <option value="name">Name</option>
          <option value="next">Next run</option>
        </SelectField>
      </div>
      {!listed.length && (
        <p className="text-muted-foreground p-8 text-center text-sm">
          No jobs match.
        </p>
      )}
      {/* Narrow screens stack each row instead of scrolling sideways. */}
      <Table className="max-sm:block max-sm:[&_tbody]:block max-sm:[&_td]:block max-sm:[&_td]:py-1 max-sm:[&_td]:whitespace-normal max-sm:[&_tr]:block max-sm:[&_tr]:py-2">
        <TableHeader className="max-sm:sr-only">
          <TableRow>
            <TableHead>Job</TableHead>
            <TableHead>Schedule</TableHead>
            <TableHead>Next run ({zone})</TableHead>
            <TableHead>Last run</TableHead>
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {listed.map(({ job, index, next, last }) => {
            const { name, schedule, command, paused } = job;
            const buttons = [
              { label: 'Run now', Icon: Play, run: () => actions.run(index) },
              {
                label: 'Output',
                Icon: FileText,
                run: () => actions.output(job),
              },
              { label: 'Edit', Icon: Pencil, run: () => actions.edit(index) },
              {
                label: paused ? 'Resume' : 'Pause',
                Icon: paused ? RotateCcw : Pause,
                run: () => actions.toggle(index),
              },
              {
                label: 'Duplicate',
                Icon: Copy,
                run: () => actions.duplicate(index),
              },
              {
                label: 'Delete',
                Icon: Trash2,
                run: () => actions.remove(index),
              },
            ];
            return (
              <TableRow
                key={index}
                className={paused ? 'bg-muted/40' : undefined}
              >
                <TableCell className="max-w-xs max-sm:max-w-none">
                  <div className="flex items-center gap-2 font-medium">
                    {name ?? 'Unnamed job'}
                    {paused && <Badge variant="outline">Paused</Badge>}
                  </div>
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
                  {formatDate(next, zone)}
                </TableCell>
                <TableCell>
                  <LastRun last={last} zone={zone} />
                </TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    {buttons.map(({ label, Icon, run }) => (
                      <Button
                        key={label}
                        variant="ghost"
                        size="icon-sm"
                        aria-label={label}
                        title={label}
                        onClick={run}
                      >
                        <Icon />
                      </Button>
                    ))}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </>
  );
};
