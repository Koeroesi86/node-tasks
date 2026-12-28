import { createHash, randomUUID } from 'crypto';
import { chmod, readFile, rename, rm, stat, writeFile } from 'fs/promises';

/** Resolves with the reason a crontab file is invalid, or undefined. */
export type Validate = (file: string) => Promise<string | undefined>;

export type SaveResult =
  | { status: 'saved'; version: string }
  | { status: 'conflict' }
  | { status: 'invalid'; error: string };

export type CrontabStore = ReturnType<typeof createCrontabStore>;

const hash = (content: string) =>
  createHash('sha256').update(content).digest('hex');

const hasCode = (error: unknown, code: string) =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  error.code === code;

export const ensureCrontab = (file: string) =>
  writeFile(file, '# Jobs, one per line. Edit here or in the web UI.\n', {
    flag: 'wx',
  }).catch((error: unknown) => {
    if (!hasCode(error, 'EEXIST')) throw error;
  });

export const createCrontabStore = (
  file: string,
  validate: Validate,
  /** Called with the content a save is about to replace, and the new one. */
  remember: (content: string) => Promise<void> = async () => undefined
) => {
  let queue: Promise<unknown> = Promise.resolve();

  const read = async () => {
    const content = await readFile(file, 'utf8').catch((error: unknown) => {
      if (hasCode(error, 'ENOENT')) return '';
      throw error;
    });
    return { content, version: hash(content) };
  };

  const currentMode = () =>
    stat(file).then(
      ({ mode }) => mode & 0o777,
      () => 0o644
    );

  const replace = async (
    candidate: string,
    content: string,
    version: string
  ): Promise<SaveResult> => {
    await writeFile(candidate, content);
    await chmod(candidate, await currentMode());

    const error = await validate(candidate);
    if (error !== undefined) return { status: 'invalid', error };
    // Checked last, to keep the window for an edit made by hand small.
    const current = await read();
    if (current.version !== version) return { status: 'conflict' };

    await remember(current.content);
    await rename(candidate, file);
    await remember(content);
    return { status: 'saved', version: hash(content) };
  };

  /**
   * Writes next to the crontab and renames over it, so supercronic never sees
   * a partial or invalid file. Saves run one at a time.
   */
  const save = (content: string, version: string): Promise<SaveResult> => {
    const candidate = `${file}.${randomUUID()}.tmp`;
    const result = queue.then(() =>
      replace(candidate, content, version).then(
        async (outcome) => {
          await rm(candidate, { force: true });
          return outcome;
        },
        async (error: unknown) => {
          await rm(candidate, { force: true });
          throw error;
        }
      )
    );
    queue = result.catch(() => undefined);
    return result;
  };

  return { read, save };
};
