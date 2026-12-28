import { describe, expect, it } from '@jest/globals';
import { describeSchedule, nextRun, nextRuns } from './schedule';

const now = new Date('2026-06-10T12:00:00Z');

describe('describeSchedule', () => {
  it.each([
    ['0 3 * * 1', 'At 03:00, only on Monday'],
    ['@daily', 'At 00:00'],
    ['0 3 * * 1 *', 'At 03:00, only on Monday'],
    ['*/30 * * * * * *', 'Every 30 seconds'],
  ])('puts %p into words', (schedule, words) => {
    expect(describeSchedule(schedule)).toBe(words);
  });

  it('returns undefined for what it cannot read', () => {
    expect(describeSchedule('not a schedule')).toBeUndefined();
  });
});

describe('nextRun', () => {
  it.each([
    ['0 3 * * 1', 'UTC', '2026-06-15T03:00:00.000Z'],
    ['0 3 * * 1', 'Europe/Budapest', '2026-06-15T01:00:00.000Z'],
    ['@daily', 'UTC', '2026-06-11T00:00:00.000Z'],
    ['0 3 * * 1 *', 'UTC', '2026-06-15T03:00:00.000Z'],
    ['*/30 * * * * * *', 'UTC', '2026-06-10T12:00:30.000Z'],
  ])('finds the next run of %p in %s', (schedule, zone, expected) => {
    expect(nextRun(schedule, zone, now)?.toISOString()).toBe(expected);
  });

  it.each([['0 3 * * 1 2030'], ['not a schedule'], ['@reboot']])(
    'gives no answer for %p rather than a wrong one',
    (schedule) => {
      expect(nextRun(schedule, 'UTC', now)).toBeUndefined();
    }
  );
});

describe('nextRuns', () => {
  it('lists the following runs', () => {
    expect(
      nextRuns('@daily', 'UTC', now, 2).map((date) => date.toISOString())
    ).toEqual(['2026-06-11T00:00:00.000Z', '2026-06-12T00:00:00.000Z']);
  });

  it('is empty when they cannot be worked out', () => {
    expect(nextRuns('nope', 'UTC', now, 2)).toEqual([]);
  });
});
