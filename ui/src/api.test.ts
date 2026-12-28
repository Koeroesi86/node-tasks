import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { loadDashboard } from './api';

const respond = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('loadDashboard', () => {
  afterEach(() => jest.restoreAllMocks());

  it('combines the crontab and the scheduler status', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockImplementation((url) =>
        url === '/api/crontab'
          ? respond({ content: 'x', version: 'v' })
          : respond({ running: true, output: [], timeZone: 'UTC' })
      );

    await expect(loadDashboard()).resolves.toEqual({
      content: 'x',
      scheduler: { running: true, output: [], timeZone: 'UTC' },
    });
  });

  it('throws on a non-2xx response', async () => {
    jest.spyOn(global, 'fetch').mockImplementation(() => respond({}, 500));
    await expect(loadDashboard()).rejects.toThrow('500');
  });
});
