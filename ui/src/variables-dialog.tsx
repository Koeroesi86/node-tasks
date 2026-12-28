import { Plus, Trash2 } from 'lucide-react';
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
import { Input } from './components/ui/input';
import { Problem } from './dashboard';
import { useSubmit } from './use-submit';
import { readVariables, writeVariables, type Variable } from './variables';

interface VariablesDialogProps {
  snapshot: Snapshot;
  onClose: () => void;
}

export const VariablesDialog = ({
  snapshot,
  onClose,
}: VariablesDialogProps) => {
  const [rows, setRows] = useState(() =>
    readVariables(snapshot.content).map((item, id) => ({ ...item, id }))
  );
  const { error, busy, submit } = useSubmit(onClose);

  const change = (id: number, next: Partial<Variable>) =>
    setRows(rows.map((row) => (row.id === id ? { ...row, ...next } : row)));
  const add = () =>
    setRows(
      rows.concat({
        id: Math.max(-1, ...rows.map(({ id }) => id)) + 1,
        name: '',
        value: '',
      })
    );
  const save = () =>
    submit(async () =>
      saveCrontab(
        writeVariables(
          snapshot.content,
          rows.map(({ name, value }) => ({ name: name.trim(), value }))
        ),
        snapshot.version
      )
    );

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-xl"
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Variables</DialogTitle>
          <DialogDescription>
            Given to every job, for example PATH, SHELL or CRON_TZ. They are
            stored in the crontab as plain text.
          </DialogDescription>
        </DialogHeader>
        {rows.map(({ id, name, value }) => (
          <div key={id} className="flex gap-2">
            <Input
              aria-label="Variable name"
              placeholder="NAME"
              className="w-2/5 font-mono"
              value={name}
              onChange={(event) => change(id, { name: event.target.value })}
            />
            <Input
              aria-label="Variable value"
              placeholder="value"
              className="font-mono"
              value={value}
              onChange={(event) => change(id, { value: event.target.value })}
            />
            <Button
              variant="ghost"
              size="icon"
              aria-label="Remove variable"
              title="Remove variable"
              onClick={() => setRows(rows.filter((row) => row.id !== id))}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        <Button variant="outline" className="justify-self-start" onClick={add}>
          <Plus /> Add variable
        </Button>
        {error && <Problem title="Not saved" detail={error} />}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy} onClick={save}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
