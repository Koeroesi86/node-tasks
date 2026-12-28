/**
 * The whole application in a real browser: `npm run test:e2e`.
 * With E2E_IMAGE set the Docker image is tested, as in CI. Without it the built
 * server is, which needs `supercronic` on the PATH.
 */
import { defineConfig, devices } from '@playwright/test';
import { mkdirSync } from 'fs';
import { join } from 'path';
import { CREDENTIALS, CRONTAB_DIR, URL } from './environment';

const image = process.env.E2E_IMAGE;
const env = {
  BASIC_AUTH_USER: CREDENTIALS.username,
  BASIC_AUTH_PWD: CREDENTIALS.password,
  TZ: 'UTC',
};

mkdirSync(CRONTAB_DIR, { recursive: true });

// The container writes to the mounted directory as the user running the tests.
const dockerRun = [
  'docker run --rm --name node-tasks-e2e',
  `--user ${process.getuid?.()}:${process.getgid?.()}`,
  `-v ${CRONTAB_DIR}:/etc/crontabs`,
  `-p 127.0.0.1:${new globalThis.URL(URL).port}:3000`,
  '-e HOST=0.0.0.0',
  ...Object.entries(env).map(([name, value]) => `-e ${name}=${value}`),
  `${image} node /data/dist/server/index.js`,
].join(' ');

export default defineConfig({
  testDir: '.',
  // One server and one crontab are shared by all tests.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  // The page reloads every 5 seconds, so what a job does takes longer to show.
  expect: { timeout: 15_000 },
  outputDir: join(__dirname, '.results'),
  use: {
    baseURL: URL,
    httpCredentials: CREDENTIALS,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: image ? dockerRun : 'node ../../dist/server/index.js',
    env: {
      ...env,
      CRONTAB_FILE: join(CRONTAB_DIR, 'crontab'),
      PORT: new globalThis.URL(URL).port,
    },
    url: `${URL}/api/health`,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 15_000 },
  },
});
