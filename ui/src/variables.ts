import {
  crontabEnv,
  parseCrontab,
  serializeCrontab,
  type CrontabEntry,
} from '../../src/server/crontab';

export interface Variable {
  name: string;
  value: string;
}

export const NAME = /^[A-Za-z_]\w*$/;

const nameOf = (entry: CrontabEntry) => Object.keys(crontabEnv([entry]))[0];

export const readVariables = (content: string): Variable[] =>
  Object.entries(crontabEnv(parseCrontab(content).entries)).map(
    ([name, value]) => ({ name, value })
  );

/** Quoted when needed; supercronic crashes on a variable with nothing after = */
const format = ({ name, value }: Variable) =>
  value === '' || /^\s|\s$|^["']/.test(value)
    ? `${name}="${value}"`
    : `${name}=${value}`;

const check = (variables: Variable[]) => {
  variables.forEach(({ name, value }) => {
    if (!NAME.test(name))
      throw new Error(`"${name}" is not a valid variable name`);
    if (/[\r\n]/.test(value)) throw new Error(`${name} must be a single line`);
  });
  if (new Set(variables.map(({ name }) => name)).size !== variables.length)
    throw new Error('Each variable can only be set once');
};

/**
 * Sets the file's variables. Lines that keep their value are left as written,
 * and new variables go above the first job.
 */
export const writeVariables = (content: string, variables: Variable[]) => {
  check(variables);
  const crontab = parseCrontab(content);
  const previous = crontabEnv(crontab.entries);
  const wanted = new Map(variables.map((item) => [item.name, item]));

  const kept = crontab.entries.reduce<CrontabEntry[]>((entries, entry) => {
    const name = entry.type === 'text' ? nameOf(entry) : undefined;
    if (name === undefined) return entries.concat(entry);
    const next = wanted.get(name);
    if (!next) return entries;
    return entries.concat(
      next.value === previous[name]
        ? entry
        : { type: 'text', line: format(next) }
    );
  }, []);

  const added = variables
    .filter(({ name }) => previous[name] === undefined)
    .map((item): CrontabEntry => ({ type: 'text', line: format(item) }));
  if (!added.length) return serializeCrontab({ ...crontab, entries: kept });

  const firstJob = kept.findIndex(({ type }) => type === 'job');
  const position = firstJob < 0 ? kept.length : firstJob;
  return serializeCrontab({
    entries: [...kept.slice(0, position), ...added, ...kept.slice(position)],
    finalNewline: true,
  });
};
