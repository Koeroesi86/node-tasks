import { describe, expect, it } from '@jest/globals';
import { mkdtempSync, readdirSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { createHistory } from './history';

const tempDir = () => join(mkdtempSync(join(tmpdir(), 'history-')), 'history');
const at = (second: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, second));

describe('createHistory', () => {
  it('is empty before anything is kept', async () => {
    await expect(createHistory(tempDir()).list()).resolves.toEqual([]);
  });

  it('lists versions newest first and returns their content', async () => {
    const history = createHistory(tempDir());
    await history.keep('old\n', at(1));
    await history.keep('new\n', at(2));

    const [newest, oldest] = await history.list();

    expect(newest?.time).toBe(at(2).toISOString());
    await expect(history.read(oldest?.id ?? '')).resolves.toBe('old\n');
  });

  it('keeps both of two versions saved in the same millisecond', async () => {
    const history = createHistory(tempDir());
    await history.keep('first\n', at(1));
    await history.keep('second\n', at(1));

    const [newest, oldest] = await history.list();

    await expect(history.read(newest?.id ?? '')).resolves.toBe('second\n');
    await expect(history.read(oldest?.id ?? '')).resolves.toBe('first\n');
  });

  it('does not repeat the latest version', async () => {
    const history = createHistory(tempDir());
    await history.keep('same\n', at(1));
    await history.keep('same\n', at(2));
    await expect(history.list()).resolves.toHaveLength(1);
  });

  it('drops the oldest beyond the limit', async () => {
    const dir = tempDir();
    const history = createHistory(dir, 2);
    for (const second of [1, 2, 3])
      await history.keep(`${second}\n`, at(second));
    expect(readdirSync(dir)).toHaveLength(2);
  });

  it.each([['../crontab'], ['nope'], ['20260101T000000000Z.crontab']])(
    'has nothing for %p',
    async (id) => {
      await expect(createHistory(tempDir()).read(id)).resolves.toBeUndefined();
    }
  );
});
