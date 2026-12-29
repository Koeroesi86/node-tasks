import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2 } from 'lucide-react';
import type { ComponentProps } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { isJob, parseCrontab } from '../../src/server/crontab';
import { saveCrontab, type Snapshot } from './api';
import { Button } from './components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './components/ui/dialog';
import { Input } from './components/ui/input';
import { Label } from './components/ui/label';
import { CommandInput } from './command-input';
import { Problem } from './dashboard';
import { saveJob, type JobFields } from './edit-crontab';
import { joinCommand, splitCommand, type JobCommand } from './job-command';
import { jobSchema } from './job-schema';
import { describeSchedule, nextRuns } from './schedule';
import { SchedulePicker } from './schedule-picker';
import { SelectField } from './select-field';
import { TASK_TEMPLATES } from './task-templates';
import { formatDate, timeZoneOf } from './time-zone';
import { useSubmit } from './use-submit';

interface JobDialogProps {
  /** The file as it was when the dialog was opened. */
  snapshot: Snapshot;
  /** The job being edited; a new one is added without it. */
  index?: number;
  /** What a new job starts with, when it is a copy. */
  initial?: JobFields;
  timeZone: string;
  onClose: () => void;
}

const ScheduleInput = (props: ComponentProps<typeof Input>) => (
  <Input className="font-mono" {...props} />
);

const TEXT_FIELDS = [
  {
    name: 'name',
    Field: Input,
    label: 'Name (optional)',
    placeholder: 'Router restart',
  },
  {
    name: 'schedule',
    Field: ScheduleInput,
    label: 'Schedule',
    placeholder: '0 3 * * 1',
  },
  {
    name: 'command',
    Field: CommandInput,
    label: 'Command',
    placeholder: 'node task.js',
  },
] as const;

const emptyJob = {
  name: '',
  schedule: '0 3 * * *',
  command: '',
  paused: false,
};

export const JobDialog = ({
  snapshot,
  index,
  initial,
  timeZone,
  onClose,
}: JobDialogProps) => {
  const { entries } = parseCrontab(snapshot.content);
  const job = index === undefined ? undefined : entries.filter(isJob)[index];
  const start = job ? { ...job, name: job.name ?? '' } : (initial ?? emptyJob);
  const { register, control, handleSubmit, watch, setValue, formState } =
    useForm<JobFields & JobCommand>({
      resolver: zodResolver(jobSchema),
      defaultValues: { ...start, ...splitCommand(start.command) },
    });
  const variables = useFieldArray({ control, name: 'variables' });
  const variableErrors = formState.errors.variables;
  const { error, busy, submit } = useSubmit(onClose);

  const schedule = watch('schedule').trim();
  const zone = timeZoneOf(entries, timeZone);
  const upcoming = nextRuns(schedule, zone, new Date(), 3)
    .map((date) => formatDate(date, zone))
    .join(' · ');

  const onSubmit = handleSubmit(({ variables, command, ...rest }) =>
    submit(async () => {
      const fields = {
        ...rest,
        command: joinCommand({ variables, command }, start.command),
      };
      const id = { schedule: fields.schedule, command: fields.command };
      return saveCrontab(
        saveJob(snapshot.content, fields, index),
        snapshot.version,
        job && {
          from: { schedule: job.schedule, command: job.command },
          to: id,
        }
      );
    })
  );

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-xl"
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{job ? 'Edit job' : 'Add job'}</DialogTitle>
          <DialogDescription>
            Saved to the crontab and picked up straight away, or after running
            jobs finish.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          {!job && !initial && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="template">Start from a task</Label>
              <SelectField
                id="template"
                defaultValue=""
                onChange={(event) =>
                  setValue('command', event.target.value, {
                    shouldValidate: formState.isSubmitted,
                  })
                }
              >
                <option value="">Own command</option>
                {TASK_TEMPLATES.map(({ label, command }) => (
                  <option key={label} value={command}>
                    {label}
                  </option>
                ))}
              </SelectField>
            </div>
          )}
          {TEXT_FIELDS.map(({ name, label, placeholder, Field }) => (
            <div key={name} className="space-y-2">
              {name === 'schedule' && (
                <SchedulePicker
                  schedule={schedule}
                  onChange={(next) =>
                    setValue('schedule', next, {
                      shouldValidate: formState.isSubmitted,
                    })
                  }
                />
              )}
              <Label htmlFor={name}>{label}</Label>
              <Field
                id={name}
                placeholder={placeholder}
                aria-invalid={Boolean(formState.errors[name])}
                autoComplete="off"
                {...register(name)}
              />
              {formState.errors[name] && (
                <p className="text-destructive text-sm">
                  {formState.errors[name]?.message}
                </p>
              )}
              {name === 'schedule' && schedule && (
                <p className="text-muted-foreground text-xs">
                  {describeSchedule(schedule) ?? 'Custom schedule'}
                  {upcoming && ` — next (${zone}): ${upcoming}`}
                </p>
              )}
            </div>
          ))}
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Variables</legend>
            <p className="text-muted-foreground text-xs">
              Given to this job only. Stored in its command as plain text.
            </p>
            {variables.fields.map(({ id }, position) => (
              <div key={id} className="space-y-1">
                <div className="flex gap-2">
                  <Input
                    aria-label="Variable name"
                    aria-invalid={Boolean(variableErrors?.[position]?.name)}
                    placeholder="NAME"
                    autoComplete="off"
                    className="w-2/5 font-mono"
                    {...register(`variables.${position}.name`)}
                  />
                  <Input
                    aria-label="Variable value"
                    aria-invalid={Boolean(variableErrors?.[position]?.value)}
                    placeholder="value"
                    autoComplete="off"
                    className="font-mono"
                    {...register(`variables.${position}.value`)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Remove variable"
                    title="Remove variable"
                    onClick={() => variables.remove(position)}
                  >
                    <Trash2 />
                  </Button>
                </div>
                {variableErrors?.[position] && (
                  <p className="text-destructive text-sm">
                    {variableErrors[position].name?.message ??
                      variableErrors[position].value?.message}
                  </p>
                )}
              </div>
            ))}
            {variableErrors?.root && (
              <p className="text-destructive text-sm">
                {variableErrors.root.message}
              </p>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => variables.append({ name: '', value: '' })}
            >
              <Plus /> Add variable
            </Button>
          </fieldset>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" {...register('paused')} />
            Paused
          </label>
          {error && <Problem title="Not saved" detail={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
