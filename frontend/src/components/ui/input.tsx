import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Field shell: a hairline box that darkens on hover and takes the focus ring
 * from the global :focus-visible rule. Invalid state is a token change, not a
 * new component.
 */
const fieldBase = [
  'flex w-full rounded-md border border-input bg-card text-foreground',
  'placeholder:text-muted-foreground/80',
  'transition-colors duration-150 ease-out',
  'hover:border-foreground/25',
  'focus-visible:border-primary',
  'disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-70',
  'aria-[invalid=true]:border-destructive',
].join(' ');

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      ref={ref}
      className={cn(fieldBase, 'h-10 px-3 py-2 text-[14px] file:border-0 file:bg-transparent file:text-sm file:font-medium', className)}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

export { Input, fieldBase };
