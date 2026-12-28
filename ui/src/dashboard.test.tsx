import { describe, expect, it } from '@jest/globals';
import { renderToStaticMarkup } from 'react-dom/server';
import { Dashboard, type DashboardProps } from './dashboard';

const scheduler = { running: true, output: [], timeZone: 'UTC' };
const now = new Date('2026-06-10T12:00:00Z');
const actions = {
  add: () => undefined,
  editFile: () => undefined,
  variables: () => undefined,
  history: () => undefined,
  duplicate: () => undefined,
  edit: () => undefined,
  toggle: () => undefined,
  remove: () => undefined,
  run: () => undefined,
  output: () => undefined,
};
const render = (props: Partial<DashboardProps>) =>
  renderToStaticMarkup(<Dashboard now={now} actions={actions} {...props} />);
const loaded = (content: string) => ({
  content,
  version: 'v',
  scheduler,
  output: [],
});
const show = (content: string) => render({ data: loaded(content) });

describe('Dashboard', () => {
  it('lists active and paused jobs', () => {
    const html = show(
      '# name: Restart\n0 3 * * 1 reboot-router\n# paused\n#@daily led-off\n'
    );
    expect(html).toContain('Restart');
    expect(html).toContain('At 03:00, only on Monday');
    expect(html).toContain('15 Jun 2026, 03:00');
    expect(html).toContain('reboot-router');
    expect(html).toContain('Unnamed job');
    expect(html).toContain('Paused');
    // Paused jobs have no next run.
    expect(html).not.toContain('11 Jun 2026');
  });

  it('offers the actions for each job', () => {
    const html = show('# paused\n#@daily one\n');
    ['Run now', 'Output', 'Edit', 'Resume', 'Duplicate', 'Delete'].forEach(
      (label) => expect(html).toContain(`aria-label="${label}"`)
    );
    ['Add job', 'Variables', 'Edit file', 'History'].forEach((label) =>
      expect(html).toContain(`${label}</button>`)
    );
    expect(html).toContain('aria-label="Search jobs"');
  });

  it('shows how the last run went', () => {
    const lines = [
      { time: '2026-06-10T11:00:00Z', stream: 'status' as const, text: '' },
    ];
    const output = [
      {
        schedule: '@daily',
        command: 'one',
        running: false,
        lines: [{ ...lines[0]!, text: 'job succeeded' }],
      },
    ];
    const data = { ...loaded('@daily one\n@daily two\n'), output };
    const html = render({ data });
    expect(html).toContain('Succeeded');
    expect(html).toContain('Not run yet');
  });

  it('uses CRON_TZ over the container time zone', () => {
    expect(show('CRON_TZ="Asia/Tokyo"\n0 3 * * * x\n')).toContain('Asia/Tokyo');
  });

  it('escapes what comes from the file', () => {
    expect(show('* * * * * <script>\n')).not.toContain('<script>');
  });

  it('says when there are no jobs', () => {
    expect(show('# nothing\n')).toContain('No jobs yet');
  });

  it('warns when the scheduler is down', () => {
    const data = {
      ...loaded(''),
      scheduler: { ...scheduler, running: false, error: 'bad line 3' },
    };
    expect(render({ data })).toContain('bad line 3');
  });

  it('shows loading and failure states', () => {
    expect(render({})).toContain('Loading');
    expect(render({ error: 'Request failed (500)' })).toContain('(500)');
  });
});
