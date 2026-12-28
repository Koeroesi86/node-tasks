import { describe, expect, it } from '@jest/globals';
import { createJobLog } from './job-log';

const line = (fields: object) =>
  JSON.stringify({
    time: '2026-06-10T12:00:00Z',
    level: 'info',
    'job.schedule': '@daily',
    'job.command': 'backup',
    ...fields,
  });
const job = { schedule: '@daily', command: 'backup' };

describe('createJobLog', () => {
  it('groups what supercronic logs by job', () => {
    const log = createJobLog();
    log.ingest(line({ msg: 'starting' }));
    expect(log.all()[0]).toMatchObject({ ...job, running: true });

    log.ingest(line({ msg: 'done 3 files', channel: 'stdout' }));
    const readable = log.ingest(line({ msg: 'job succeeded' }));

    expect(readable).toBe('2026-06-10T12:00:00Z info [backup] job succeeded');
    expect(log.all()).toEqual([
      {
        ...job,
        running: false,
        lines: [
          expect.objectContaining({ stream: 'status', text: 'starting' }),
          expect.objectContaining({ stream: 'stdout', text: 'done 3 files' }),
          expect.objectContaining({ stream: 'status', text: 'job succeeded' }),
        ],
      },
    ]);
  });

  it('does not take job output for a status message', () => {
    const log = createJobLog();
    log.ingest(line({ msg: 'starting' }));
    log.ingest(line({ msg: 'job succeeded', channel: 'stdout' }));
    expect(log.all()[0]?.running).toBe(true);
  });

  it('marks a failed job as finished', () => {
    const log = createJobLog();
    log.ingest(line({ msg: 'starting' }));
    log.ingest(line({ level: 'error', msg: 'error running command: exit 1' }));
    expect(log.all()[0]?.running).toBe(false);
  });

  it.each([['plain text'], ['null'], ['{"msg":"reading crontab"}']])(
    'keeps no job output for %p',
    (input) => {
      const log = createJobLog();
      expect(log.ingest(input)).toContain(
        input.includes('reading') ? 'reading crontab' : input
      );
      expect(log.all()).toEqual([]);
    }
  );

  it('keeps only the latest lines and shortens long ones', () => {
    const log = createJobLog();
    for (let index = 0; index < 150; index++)
      log.add(job, 'stdout', `${index}`);
    log.add(job, 'stdout', 'x'.repeat(5000));

    const lines = log.all()[0]?.lines ?? [];
    expect(lines).toHaveLength(100);
    expect(lines[0]?.text).toBe('51');
    expect(lines.slice(-1)[0]?.text).toHaveLength(2000);
  });
});

describe('restoring output', () => {
  it('takes back what was kept, as not running', () => {
    const before = createJobLog();
    before.ingest(line({ msg: 'starting' }));

    const after = createJobLog(JSON.parse(JSON.stringify(before.all())));

    expect(after.all()).toEqual([{ ...before.all()[0], running: false }]);
  });

  it.each([[null], [{}], ['text'], [[{ command: 1 }]]])(
    'ignores %p',
    (saved) => {
      expect(createJobLog(saved).all()).toEqual([]);
    }
  );
});
