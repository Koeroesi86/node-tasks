import { afterEach, describe, expect, it } from '@jest/globals';
import { spawn } from 'child_process';
import { createScheduler, type Scheduler } from './scheduler';

const node = (script: string) => () =>
  spawn(process.execPath, ['-e', script], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
const forever = 'console.error("started"); setInterval(() => {}, 1000)';
const crash = 'console.error("bad crontab"); process.exit(1)';

const until = async (condition: () => boolean) => {
  for (let attempt = 0; attempt < 200 && !condition(); attempt++)
    await new Promise((done) => setTimeout(done, 20));
  expect(condition()).toBe(true);
};

describe('createScheduler', () => {
  let scheduler: Scheduler;
  const options = { retryMs: 20, log: () => undefined };

  afterEach(() => scheduler.stop());

  it('reports a running process and its output, and stops it', async () => {
    scheduler = createScheduler({
      ...options,
      launch: node(forever),
      validate: async () => undefined,
    });
    scheduler.start();
    await until(() => scheduler.status().output.includes('started'));
    expect(scheduler.status()).toMatchObject({ running: true });

    await scheduler.stop();
    expect(scheduler.status().running).toBe(false);
  });

  it('passes each whole line through the reader', async () => {
    scheduler = createScheduler({
      ...options,
      launch: node(
        'process.stdout.write("ha"); setTimeout(() => console.log("lf"), 50); setInterval(() => {}, 1000)'
      ),
      validate: async () => undefined,
      read: (line) => `read ${line}`,
    });
    scheduler.start();
    await until(() => scheduler.status().output.includes('read half'));
  });

  it('restarts a crashed process only once the file is valid', async () => {
    let problem: string | undefined = 'line 1 is wrong';
    let launches = 0;
    scheduler = createScheduler({
      ...options,
      launch: () => node(launches++ ? forever : crash)(),
      validate: async () => problem,
    });
    scheduler.start();

    await until(() => scheduler.status().error === 'line 1 is wrong');
    expect(scheduler.status().running).toBe(false);
    expect(launches).toBe(1);

    problem = undefined;
    await until(() => scheduler.status().running);
    expect(scheduler.status().error).toBeUndefined();
    expect(launches).toBe(2);
  });

  it('survives a command that cannot be started', async () => {
    scheduler = createScheduler({
      ...options,
      launch: () => spawn('/does/not/exist'),
      validate: async () => 'still missing',
    });
    scheduler.start();
    await until(() => scheduler.status().error === 'still missing');
  });
});
