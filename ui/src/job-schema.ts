import { z } from 'zod';
import { NAME } from './variables';

// The content security policy forbids eval, which zod would otherwise probe for.
z.config({ jitless: true });

const singleLine = z
  .string()
  .trim()
  .regex(/^[^\r\n]*$/, 'Must be a single line');

const variable = z.object({
  name: z.string().trim().regex(NAME, 'Not a valid variable name'),
  value: z.string().regex(/^[^\r\n]*$/, 'Must be a single line'),
});

const variables = z
  .array(variable)
  .refine(
    (items) => new Set(items.map(({ name }) => name)).size === items.length,
    'Each variable can only be set once'
  );

export const jobSchema = z.object({
  name: singleLine,
  schedule: singleLine.min(1, 'A schedule is required'),
  command: singleLine.min(1, 'A command is required'),
  paused: z.boolean(),
  variables,
});
