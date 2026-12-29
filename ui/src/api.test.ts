import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { loadDashboard, runJob, saveCrontab } from './api';

const respond = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('loadDashboard', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('combines the crontab, scheduler status and job output', async () => {
    const scheduler = { running: true, output: [], timeZone: 'UTC' };
    const replies: Record<string, unknown> = {
      'api/crontab': { content: 'x', version: 'v' },
      'api/scheduler': scheduler,
      'api/output': [],
    };
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation((url) => respond(replies[String(url)]));

    await expect(loadDashboard()).resolves.toEqual({
      content: 'x',
      version: 'v',
      scheduler,
      output: [],
    });
  });

  it('throws on a non-2xx response', async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(() => respond({}, 500));
    await expect(loadDashboard()).rejects.toThrow('500');
  });
});

describe('writes', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sends the version along', async () => {
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => respond({}, 202));

    await runJob(1, 'v');

    expect(fetch).toHaveBeenCalledWith('api/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"job":1,"version":"v"}',
    });
  });

  it('tells which job was edited', async () => {
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => respond({}));
    const id = { schedule: '@daily', command: 'a' };

    await saveCrontab('x', 'v', { from: id, to: id });

    expect(fetch.mock.calls[0]?.[1]?.body).toContain('"moved":{"from"');
  });

  it.each([
    [{ status: 'invalid', error: 'bad line' }, 422, 'bad line'],
    [{ status: 'conflict' }, 409, 'changed in the meantime'],
    [{}, 500, '500'],
  ])('explains a refusal: %p', async (body, status, message) => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => respond(body, status));
    await expect(saveCrontab('x', 'v')).rejects.toThrow(message);
  });
});
