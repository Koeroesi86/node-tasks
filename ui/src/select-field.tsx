import type { ComponentProps } from 'react';
import { cn } from 'cn';

/** The browser's own select: it works well with a keyboard and on phones. */
export const SelectField = ({
  className,
  ...props
}: ComponentProps<'select'>) => (
  <select
    className={cn(
      'border-input bg-background h-9 rounded-md border px-2 text-sm shadow-xs',
      'focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]',
      className
    )}
    {...props}
  />
);
