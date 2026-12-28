import { describe, expect, it } from '@jest/globals';
import { buildSchedule, readSchedule } from './schedule-builder';

describe('buildSchedule and readSchedule', () => {
  it.each([
    [{ repeat: 'minutes', every: 1 }, '* * * * *'],
    [{ repeat: 'minutes', every: 15 }, '*/15 * * * *'],
    [{ repeat: 'hours', every: 1, minute: 30 }, '30 * * * *'],
    [{ repeat: 'hours', every: 6, minute: 0 }, '0 */6 * * *'],
    [{ repeat: 'daily', time: '03:05' }, '5 3 * * *'],
    [{ repeat: 'weekly', time: '18:00', days: [1, 3] }, '0 18 * * 1,3'],
    [{ repeat: 'monthly', time: '00:00', date: 15 }, '0 0 15 * *'],
  ] as const)('turns %p into %p and back', (plan, schedule) => {
    const copy = JSON.parse(JSON.stringify(plan));
    expect(buildSchedule(copy)).toBe(schedule);
    expect(readSchedule(schedule)).toEqual(copy);
  });

  it.each([
    ['@hourly', { repeat: 'hours', every: 1, minute: 0 }],
    ['@daily', { repeat: 'daily', time: '00:00' }],
    ['@weekly', { repeat: 'weekly', time: '00:00', days: [0] }],
    ['@monthly', { repeat: 'monthly', time: '00:00', date: 1 }],
  ])('reads the shortcut %p', (schedule, plan) => {
    expect(readSchedule(schedule)).toEqual(plan);
  });

  it.each([
    [''],
    ['@yearly'],
    ['0 9-17 * * *'],
    ['0 3 1 1 *'],
    ['0 3 * * MON'],
    ['0 3 1 * 1'],
    ['*/7 * * * *'],
    ['61 * * * *'],
    ['0 24 * * *'],
    ['*/30 * * * * * *'],
  ])('leaves %p as custom', (schedule) => {
    expect(readSchedule(schedule)).toEqual({ repeat: 'custom' });
  });
});
