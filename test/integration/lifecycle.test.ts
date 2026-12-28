import { describe, expect, it } from '@jest/globals';
import { spawnSync } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';
import { replaceFile, startServer, waitFor } from '../support/server';

describe('server lifecycle', () => {
  it('keeps the schedule across a restart', async () => {
    const first = await startServer();
    await first.save('@daily true\n');
    await first.stop();

    const second = await startServer({ dir: first.dir });
    expect(second.read()).toBe('@daily true\n');
    await second.stop();
  });

  it('keeps output and earlier versions across a restart', async () => {
    const first = await startServer();
    await first.save('@yearly echo kept\n');
    const { version } = await first.crontab();
    await first.call('/api/run', 'POST', { job: 0, version });
    await waitFor(async () =>
      (await first.printed('echo kept')).includes('kept')
    );
    await first.stop();

    const second = await startServer({ dir: first.dir });
    await expect(second.printed('echo kept')).resolves.toEqual(['kept']);
    const [latest] = await (await second.call('/api/history')).json();
    const earlier = await second.call(`/api/history/${latest.id}`);
    await expect(earlier.json()).resolves.toEqual({
      content: '@yearly echo kept\n',
    });
    await second.stop();
  });

  it('lets a running job finish before stopping', async () => {
    const server = await startServer();
    const marker = join(server.dir, 'finished');
    replaceFile(server.file, `* * * * * * * sleep 2; touch ${marker}\n`);
    await waitFor(async () => (await server.output()).some((j) => j.running));

    await expect(server.stop()).resolves.toBe(0);
    expect(existsSync(marker)).toBe(true);
  });

  it('refuses to start without credentials', () => {
    const { status, stderr } = spawnSync(
      process.execPath,
      [join(__dirname, '../../dist/server/index.js')],
      {
        env: { ...process.env, BASIC_AUTH_USER: '', BASIC_AUTH_PWD: '' },
        encoding: 'utf8',
        timeout: 10_000,
      }
    );

    expect(status).not.toBe(0);
    expect(stderr).toContain('must be set');
  });
});
