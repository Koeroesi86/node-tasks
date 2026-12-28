import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { Label } from './components/ui/label';
import {
  buildSchedule,
  HOUR_STEPS,
  MINUTE_STEPS,
  readSchedule,
  type Plan,
} from './schedule-builder';
import { SelectField } from './select-field';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** What each choice starts as. */
const DEFAULTS: Record<Plan['repeat'], Plan> = {
  minutes: { repeat: 'minutes', every: 5 },
  hours: { repeat: 'hours', every: 1, minute: 0 },
  daily: { repeat: 'daily', time: '03:00' },
  weekly: { repeat: 'weekly', time: '03:00', days: [1] },
  monthly: { repeat: 'monthly', time: '03:00', date: 1 },
  custom: { repeat: 'custom' },
};

const CHOICES: [Plan['repeat'], string][] = [
  ['minutes', 'Every few minutes'],
  ['hours', 'Every few hours'],
  ['daily', 'Every day'],
  ['weekly', 'Every week'],
  ['monthly', 'Every month'],
  ['custom', 'Custom (cron)'],
];

interface SchedulePickerProps {
  schedule: string;
  onChange: (schedule: string) => void;
}

/** Writes cron syntax from choices; the text stays the source of truth. */
export const SchedulePicker = ({ schedule, onChange }: SchedulePickerProps) => {
  const plan = readSchedule(schedule);
  const set = (next: Plan) => {
    if (next.repeat !== 'custom') onChange(buildSchedule(next));
  };
  const toggleDay = (days: number[], day: number) =>
    days.includes(day)
      ? days.filter((other) => other !== day)
      : days.concat(day).sort();

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="space-y-2">
        <Label htmlFor="repeat">Repeat</Label>
        <SelectField
          id="repeat"
          value={plan.repeat}
          onChange={(event) =>
            set(DEFAULTS[event.target.value as Plan['repeat']])
          }
        >
          {CHOICES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
      </div>
      {(plan.repeat === 'minutes' || plan.repeat === 'hours') && (
        <div className="space-y-2">
          <Label htmlFor="every">Every</Label>
          <SelectField
            id="every"
            value={plan.every}
            onChange={(event) =>
              set({ ...plan, every: Number(event.target.value) })
            }
          >
            {(plan.repeat === 'minutes' ? MINUTE_STEPS : HOUR_STEPS).map(
              (value) => (
                <option key={value} value={value}>
                  {value} {plan.repeat === 'minutes' ? 'min' : 'h'}
                </option>
              )
            )}
          </SelectField>
        </div>
      )}
      {plan.repeat === 'hours' && (
        <div className="space-y-2">
          <Label htmlFor="minute">At minute</Label>
          <Input
            id="minute"
            type="number"
            min={0}
            max={59}
            className="w-24"
            value={plan.minute}
            onChange={(event) =>
              set({
                ...plan,
                minute: Math.min(59, Math.max(0, Number(event.target.value))),
              })
            }
          />
        </div>
      )}
      {'time' in plan && (
        <div className="space-y-2">
          <Label htmlFor="time">At</Label>
          <Input
            id="time"
            type="time"
            className="w-32"
            value={plan.time}
            onChange={(event) => {
              if (event.target.value)
                set({ ...plan, time: event.target.value });
            }}
          />
        </div>
      )}
      {plan.repeat === 'monthly' && (
        <div className="space-y-2">
          <Label htmlFor="date">Day of month</Label>
          <SelectField
            id="date"
            value={plan.date}
            onChange={(event) =>
              set({ ...plan, date: Number(event.target.value) })
            }
          >
            {Array.from({ length: 31 }, (_, index) => index + 1).map((date) => (
              <option key={date} value={date}>
                {date}
              </option>
            ))}
          </SelectField>
        </div>
      )}
      {plan.repeat === 'weekly' && (
        <div className="flex flex-wrap gap-1" role="group" aria-label="Days">
          {DAYS.map((name, day) => (
            <Button
              key={name}
              type="button"
              size="sm"
              variant={plan.days.includes(day) ? 'default' : 'outline'}
              aria-pressed={plan.days.includes(day)}
              onClick={() => {
                const days = toggleDay(plan.days, day);
                // A weekly job needs at least one day.
                if (days.length) set({ ...plan, days });
              }}
            >
              {name}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
};
