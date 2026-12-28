import { afterEach, describe, expect, it } from '@jest/globals';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  replaceFile,
  startServer,
  waitFor,
  type TestServer,
} from '../support/server';

const everySecond = (command: string) => `* * * * * * * ${command}\n`;

describe('scheduling with supercronic', () => {
  let server: TestServer;

  afterEach(() => server.stop());

  const prints = (command: string, text: string) =>
    waitFor(async () => (await server.printed(command)).includes(text));

  it('runs what was saved, and each later change', async () => {
    server = await startServer();

    for (const word of ['first', 'second', 'third']) {
      expect((await server.save(everySecond(`echo ${word}`))).status).toBe(200);
      await prints(`echo ${word}`, word);
    }
  });

  it('keeps running with a comment-only or empty crontab', async () => {
    server = await startServer();

    for (const [content, word] of [
      ['# nothing scheduled\n', 'after-comments'],
      ['', 'after-empty'],
    ] as const) {
      replaceFile(server.file, content);
      // Long enough for supercronic to have reloaded, and failed if it would.
      await new Promise((done) => setTimeout(done, 2000));
      await expect(server.healthy()).resolves.toBe(true);
      expect((await server.save(everySecond(`echo ${word}`))).status).toBe(200);
      await prints(`echo ${word}`, word);
    }
  });

  it('accepts every form of the example crontab', async () => {
    server = await startServer();
    const example = readFileSync(
      join(__dirname, '../../src/server/example.crontab'),
      'utf8'
    );

    expect((await server.save(example)).status).toBe(200);
    expect(server.read()).toBe(example);
  });

  it('rejects what supercronic cannot read, with its reason', async () => {
    server = await startServer();
    const before = server.read();

    const response = await server.save('99 * * * * true\n');

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toMatchObject({
      error: expect.stringContaining('99 * * * * true'),
    });
    expect(server.read()).toBe(before);
  });

  it('reports a broken hand edit and recovers once it is fixed', async () => {
    server = await startServer();

    replaceFile(server.file, 'not a crontab\n');
    await waitFor(async () => !(await server.healthy()));
    await waitFor(async () => {
      const status = await (await server.call('/api/scheduler')).json();
      return String(status.error).includes('not a crontab');
    });

    replaceFile(server.file, everySecond('echo repaired'));
    await waitFor(server.healthy);
    await prints('echo repaired', 'repaired');
  });

  it('gives jobs the crontab variables but not the UI password', async () => {
    server = await startServer();
    const command = 'echo "$GREETING ${BASIC_AUTH_PWD:-hidden}"';

    await server.save(`GREETING=hello\n${everySecond(command)}`);
    await prints(command, 'hello hidden');

    await server.save(`GREETING=again\n@yearly ${command}\n`);
    const { version } = await server.crontab();
    const run = await server.call('/api/run', 'POST', { job: 0, version });
    expect(run.status).toBe(202);
    await prints(command, 'again hidden');
  });
});
