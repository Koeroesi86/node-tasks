import { useCallback, useEffect, useState } from 'react';
import type { CrontabJob } from '../../src/server/crontab';
import {
  loadDashboard,
  runJob,
  saveCrontab,
  type DashboardData,
  type Snapshot,
} from './api';
import { Dashboard } from './dashboard';
import { DeleteDialog } from './delete-dialog';
import { togglePaused } from './edit-crontab';
import { FileDialog } from './file-dialog';
import { JobDialog } from './job-dialog';
import { OutputDialog } from './output-dialog';

const REFRESH_MS = 5000;

interface State {
  data?: DashboardData;
  error?: string;
}

/** Dialogs that write keep the file as it was when they were opened. */
type Open =
  | { kind: 'job'; snapshot: Snapshot; index?: number }
  | { kind: 'file'; snapshot: Snapshot }
  | { kind: 'delete'; snapshot: Snapshot; index: number }
  | { kind: 'output'; job: CrontabJob };

/** Reloads regularly, so edits made to the file by hand show up. */
export const App = () => {
  const [{ data, error }, setState] = useState<State>({});
  const [open, setOpen] = useState<Open>();
  const [notice, setNotice] = useState<string>();

  const refresh = useCallback(
    () =>
      loadDashboard().then(
        (loaded) => setState({ data: loaded }),
        // The last good data stays on screen next to the error.
        (reason: unknown) =>
          setState((state) => ({ ...state, error: String(reason) }))
      ),
    []
  );

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  const perform = async (action: () => Promise<unknown>) => {
    setNotice(undefined);
    await action().catch((reason: unknown) => setNotice(String(reason)));
    await refresh();
  };
  const withData = (use: (loaded: DashboardData) => void) => {
    if (data) use(data);
  };
  const close = () => {
    setOpen(undefined);
    refresh();
  };

  return (
    <>
      <Dashboard
        data={data}
        error={error}
        notice={notice}
        now={new Date()}
        actions={{
          add: () => withData((snapshot) => setOpen({ kind: 'job', snapshot })),
          editFile: () =>
            withData((snapshot) => setOpen({ kind: 'file', snapshot })),
          edit: (index) =>
            withData((snapshot) => setOpen({ kind: 'job', snapshot, index })),
          remove: (index) =>
            withData((snapshot) =>
              setOpen({ kind: 'delete', snapshot, index })
            ),
          toggle: (index) =>
            withData(({ content, version }) =>
              perform(async () =>
                saveCrontab(togglePaused(content, index), version)
              )
            ),
          run: (index) =>
            withData(({ version }) => perform(() => runJob(index, version))),
          output: (job) => setOpen({ kind: 'output', job }),
        }}
      />
      {open?.kind === 'job' && (
        <JobDialog
          snapshot={open.snapshot}
          index={open.index}
          timeZone={data?.scheduler.timeZone ?? 'UTC'}
          onClose={close}
        />
      )}
      {open?.kind === 'file' && (
        <FileDialog snapshot={open.snapshot} onClose={close} />
      )}
      {open?.kind === 'delete' && (
        <DeleteDialog
          snapshot={open.snapshot}
          index={open.index}
          onClose={close}
        />
      )}
      {open?.kind === 'output' && (
        <OutputDialog
          job={open.job}
          output={data?.output ?? []}
          onClose={close}
        />
      )}
    </>
  );
};
