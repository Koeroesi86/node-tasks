import type { ComponentProps } from 'react';
import { Textarea } from './components/ui/textarea';

/**
 * Wraps a long command over several lines. It stays a single line in the file,
 * so Enter saves the form instead of adding a line break.
 */
export const CommandInput = (props: ComponentProps<typeof Textarea>) => (
  <Textarea
    className="min-h-9 resize-y font-mono break-all"
    spellCheck={false}
    onKeyDown={(event) => {
      if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }}
    {...props}
  />
);
