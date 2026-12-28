/**
 * The scheduler has no variables per job, so a job's own variables are shell
 * assignments at the start of its command:
 *
 *     KEEP=30 node task.js
 *     export KEEP=30; node first.js && node second.js
 */
import type { Variable } from './variables';

export interface JobCommand {
  variables: Variable[];
  command: string;
}

/** Values the shell takes literally. Anything it would expand stays put. */
const PART = String.raw`'[^']*'|"[^"$\x60\\]*"|\\'|[\w./:,@%+=*?!^-]`;
const ASSIGNMENT = new RegExp(String.raw`^([A-Za-z_]\w*)=((?:${PART})*)[ \t]+`);
const LAST_EXPORTED = new RegExp(
  String.raw`^([A-Za-z_]\w*)=((?:${PART})*)[ \t]*;[ \t]*`
);
const EXPORT = /^export[ \t]+/;
const BARE = /^[\w./:,@%+=-]*$/;

/** A prefix only reaches a single command that does not use it itself. */
const isSimple = (command: string) => !/^[#<>]|[;&|()$\x60]/.test(command);

const unquote = (value: string) =>
  value.replace(
    /'([^']*)'|"([^"]*)"|\\(')/g,
    (match, single, double, escaped) => single ?? double ?? escaped
  );

const quote = (value: string) =>
  BARE.test(value) ? value : `'${value.replaceAll("'", String.raw`'\''`)}'`;

const readAssignments = (
  text: string,
  end: RegExp | undefined,
  variables: Variable[] = []
): JobCommand | undefined => {
  const last = end?.exec(text);
  const match = last ?? ASSIGNMENT.exec(text);
  if (!match) return end ? undefined : { variables, command: text };

  const [assignment, name = '', value = ''] = match;
  const read = variables.concat({ name, value: unquote(value) });
  const rest = text.slice(assignment.length);
  if (last) return { variables: read, command: rest };
  return readAssignments(rest, end, read);
};

export const splitCommand = (command: string): JobCommand => {
  const whole = { variables: [], command };
  if (EXPORT.test(command))
    return readAssignments(command.replace(EXPORT, ''), LAST_EXPORTED) ?? whole;

  const prefixed = readAssignments(command, undefined);
  return prefixed?.command && isSimple(prefixed.command) ? prefixed : whole;
};

/** Keeps `original` as written when nothing in it was changed. */
export const joinCommand = (fields: JobCommand, original?: string) => {
  const { variables, command } = fields;
  if (
    original !== undefined &&
    JSON.stringify(splitCommand(original)) === JSON.stringify(fields)
  )
    return original;
  if (!variables.length) return command;

  const assignments = variables
    .map(({ name, value }) => `${name}=${quote(value)}`)
    .join(' ');
  return isSimple(command)
    ? `${assignments} ${command}`
    : `export ${assignments}; ${command}`;
};
