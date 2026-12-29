import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { request, type Server } from 'http';
import { AddressInfo } from 'net';
import { tmpdir } from 'os';
import { join } from 'path';
import { createApiServer } from './api';
import { createCrontabStore } from './crontab-store';

const file = join(mkdtempSync(join(tmpdir(), 'api-')), 'crontab');
const authorization = `Basic ${Buffer.from('user:pa:ss').toString('base64')}`;
let running = true;
let busy = false;
const started: unknown[] = [];
const moves: string[] = [];
let server: Server;
let url: string;

beforeAll(async () => {
  writeFileSync(file, 'old\n');
  server = createApiServer({
    user: 'user',
    password: 'pa:ss',
    store: createCrontabStore(file, async (candidate) =>
      readFileSync(candidate, 'utf8').startsWith('bad') ? 'bad line' : undefined
    ),
    status: () => ({ running, output: ['hello'] }),
    run: (job, env) => {
      if (busy) return false;
      started.push([job.command, env]);
      return true;
    },
    output: () => [],
    move: (from, to) => moves.push(`${from.command}>${to.command}`),
    history: {
      list: async () => [{ id: 'a', time: 'b' }],
      read: async (id) => (id === 'a' ? 'earlier\n' : undefined),
    },
    assets: new Map([
      ['/', { type: 'text/html', content: Buffer.from('<p>ui</p>') }],
    ]),
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise((done) => server.close(done)));

const call = (path: string, { method = 'GET', headers = {}, body = '' } = {}) =>
  new Promise<{ status?: number; body: Record<string, unknown> }>(
    (resolve, reject) => {
      const outgoing = request(
        url + path,
        { method, headers: { authorization, ...headers } },
        (response) => {
          let data = '';
          response.on('data', (chunk) => (data += chunk));
          response.on('end', () =>
            resolve({ status: response.statusCode, body: JSON.parse(data) })
          );
        }
      );
      outgoing.on('error', reject);
      outgoing.end(body);
    }
  );

const save = (body: unknown, headers: Record<string, string> = {}) =>
  call('/api/crontab', {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const version = async () => (await call('/api/crontab')).body.version;

describe('api', () => {
  it.each([
    [''],
    ['Basic '],
    [`Basic ${Buffer.from('user:wrong').toString('base64')}`],
  ])('rejects the credentials %p', async (value) => {
    const response = await call('/api/crontab', {
      headers: { authorization: value },
    });
    expect(response.status).toBe(401);
  });

  it('reports health without credentials', async () => {
    const headers = { authorization: '' };
    expect((await call('/api/health', { headers })).status).toBe(200);
    running = false;
    expect((await call('/api/health', { headers })).status).toBe(503);
    running = true;
  });

  it('returns the scheduler status', async () => {
    expect((await call('/api/scheduler')).body).toEqual({
      running: true,
      output: ['hello'],
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  });

  it('reads and saves the crontab', async () => {
    const response = await save({ content: 'new\n', version: await version() });
    expect(response.status).toBe(200);
    expect((await call('/api/crontab')).body).toEqual({
      content: 'new\n',
      version: response.body.version,
    });
  });

  it('answers 409 for a stale version and 422 for invalid content', async () => {
    expect((await save({ content: 'x', version: 'stale' })).status).toBe(409);
    expect(
      await save({ content: 'bad', version: await version() })
    ).toMatchObject({ status: 422, body: { error: 'bad line' } });
  });

  it.each([['not json'], ['null'], ['{"content":1,"version":"a"}']])(
    'answers 400 for %p',
    async (body) => {
      expect((await save(body)).status).toBe(400);
    }
  );

  it('answers 413 for an oversized body', async () => {
    expect((await save('x'.repeat(2_000_000))).status).toBe(413);
  });

  it.each([
    [{ 'sec-fetch-site': 'cross-site' }, 403],
    [{ 'sec-fetch-site': 'same-site' }, 403],
    [{ origin: 'https://evil.example' }, 403],
    [{ origin: 'null' }, 403],
    [{ 'content-type': 'text/plain' }, 415],
  ] as [Record<string, string>, number][])(
    'refuses a write with %p',
    async (headers, status) => {
      const body = { content: 'evil', version: await version() };
      expect((await save(body, headers)).status).toBe(status);
      expect(readFileSync(file, 'utf8')).not.toBe('evil');
    }
  );

  it('accepts a same-origin write', async () => {
    const body = { content: 'ok\n', version: await version() };
    expect((await save(body, { 'sec-fetch-site': 'same-origin' })).status).toBe(
      200
    );
  });

  it('moves output only for a job that was saved as edited', async () => {
    const id = (command: string) => ({ schedule: '@daily', command });
    const put = async (content: string, from: string, to: string) => {
      const moved = { from: id(from), to: id(to) };
      await save({ content, version: await version(), moved });
    };

    await put('bad', 'a', 'b');
    await put('@daily a\n@daily b\n', 'a', 'b');
    await put('@daily a\n', 'a', 'missing');
    await save({
      content: '@daily b\n',
      version: await version(),
      moved: 'nonsense',
    });
    expect(moves).toEqual([]);

    await put('@daily c\n', 'b', 'c');
    expect(moves).toEqual(['b>c']);
  });

  it('runs a job of the current file', async () => {
    writeFileSync(file, 'A=1\n# paused\n#@daily one\n@daily two\n');
    const post = async (body: object, headers = {}) =>
      (
        await call('/api/run', {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...headers },
          body: JSON.stringify(body),
        })
      ).status;
    const current = await version();

    expect(await post({ version: current, job: 1 })).toBe(202);
    expect(started).toEqual([['two', { A: '1' }]]);
    expect(await post({ version: current, job: 2 })).toBe(404);
    expect(await post({ version: current, job: '0' })).toBe(400);
    expect(await post({ version: 'stale', job: 0 })).toBe(409);
    expect(
      await post(
        { version: current, job: 0 },
        { 'sec-fetch-site': 'cross-site' }
      )
    ).toBe(403);

    busy = true;
    expect(await post({ version: current, job: 0 })).toBe(409);
    busy = false;
    expect(started).toHaveLength(1);
  });

  it('returns earlier versions', async () => {
    expect((await call('/api/history')).body).toEqual([{ id: 'a', time: 'b' }]);
    expect((await call('/api/history/a')).body).toEqual({
      content: 'earlier\n',
    });
    expect((await call('/api/history/z')).status).toBe(404);
  });

  it('returns the job output', async () => {
    expect((await call('/api/output')).body).toEqual([]);
  });

  it('serves the UI only with credentials', async () => {
    const page = await fetch(`${url}/?from=bookmark`, {
      headers: { authorization },
    });
    expect(await page.text()).toBe('<p>ui</p>');
    expect(page.headers.get('content-security-policy')).toContain(
      "frame-ancestors 'none'"
    );
    expect((await fetch(url)).status).toBe(401);
  });

  it('answers 404 elsewhere', async () => {
    expect((await call('/nope')).status).toBe(404);
  });
});
