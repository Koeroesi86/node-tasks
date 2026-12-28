import { useState } from 'react';
import { saveCrontab, type Snapshot } from './api';
import { Button } from './components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './components/ui/dialog';
import { Textarea } from './components/ui/textarea';
import { Problem } from './dashboard';
import { useSubmit } from './use-submit';

interface FileDialogProps {
  snapshot: Snapshot;
  onClose: () => void;
}

export const FileDialog = ({ snapshot, onClose }: FileDialogProps) => {
  const [content, setContent] = useState(snapshot.content);
  const { error, busy, submit } = useSubmit(onClose);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent
        className="sm:max-w-3xl"
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Edit file</DialogTitle>
          <DialogDescription>
            The whole crontab. It is checked before it replaces the current one.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          aria-label="Crontab"
          className="h-80 font-mono text-xs"
          wrap="off"
          spellCheck={false}
          value={content}
          onChange={(event) => setContent(event.target.value)}
        />
        {error && <Problem title="Not saved" detail={error} />}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={busy}
            onClick={() => submit(() => saveCrontab(content, snapshot.version))}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
