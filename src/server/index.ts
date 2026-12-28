import { join } from 'path';
import { createApiServer } from './api';
import { createCrontabStore, ensureCrontab } from './crontab-store';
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

  await ensureCrontab(file);
  const scheduler = createScheduler({
    launch: launchSupercronic(file),
    validate: () => validateWithSupercronic(file),
  });
  const server = createApiServer({
    user,
    password,
    store: createCrontabStore(file, validateWithSupercronic),
    status: scheduler.status,
    assets: await loadAssets(join(__dirname, '../ui')),
  });

  // Running jobs are given the chance to finish.
  const shutdown = () => scheduler.stop().then(() => process.exit(0));
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  server.listen(Number(port), host, () => {
    scheduler.start();
    console.log(`Listening on http://${host}:${port}`);
  });
})();
