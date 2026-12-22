'use client';

import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Buttons come in exactly three weights of emphasis, plus destructive and link.
 * The primary action is the ink pill (mint on dark surfaces); brand green is
 * reserved for links and marks so the page keeps a single focal point.
 */
const buttonVariants = cva(
  [
    'relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap',
    'font-medium transition-[background-color,border-color,color,box-shadow] duration-150 ease-out',
    'disabled:pointer-events-none disabled:opacity-45',
    '[&_svg]:size-4 [&_svg]:shrink-0',
  ].join(' '),
  {
    variants: {
      variant: {
        default: 'rounded-pill bg-action text-action-foreground hover:bg-action-hover',
        secondary: 'rounded-pill bg-primary text-primary-foreground hover:bg-primary/90',
        outline:
          'rounded-pill border border-input bg-transparent text-foreground hover:border-foreground/35 hover:bg-accent',
        ghost: 'rounded-pill text-foreground/80 hover:bg-accent hover:text-foreground',
        subtle: 'rounded-pill bg-muted text-foreground hover:bg-accent',
        destructive: 'rounded-pill bg-destructive text-destructive-foreground hover:bg-destructive/90',
        link: 'rounded-xs text-primary underline-offset-4 hover:underline',
        info: 'rounded-pill bg-info text-info-foreground hover:bg-info/90',
      },
      size: {
        default: 'h-10 px-5 text-[13.5px]',
        sm: 'h-8 px-3.5 text-[12.5px]',
        lg: 'h-11 px-6 text-[14px]',
        icon: 'size-9 rounded-pill',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, disabled, children, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {loading ? (
          <>
            <Loader2 className="animate-spin" aria-hidden />
            <span className="sr-only">loading</span>
            {children}
          </>
        ) : (
          children
        )}
      </Comp>
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
