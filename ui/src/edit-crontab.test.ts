import { describe, expect, it } from '@jest/globals';
import { removeJob, saveJob, togglePaused } from './edit-crontab';

const content = '# keep\nA=1\n# name: One\n@daily one\n\n@hourly two\n';
const fields = { name: '', paused: false, schedule: '@weekly', command: 'new' };

describe('saveJob', () => {
  it('appends a new job and leaves the rest alone', () => {
    expect(saveJob(content, fields)).toBe(`${content}@weekly new\n`);
  });

  it.each([
    ['', '@weekly new\n'],
    ['A=1', 'A=1\n@weekly new\n'],
  ])('appends to %p', (before, after) => {
    expect(saveJob(before, fields)).toBe(after);
  });

  it('replaces the chosen job', () => {
    expect(saveJob(content, { ...fields, name: 'Two' }, 1)).toBe(
      content.replace('@hourly two', '# name: Two\n@weekly new')
    );
  });

  it('refuses a job that would not read back', () => {
    expect(() => saveJob(content, { ...fields, schedule: 'x' })).toThrow(
      'Invalid job'
    );
  });
});

describe('removeJob', () => {
  it('removes the job with its name', () => {
    expect(removeJob(content, 0)).toBe(
      content.replace('# name: One\n@daily one\n', '')
    );
  });
});

describe('togglePaused', () => {
  it('pauses and resumes without other changes', () => {
    const paused = togglePaused(content, 0);
    expect(paused).toBe(content.replace('@daily one', '# paused\n#@daily one'));
    expect(togglePaused(paused, 0)).toBe(content);
  });
});
