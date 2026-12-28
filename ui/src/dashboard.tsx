import type { DashboardData } from './api';
import { Alert, AlertDescription, AlertTitle } from './components/ui/alert';
import { Badge } from './components/ui/badge';
import { Button } from './components/ui/button';
import { Card, CardContent } from './components/ui/card';
import { JobTable, type JobActions } from './job-table';

export interface DashboardProps {
  data?: DashboardData;
  error?: string;
  /** Why the last action did not work. */
  notice?: string;
  now: Date;
  actions: JobActions & {
    add: () => void;
    variables: () => void;
    editFile: () => void;
    history: () => void;
  };
}

export const Problem = ({
  title,
  detail,
}: {
  title: string;
  detail?: string;
}) => (
  <Alert variant="destructive">
    <AlertTitle>{title}</AlertTitle>
    <AlertDescription className="whitespace-pre-wrap">
      {detail}
    </AlertDescription>
  </Alert>
);

export const Dashboard = ({
  data,
  error,
  notice,
  now,
  actions,
}: DashboardProps) => (
  <main className="mx-auto max-w-6xl space-y-4 p-4 sm:p-8">
    <header className="flex flex-wrap items-center gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">Scheduled jobs</h1>
      {data && (
        <Badge variant={data.scheduler.running ? 'secondary' : 'destructive'}>
          {data.scheduler.running ? 'Scheduler running' : 'Scheduler stopped'}
        </Badge>
      )}
      {data && (
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="outline" onClick={actions.variables}>
            Variables
          </Button>
          <Button variant="outline" onClick={actions.editFile}>
            Edit file
          </Button>
          <Button variant="outline" onClick={actions.history}>
            History
          </Button>
          <Button onClick={actions.add}>Add job</Button>
        </div>
      )}
    </header>
    {error && <Problem title="Could not load the jobs" detail={error} />}
    {notice && <Problem title="That did not work" detail={notice} />}
    {data && !data.scheduler.running && (
      <Problem title="No jobs are running" detail={data.scheduler.error} />
    )}
    {!data && !error && <p className="text-muted-foreground">Loading…</p>}
    {data && (
      <Card className="py-0">
        <CardContent className="px-0">
          <JobTable
            content={data.content}
            output={data.output}
            timeZone={data.scheduler.timeZone}
            now={now}
            actions={actions}
          />
        </CardContent>
      </Card>
    )}
  </main>
);
