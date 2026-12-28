import { mkdir, readdir, readFile, rm, writeFile } from 'fs/promises';
import { join } from 'path';

export interface Version {
  id: string;
  time: string;
}

export type History = ReturnType<typeof createHistory>;

const ID = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(\d{3})Z\.crontab$/;

const toTime = (id: string) => id.replace(ID, '$1-$2-$3T$4:$5:$6.$7Z');
const toId = (date: Date) =>
  `${date.toISOString().replace(/[-:.]/g, '')}.crontab`;

/** Earlier versions of the crontab, one file each. */
export const createHistory = (dir: string, limit = 50) => {
  const ids = async () =>
    (await readdir(dir).catch(() => []))
      .filter((name) => ID.test(name))
      .sort()
      .reverse();

  const read = async (id: string) =>
    ID.test(id)
      ? readFile(join(dir, id), 'utf8').catch(() => undefined)
      : undefined;

  /** Never overwrites: a name already taken moves on by a millisecond. */
  const add = (content: string, date: Date): Promise<void> =>
    writeFile(join(dir, toId(date)), content, { flag: 'wx' }).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code !== 'EEXIST') throw error;
        return add(content, new Date(date.getTime() + 1));
      }
    );

  const keep = async (content: string, now = new Date()) => {
    const [latest] = await ids();
    if (latest && (await read(latest)) === content) return;

    await mkdir(dir, { recursive: true });
    await add(content, now);
    const expired = (await ids()).slice(limit);
    await Promise.all(expired.map((id) => rm(join(dir, id), { force: true })));
  };

  const list = async (): Promise<Version[]> =>
    (await ids()).map((id) => ({ id, time: toTime(id) }));

  return { keep, list, read };
};
