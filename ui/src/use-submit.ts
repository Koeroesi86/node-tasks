import { useState } from 'react';

/** Runs a save, keeping the reason when it is refused. */
export const useSubmit = (onDone: () => void) => {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (save: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await save();
      onDone();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setBusy(false);
    }
  };

  return { error, busy, submit };
};
