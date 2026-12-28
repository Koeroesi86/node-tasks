import { z } from 'zod';

// The content security policy forbids eval, which zod would otherwise probe for.
z.config({ jitless: true });

const singleLine = z
  .string()
  .trim()
  .regex(/^[^\r\n]*$/, 'Must be a single line');

export const jobSchema = z.object({
  name: singleLine,
  schedule: singleLine.min(1, 'A schedule is required'),
  command: singleLine.min(1, 'A command is required'),
  paused: z.boolean(),
});
