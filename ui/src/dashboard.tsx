import type { DashboardData } from './api';
import { Alert, AlertDescription, AlertTitle } from './components/ui/alert';
import { Badge } from './components/ui/badge';
import { Card, CardContent } from './components/ui/card';
import { JobTable } from './job-table';

export interface DashboardProps {
  data?: DashboardData;
  error?: string;
  now: Date;
}

const Problem = ({ title, detail }: { title: string; detail?: string }) => (
  <Alert variant="destructive">
    <AlertTitle>{title}</AlertTitle>
    <AlertDescription className="whitespace-pre-wrap">
      {detail}
    </AlertDescription>
  </Alert>
);

export const Dashboard = ({ data, error, now }: DashboardProps) => (
  <main className="mx-auto max-w-5xl space-y-4 p-4 sm:p-8">
    <header className="flex items-center justify-between gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Scheduled jobs</h1>
      {data && (
        <Badge variant={data.scheduler.running ? 'secondary' : 'destructive'}>
          {data.scheduler.running ? 'Scheduler running' : 'Scheduler stopped'}
        </Badge>
      )}
    </header>
    {error && <Problem title="Could not load the jobs" detail={error} />}
    {data && !data.scheduler.running && (
      <Problem title="No jobs are running" detail={data.scheduler.error} />
    )}
    {!data && !error && <p className="text-muted-foreground">Loading…</p>}
    {data && (
      <Card className="py-0">
        <CardContent className="px-0">
          <JobTable
            content={data.content}
            timeZone={data.scheduler.timeZone}
            now={now}
          />
        </CardContent>
      </Card>
    )}
  </main>
);
