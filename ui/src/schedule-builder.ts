/** The schedules that can be picked without writing cron syntax. */
export type Plan =
  | { repeat: 'minutes'; every: number }
  | { repeat: 'hours'; every: number; minute: number }
  | { repeat: 'daily'; time: string }
  | { repeat: 'weekly'; time: string; days: number[] }
  | { repeat: 'monthly'; time: string; date: number }
  | { repeat: 'custom' };

/** Steps that divide an hour or a day evenly. */
export const MINUTE_STEPS = [1, 2, 5, 10, 15, 20, 30];
export const HOUR_STEPS = [1, 2, 3, 4, 6, 8, 12];

const SHORTCUTS: Record<string, string> = {
  '@hourly': '0 * * * *',
  '@daily': '0 0 * * *',
  '@weekly': '0 0 * * 0',
  '@monthly': '0 0 1 * *',
};

const cronTime = (time: string) => {
  const [hour, minute] = time.split(':').map(Number);
  return `${minute} ${hour}`;
};

const step = (every: number) => (every === 1 ? '*' : `*/${every}`);

export const buildSchedule = (plan: Exclude<Plan, { repeat: 'custom' }>) => {
  switch (plan.repeat) {
    case 'minutes':
      return `${step(plan.every)} * * * *`;
    case 'hours':
      return `${plan.minute} ${step(plan.every)} * * *`;
    case 'daily':
      return `${cronTime(plan.time)} * * *`;
    case 'weekly':
      return `${cronTime(plan.time)} * * ${plan.days.join(',')}`;
    case 'monthly':
      return `${cronTime(plan.time)} ${plan.date} * *`;
  }
};

const numberIn = (text: string, min: number, max: number) => {
  const value = /^\d+$/.test(text) ? Number(text) : -1;
  return value >= min && value <= max ? value : undefined;
};

const stepIn = (text: string, allowed: number[]) => {
  const every = text === '*' ? 1 : Number(/^\*\/(\d+)$/.exec(text)?.[1]);
  return allowed.includes(every) ? every : undefined;
};

const pad = (value: number) => String(value).padStart(2, '0');

const readers: ((fields: string[]) => Plan | undefined)[] = [
  ([minute = '', hour, date, , day]) => {
    const every = stepIn(minute, MINUTE_STEPS);
    return every && `${hour}${date}${day}` === '***'
      ? { repeat: 'minutes', every }
      : undefined;
  },
  ([minuteText = '', hour = '', date, , day]) => {
    const minute = numberIn(minuteText, 0, 59);
    const every = stepIn(hour, HOUR_STEPS);
    return every && minute !== undefined && `${date}${day}` === '**'
      ? { repeat: 'hours', every, minute }
      : undefined;
  },
  ([minuteText = '', hourText = '', dateText = '', , dayText = '']) => {
    const minute = numberIn(minuteText, 0, 59);
    const hour = numberIn(hourText, 0, 23);
    if (minute === undefined || hour === undefined) return undefined;
    const time = `${pad(hour)}:${pad(minute)}`;

    if (dateText === '*' && dayText === '*') return { repeat: 'daily', time };

    const date = numberIn(dateText, 1, 31);
    if (date && dayText === '*') return { repeat: 'monthly', time, date };

    const days = dayText.split(',').map((text) => numberIn(text, 0, 6));
    return dateText === '*' && days.every((day) => day !== undefined)
      ? { repeat: 'weekly', time, days: days.map(Number) }
      : undefined;
  },
];

export const readSchedule = (schedule: string): Plan => {
  const fields = (SHORTCUTS[schedule] ?? schedule).trim().split(/\s+/);
  const plan =
    fields.length === 5 && fields[3] === '*'
      ? readers.map((read) => read(fields)).find(Boolean)
      : undefined;
  return plan ?? { repeat: 'custom' };
};
