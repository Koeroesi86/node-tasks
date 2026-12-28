import type { CrontabJob } from '../../src/server/crontab';
import type { JobOutput } from './api';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './components/ui/dialog';

interface OutputDialogProps {
  job: CrontabJob;
  output: JobOutput[];
  onClose: () => void;
}

const STYLES = {
  stdout: '',
  stderr: 'text-destructive',
  status: 'text-muted-foreground',
};

export const OutputDialog = ({ job, output, onClose }: OutputDialogProps) => {
  const found = output.find(
    ({ schedule, command }) =>
      schedule === job.schedule && command === job.command
  );

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {job.name ?? 'Unnamed job'}
            {found?.running ? ' — running' : ''}
          </DialogTitle>
          <DialogDescription>
            Latest output since the server started.
          </DialogDescription>
        </DialogHeader>
        <pre className="bg-muted max-h-96 overflow-auto rounded-md p-3 text-xs">
          {found?.lines.map(({ time, stream, text }, index) => (
            <div key={index} className={STYLES[stream]}>
              {new Date(time).toLocaleTimeString('en-GB')} {text}
            </div>
          )) ?? 'Nothing yet.'}
        </pre>
      </DialogContent>
    </Dialog>
  );
};
