import { Download, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  loadHistory,
  loadVersion,
  saveCrontab,
  type Snapshot,
  type Version,
} from './api';
import { Button } from './components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './components/ui/dialog';
import { Problem } from './dashboard';
import { useSubmit } from './use-submit';

interface HistoryDialogProps {
  snapshot: Snapshot;
  /** Opens a file from the computer for review before it is saved. */
  onUpload: (content: string) => void;
  onClose: () => void;
}

const download = (content: string) => {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'crontab';
  link.click();
  URL.revokeObjectURL(url);
};

export const HistoryDialog = ({
  snapshot,
  onUpload,
  onClose,
}: HistoryDialogProps) => {
  const [versions, setVersions] = useState<Version[]>([]);
  const [chosen, setChosen] = useState<{ id: string; content: string }>();
  const { error, busy, submit } = useSubmit(onClose);
  const [loadError, setLoadError] = useState<string>();
  const fail = (reason: unknown) => setLoadError(String(reason));

  useEffect(() => {
    loadHistory().then(setVersions, fail);
  }, []);

  const view = (id: string) =>
    loadVersion(id).then((content) => setChosen({ id, content }), fail);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>History</DialogTitle>
          <DialogDescription>
            A version is kept at every save made here. Restoring one keeps the
            current file in the history.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => download(snapshot.content)}>
            <Download /> Download current
          </Button>
          <Button variant="outline" asChild>
            <label>
              <Upload /> Upload a file
              <input
                type="file"
                className="sr-only"
                onChange={(event) =>
                  event.target.files?.[0]?.text().then(onUpload, fail)
                }
              />
            </label>
          </Button>
        </div>
        {!versions.length && (
          <p className="text-muted-foreground text-sm">No versions yet.</p>
        )}
        <ul className="max-h-40 overflow-auto">
          {versions.map(({ id, time }) => (
            <li key={id}>
              <Button
                variant={chosen?.id === id ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => view(id)}
              >
                {new Date(time).toLocaleString('en-GB')}
              </Button>
            </li>
          ))}
        </ul>
        {chosen && (
          <pre
            aria-label="Chosen version"
            className="bg-muted max-h-64 overflow-auto rounded-md p-3 text-xs"
          >
            {chosen.content}
          </pre>
        )}
        {(error ?? loadError) && (
          <Problem title="That did not work" detail={error ?? loadError} />
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button
            disabled={!chosen || busy || chosen.content === snapshot.content}
            onClick={() =>
              chosen &&
              submit(() => saveCrontab(chosen.content, snapshot.version))
            }
          >
            Restore this version
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
