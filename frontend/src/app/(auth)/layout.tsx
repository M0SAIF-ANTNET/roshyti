'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Logo } from '@/components/layout/logo';
import { LocaleToggle } from '@/components/layout/locale-toggle';
import { cn } from '@/lib/utils';

/**
 * Auth shell: the product's one drawing on the ink side, the form on paper.
 * The pharmacy application is the only form wide enough to need two columns,
 * so the frame widens for it and stays a single quiet column everywhere else.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const wide = pathname === '/register/pharmacy';

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <aside className="on-dark relative hidden flex-col justify-between overflow-hidden p-10 lg:order-2 lg:flex">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[74%]">
          <AuthPlate />
        </div>
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[34%] bg-gradient-to-t from-ink-950 via-ink-950/85 to-transparent"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <Logo inverse />
        </div>

        <div className="relative z-10 max-w-[22rem] pb-1">
          <p className="text-[15px] font-medium leading-relaxed text-paper">من الروشتة للدواء، من غير ما تلف على الصيدليات.</p>
          <p className="mt-3 text-[12.5px] leading-relaxed text-paper/50">
            ثلاث خطط شراء، أسعار من مخزون الصيدليات نفسه، ومتابعة كاملة للطلب.
          </p>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col bg-background lg:order-1">
        <div className="flex h-[60px] items-center justify-between border-b border-border px-5 lg:border-b-0">
          <div className="lg:hidden">
            <Logo />
          </div>
          <div className="ms-auto">
            <LocaleToggle />
          </div>
        </div>

        <div className="flex flex-1 items-start justify-center px-5 py-10 sm:px-8 lg:items-center">
          <div className={cn('w-full', wide ? 'max-w-[40rem]' : 'max-w-[25rem]')}>{children}</div>
        </div>

        <div className="px-5 pb-6 text-center text-[12px] text-muted-foreground">
          <Link href="/" className="link-quiet">
            <span aria-hidden className="me-1 inline-block rtl:rotate-180">←</span>
            الرئيسية
          </Link>
        </div>
      </div>
    </div>
  );
}

/**
 * The panel's own composition: a tall crop of the network, drawn to the panel's
 * proportions so nothing important is cut. The sheet lives on the other side,
 * inside the form.
 */
function AuthPlate() {
  /* Drawn for a 420x525 stage: the same 0.8 aspect as the panel, so the plate
     fills it without cropping the plan card. */
  const nodes = [
    [74, 214, 0.78, 0.4],
    [176, 178, 0.95, 1.5],
    [286, 220, 0.74, 2.6],
    [124, 288, 0.64, 1.1],
    [246, 292, 0.68, 2.2],
    [210, 244, 0.9, 0.2],
  ] as const;

  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox="0 0 420 525"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
      role="presentation"
    >
      <defs>
        <linearGradient id="auth-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0a1a16" />
          <stop offset="55%" stopColor="#0b1f1a" />
          <stop offset="100%" stopColor="#0e2a22" />
        </linearGradient>
        <linearGradient id="auth-horizon" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#2fd6a3" stopOpacity="0" />
          <stop offset="40%" stopColor="#2fd6a3" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#2fd6a3" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="420" height="525" fill="url(#auth-sky)" />
      <ellipse cx="110" cy="60" rx="220" ry="70" fill="#123a30" opacity="0.26" />
      <ellipse cx="330" cy="130" rx="190" ry="60" fill="#123a30" opacity="0.2" />
      <rect x="16" y="150" width="388" height="1" fill="url(#auth-horizon)" />

      <g stroke="#2fd6a3" strokeWidth="1" fill="none" opacity="0.4">
        {nodes.map(([x, y], index) => (
          <path
            key={index}
            d={`M${x} ${y} C ${x} ${y + 26}, ${210 + (x - 210) * 0.28} 386, 210 402`}
            className="rx-draw"
            style={{ ['--dash' as string]: '320', animationDelay: `${0.3 + index * 0.12}s` }}
          />
        ))}
      </g>

      {nodes.map(([x, y, scale, delay], index) => (
        <g key={index} transform={`translate(${x} ${y}) scale(${scale})`}>
          <circle r="24" fill="#2fd6a3" opacity="0.06" />
          <g className="rx-pulse" style={{ animationDelay: `${delay}s` }}>
            <rect x="-7" y="-7" width="14" height="14" rx="4" fill="#0a1a16" stroke="#2fd6a3" strokeWidth="1.4" />
            <path d="M-3.4 0h6.8M0 -3.4v6.8" stroke="#2fd6a3" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        </g>
      ))}

      <rect x="0" y="470" width="420" height="55" fill="url(#auth-sky)" opacity="0.5" />

      <g transform="translate(210 436)">
        <ellipse cx="0" cy="26" rx="84" ry="18" fill="#06110d" opacity="0.7" />
        <rect x="-96" y="-46" width="192" height="92" rx="9" fill="#f6f1e6" />
        <g stroke="#0a1a16" strokeWidth="2" strokeLinecap="round" opacity="0.55">
          <path d="M-74 -24h56" />
          <path d="M-74 -10h34" />
          <path d="M-74 14h44" />
        </g>
        <path d="M-74 2h74" stroke="#ded5c2" strokeWidth="1" />
        <g transform="translate(50 -14)">
          <circle r="13" fill="#17a99b" />
          <path d="M-5.5 0l4 4 7.5 -8.5" stroke="#0a1a16" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </g>
    </svg>
  );
}
