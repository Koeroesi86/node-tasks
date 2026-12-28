import { isJob, parseCrontab } from '../../src/server/crontab';
import { saveCrontab, type Snapshot } from './api';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './components/ui/alert-dialog';
import { Button } from './components/ui/button';
import { Problem } from './dashboard';
import { removeJob } from './edit-crontab';
import { useSubmit } from './use-submit';

interface DeleteDialogProps {
  snapshot: Snapshot;
  index: number;
  onClose: () => void;
}

export const DeleteDialog = ({
  snapshot,
  index,
  onClose,
}: DeleteDialogProps) => {
  const job = parseCrontab(snapshot.content).entries.filter(isJob)[index];
  const { error, busy, submit } = useSubmit(onClose);

  return (
    <AlertDialog open onOpenChange={onClose}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {job?.name ?? 'this job'}?</AlertDialogTitle>
          <AlertDialogDescription className="font-mono break-all">
            {job?.schedule} {job?.command}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <Problem title="Not deleted" detail={error} />}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() =>
              submit(async () =>
                saveCrontab(
                  removeJob(snapshot.content, index),
                  snapshot.version
                )
              )
            }
          >
            Delete
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
