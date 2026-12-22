import Link from 'next/link';
import { cn } from '@/lib/utils';

/**
 * The mark: three prescription lines where the middle one resolves into a check.
 * A prescription that becomes a plan, in one stroke weight. Single colour so it
 * sits on paper and knocks out of the ink band unchanged.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn('shrink-0', className)}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M7.2 6.6H21.4" opacity="0.55" />
      <path d="M7.2 16.1 12.1 21 24.4 11.2" />
      <path d="M7.2 25.4H17.8" opacity="0.55" />
    </svg>
  );
}

/**
 * Lockup: mark + Arabic wordmark, Latin name underneath in small caps.
 * Arabic leads because the product does.
 */
export function Logo({
  className,
  href = '/',
  compact = false,
  inverse = false,
}: {
  className?: string;
  href?: string;
  compact?: boolean;
  inverse?: boolean;
}) {
  return (
    <Link
      href={href}
      aria-label="روشيتي - Roshyti"
      className={cn('group inline-flex items-center gap-2.5 rounded-sm', className)}
    >
      <LogoMark className={cn('size-[26px]', inverse ? 'text-mint-500' : 'text-primary')} />
      {!compact && (
        <span className="flex flex-col justify-center leading-none">
          <span
            className={cn(
              'text-[15px] font-semibold leading-none tracking-tight',
              inverse ? 'text-paper' : 'text-foreground',
            )}
          >
            روشيتي
          </span>
          <span
            className={cn(
              'mt-[5px] hidden text-[8.5px] font-medium uppercase leading-none tracking-[0.22em] sm:block',
              inverse ? 'text-paper/55' : 'text-muted-foreground',
            )}
          >
            Roshyti
          </span>
        </span>
      )}
    </Link>
  );
}
