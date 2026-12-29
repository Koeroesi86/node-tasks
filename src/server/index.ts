import { dirname, join } from 'path';
import { createApiServer } from './api';
import { createCrontabStore, ensureCrontab } from './crontab-store';
import { createHistory } from './history';
import { createJobLog } from './job-log';
import { createOutputSaver, readOutput } from './output-file';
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
  // History and output live next to the crontab, so one volume keeps them all.
  const history = createHistory(join(dirname(file), 'history'));
  const outputFile = join(dirname(file), 'output.json');
  const jobLog = createJobLog(await readOutput(outputFile));
  const saveOutput = createOutputSaver(outputFile, jobLog.all);
  const persist = () => saveOutput().catch((error) => console.error(error));
  setInterval(persist, 5000);
  const runner = createRunner(jobLog);
  const scheduler = createScheduler({
    launch: launchSupercronic(file),
    validate: () => validateWithSupercronic(file),
    read: jobLog.ingest,
  });
  const server = createApiServer({
    user,
    password,
    store: createCrontabStore(file, validateWithSupercronic, history.keep),
    history,
    status: scheduler.status,
    run: runner.run,
    output: jobLog.all,
    move: jobLog.move,
    assets: await loadAssets(join(__dirname, '../ui')),
  });

  // Running jobs are given the chance to finish.
  const shutdown = () =>
    Promise.all([scheduler.stop(), runner.idle()])
      .then(persist)
      .then(() => process.exit(0));
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  server.listen(Number(port), host, () => {
    scheduler.start();
    console.log(`Listening on http://${host}:${port}`);
  });
})();
