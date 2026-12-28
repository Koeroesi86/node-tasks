import { describe, expect, it } from '@jest/globals';
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { createCrontabStore, ensureCrontab } from './crontab-store';

const tempFile = () => join(mkdtempSync(join(tmpdir(), 'crontab-')), 'crontab');
const valid = async () => undefined;

describe('ensureCrontab', () => {
  it('creates a missing file and never overwrites one', async () => {
    const file = tempFile();
    await ensureCrontab(file);
    expect(readFileSync(file, 'utf8')).toMatch(/^#.*\n$/);

    writeFileSync(file, 'mine\n');
    await ensureCrontab(file);
    expect(readFileSync(file, 'utf8')).toBe('mine\n');
  });
});

describe('createCrontabStore', () => {
  it('saves a validated copy and keeps the file mode', async () => {
    const file = tempFile();
    writeFileSync(file, 'old\n', { mode: 0o600 });
    const checked: string[] = [];
    const store = createCrontabStore(file, async (candidate) => {
      checked.push(readFileSync(candidate, 'utf8'));
      return undefined;
    });

    const result = await store.save('new\n', (await store.read()).version);

    expect(result).toEqual({
      status: 'saved',
      version: (await store.read()).version,
    });
    expect(checked).toEqual(['new\n']);
    expect(readFileSync(file, 'utf8')).toBe('new\n');
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });

  it('hands over what was replaced and what replaced it', async () => {
    const file = tempFile();
    writeFileSync(file, 'old\n');
    const kept: string[] = [];
    const store = createCrontabStore(file, valid, async (content) => {
      kept.push(content);
    });

    await store.save('new\n', (await store.read()).version);
    await store.save('other\n', 'stale');

    expect(kept).toEqual(['old\n', 'new\n']);
  });

  it('leaves the file alone when the content is invalid', async () => {
    const file = tempFile();
    writeFileSync(file, 'old\n');
    const store = createCrontabStore(file, async () => 'bad line');

    await expect(
      store.save('new\n', (await store.read()).version)
    ).resolves.toEqual({ status: 'invalid', error: 'bad line' });
    expect(readFileSync(file, 'utf8')).toBe('old\n');
    expect(readdirSync(join(file, '..'))).toEqual(['crontab']);
  });

  it('refuses to overwrite a change made since it was read', async () => {
    const file = tempFile();
    writeFileSync(file, 'old\n');
    const store = createCrontabStore(file, valid);
    const { version } = await store.read();
    writeFileSync(file, 'edited by hand\n');

    await expect(store.save('new\n', version)).resolves.toEqual({
      status: 'conflict',
    });
    expect(readFileSync(file, 'utf8')).toBe('edited by hand\n');
  });

  it('accepts only one of two concurrent saves', async () => {
    const store = createCrontabStore(tempFile(), valid);
    const { version } = await store.read();

    const results = await Promise.all([
      store.save('a\n', version),
      store.save('b\n', version),
    ]);

    expect(results.map(({ status }) => status)).toEqual(['saved', 'conflict']);
  });
});
