import { spawn } from 'child_process';
import type { Validate } from './crontab-store';

export const launchSupercronic = (file: string) => () =>
  spawn('supercronic', ['-json', '-inotify', file], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

export const validateWithSupercronic: Validate = (file) =>
  new Promise((resolve) => {
    const child = spawn('supercronic', ['-test', file], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    const collect = (chunk: Buffer) => (output += chunk);
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    child.on('error', (error) => resolve(error.message));
    child.on('close', (code) =>
      resolve(code === 0 ? undefined : output.trim())
    );
  });
