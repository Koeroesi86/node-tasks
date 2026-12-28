import { spawn } from 'child_process';
import { mkdtempSync, readFileSync, renameSync, writeFileSync } from 'fs';
import { createServer } from 'net';
import { tmpdir } from 'os';
import { join } from 'path';
import type { JobOutput } from '../../src/server/job-log';

const ENTRY = join(__dirname, '../../dist/server/index.js');
const AUTHORIZATION = `Basic ${Buffer.from('user:secret').toString('base64')}`;

export const waitFor = async (
  condition: () => boolean | Promise<boolean>,
  timeoutMs = 15_000
): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (!(await condition())) {
    if (Date.now() > deadline) throw new Error('Timed out waiting');
    await new Promise((done) => setTimeout(done, 100));
  }
};

/** Replaces a file in one step, so that no partial content is ever read. */
export const replaceFile = (file: string, content: string) => {
  writeFileSync(`${file}.edit`, content);
  renameSync(`${file}.edit`, file);
};

const freePort = () =>
  new Promise<number>((resolve) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' ? (address?.port ?? 0) : 0;
      probe.close(() => resolve(port));
    });
  });

export interface ServerOptions {
  /** An existing directory to reuse, to simulate a restart. */
  dir?: string;
  env?: Record<string, string>;
}

/** Starts the built server. It needs `supercronic` on the PATH. */
export const startServer = async ({ dir, env }: ServerOptions = {}) => {
  const home = dir ?? mkdtempSync(join(tmpdir(), 'node-tasks-'));
  const file = join(home, 'crontab');
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [ENTRY], {
    env: {
      ...process.env,
      BASIC_AUTH_USER: 'user',
      BASIC_AUTH_PWD: 'secret',
      CRONTAB_FILE: file,
      PORT: String(port),
      HOST: '127.0.0.1',
      ...env,
    },
    stdio: 'ignore',
  });
  const exited = new Promise<number | null>((done) => child.on('exit', done));

  const call = (path: string, method = 'GET', body?: object) =>
    fetch(url + path, {
      method,
      headers: {
        authorization: AUTHORIZATION,
        'content-type': 'application/json',
      },
      body: body && JSON.stringify(body),
    });

  const healthy = () =>
    call('/api/health').then(
      ({ ok }) => ok,
      () => false
    );

  const crontab = async (): Promise<{ content: string; version: string }> =>
    (await call('/api/crontab')).json();

  const output = async (): Promise<JobOutput[]> =>
    (await call('/api/output')).json();

  await waitFor(healthy);

  return {
    dir: home,
    file,
    call,
    healthy,
    crontab,
    read: () => readFileSync(file, 'utf8'),
    /** Saves through the API, on top of the current version. */
    save: async (content: string) =>
      call('/api/crontab', 'PUT', {
        content,
        version: (await crontab()).version,
      }),
    /** Every line the given command has printed to stdout. */
    printed: async (command: string) =>
      (await output())
        .filter((job) => job.command === command)
        .flatMap((job) => job.lines)
        .filter(({ stream }) => stream === 'stdout')
        .map(({ text }) => text),
    output,
    stop: () => {
      child.kill('SIGTERM');
      return exited;
    },
  };
};

export type TestServer = Awaited<ReturnType<typeof startServer>>;
