import { join } from 'path';
import { createApiServer } from './api';
import { createCrontabStore, ensureCrontab } from './crontab-store';
import { createJobLog } from './job-log';
import { createRunner } from './runner';
import { createScheduler } from './scheduler';
import { loadAssets } from './static-assets';
import { launchSupercronic, validateWithSupercronic } from './supercronic';

(async () => {
  const {
    BASIC_AUTH_USER: user,
    BASIC_AUTH_PWD: password,
    CRONTAB_FILE: file = '/etc/crontabs/crontab',
    HOST: host = '127.0.0.1',
    PORT: port = '3000',
  } = process.env;

  if (!user || !password) {
    throw new Error('BASIC_AUTH_USER and BASIC_AUTH_PWD must be set');
  }

  // Jobs inherit the environment and their output is shown in the UI.
  delete process.env.BASIC_AUTH_USER;
  delete process.env.BASIC_AUTH_PWD;

  await ensureCrontab(file);
  const jobLog = createJobLog();
  const runner = createRunner(jobLog);
  const scheduler = createScheduler({
    launch: launchSupercronic(file),
    validate: () => validateWithSupercronic(file),
    read: jobLog.ingest,
  });
  const server = createApiServer({
    user,
    password,
    store: createCrontabStore(file, validateWithSupercronic),
    status: scheduler.status,
    run: runner.run,
    output: jobLog.all,
    assets: await loadAssets(join(__dirname, '../ui')),
  });

  // Running jobs are given the chance to finish.
  const shutdown = () =>
    Promise.all([scheduler.stop(), runner.idle()]).then(() => process.exit(0));
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  server.listen(Number(port), host, () => {
    scheduler.start();
    console.log(`Listening on http://${host}:${port}`);
  });
})();
