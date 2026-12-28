import { readFile, rename, writeFile } from 'fs/promises';
import type { JobOutput } from './job-log';

/** Resolves with undefined when there is nothing usable to restore. */
export const readOutput = (file: string): Promise<unknown> =>
  readFile(file, 'utf8')
    .then((text) => JSON.parse(text))
    .catch(() => undefined);

/** Saves the output when it has changed, replacing the file in one step. */
export const createOutputSaver = (file: string, output: () => JobOutput[]) => {
  let saved = '';

  return async () => {
    const next = JSON.stringify(output());
    if (next === saved) return;
    await writeFile(`${file}.tmp`, next, { mode: 0o600 });
    await rename(`${file}.tmp`, file);
    saved = next;
  };
};
