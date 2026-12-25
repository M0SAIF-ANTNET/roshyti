'use client';

import Link from 'next/link';
import { ArrowLeft, ArrowRight, Minus, Plus, ShieldCheck } from 'lucide-react';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { PatientTabBar } from '@/components/layout/patient-tab-bar';
import { HeroArt, HeroArtMobile } from '@/components/marketing/hero-art';
import { HeroSearch } from '@/components/marketing/hero-search';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';

const STEPS = [
  ['landing.steps.oneTitle', 'landing.steps.oneBody'],
  ['landing.steps.twoTitle', 'landing.steps.twoBody'],
  ['landing.steps.threeTitle', 'landing.steps.threeBody'],
] as const;

const FAQ = [1, 2, 4, 6] as const;

/** The three plans, described by the trade-off each one makes. No figures:
 *  the numbers belong to a real request, not to a marketing panel. */
const PLANS = [
  { kind: 'optimization.planKind.LOWEST_COST', body: 'landing.planStrip.costBody', tag: 'landing.planStrip.tagCheapest' },
  { kind: 'optimization.planKind.FASTEST', body: 'landing.planStrip.fastBody', tag: 'landing.planStrip.tagFastest' },
  { kind: 'optimization.planKind.MINIMUM_PHARMACIES', body: 'landing.planStrip.fewestBody', tag: 'landing.planStrip.tagFewest' },
] as const;

export default function LandingPage() {
  const { t, isRtl } = useI18n();
  const { status, role } = useAuth();
  // A stranger on the marketing page has no orders and no basket, so the app's
  // tab bar stays away until there is an account behind it.
  const showTabBar = status === 'authenticated' && role === 'PATIENT';
  const Arrow = isRtl ? ArrowLeft : ArrowRight;

  return (
    <div className={`flex min-h-dvh flex-col ${showTabBar ? 'pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0' : ''}`}>
      <SiteHeader />

      <main id="main">
        {/* ------------------------------------------------ hero */}
        <section className="on-dark relative isolate overflow-hidden">
          {/* The plate: one full-height drawing, mirrored in RTL so the story
              always sits opposite the words. */}
          <div className="plate-mirror pointer-events-none absolute inset-0 hidden lg:block" aria-hidden="true">
            <HeroArt />
          </div>
          <div className="scrim-start pointer-events-none absolute inset-0 hidden lg:block" aria-hidden="true" />

          <div className="shell relative z-10 flex flex-col justify-center py-12 md:py-16 lg:min-h-[calc(100svh-60px)] lg:py-20">
            <div className="max-w-[36rem]">
              <p className="eyebrow">{t('landing.hero.eyebrow')}</p>
              <h1 className="display mt-4 text-paper">{t('landing.hero.title')}</h1>
              <p className="lede mt-5 max-w-[32rem] text-paper/70">{t('landing.hero.subtitle')}</p>

              {/* Most people arrive with one medicine in mind, so the field is
                  the first thing they can act on. The prescription path stays
                  beside it for anyone who came with a paper. */}
              <HeroSearch />

              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
                <Link
                  href="/register"
                  className="group inline-flex h-12 items-center gap-2 rounded-pill border border-paper/25 px-6 text-[14.5px] text-paper/85 transition-colors hover:border-paper/45 hover:text-paper"
                >
                  {t('landing.hero.ctaPrescription')}
                  <Arrow className="size-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5" aria-hidden />
                </Link>
                <p className="flex items-start gap-2 text-[12px] leading-relaxed text-paper/45">
                  <ShieldCheck className="mt-[3px] size-3.5 shrink-0 text-mint-500" aria-hidden />
                  {t('landing.hero.note')}
                </p>
              </div>
            </div>
          </div>

          {/* Below lg the plate is its own block: the drawing is recomposed for
              a narrow stage instead of being cropped. */}
          <div className="relative aspect-[420/700] w-full lg:hidden">
            <HeroArtMobile />
          </div>
        </section>

        {/* ------------------------------------------------ the plans */}
        <section id="plans" className="on-dark band border-t border-border">
          <div className="shell">
            <div className="max-w-[34rem]">
              <p className="eyebrow">{t('landing.planStrip.label')}</p>
              <h2 className="title-1 mt-4 text-paper">{t('landing.planStrip.title')}</h2>
            </div>

            <div className="mt-9 overflow-hidden rounded-lg bg-paper text-ink-900">
              <div className="grid divide-y divide-[var(--c-line)] md:grid-cols-3 md:divide-x md:divide-y-0">
                {PLANS.map((plan, index) => (
                  <div key={plan.kind} className="flex flex-col gap-4 p-6 md:p-7">
                    <div className="flex items-center justify-between gap-3">
                      <span className="numeric text-[11px] font-medium text-ink-500">{String(index + 1).padStart(2, '0')}</span>
                      <span className="rounded-pill border border-[var(--c-line-strong)] px-2.5 py-1 text-[10px] font-medium text-ink-600">
                        {t(plan.tag as DictKey)}
                      </span>
                    </div>
                    <h3 className="text-[15px] font-semibold leading-snug">{t(plan.kind)}</h3>
                    <p className="text-[13px] leading-relaxed text-ink-600">{t(plan.body as DictKey)}</p>
                  </div>
                ))}
              </div>
              <p className="border-t border-[var(--c-line)] px-6 py-3.5 text-[11.5px] leading-relaxed text-ink-600 md:px-7">
                {t('landing.planStrip.tagNote')}
              </p>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ steps */}
        <section id="how" className="band border-b border-border">
          <div className="shell">
            <div className="max-w-[34rem]">
              <p className="eyebrow">{t('landing.steps.label')}</p>
              <h2 className="title-1 mt-4">{t('landing.steps.title')}</h2>
              <p className="lede mt-3 text-[15px]">{t('landing.steps.subtitle')}</p>
            </div>

            <ol className="mt-10 grid gap-x-12 gap-y-8 border-t border-border pt-8 sm:grid-cols-3">
              {STEPS.map(([title, body], index) => (
                <li key={title}>
                  <span className="numeric text-[12px] font-medium text-muted-foreground">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <h3 className="title-3 mt-2">{t(title)}</h3>
                  <p className="mt-2 max-w-[40ch] text-[14px] leading-relaxed text-muted-foreground">{t(body)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ------------------------------------------------ faq */}
        <section id="faq" className="band bg-card">
          <div className="shell grid gap-8 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:gap-20">
            <div>
              <p className="eyebrow">{t('landing.faq.label')}</p>
              <h2 className="title-1 mt-4">{t('landing.faq.title')}</h2>
            </div>

            <div className="border-t border-border">
              {FAQ.map((index) => (
                <details key={index} className="group border-b border-border">
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-5 text-[15px] font-medium [&::-webkit-details-marker]:hidden">
                    <span>{t(`landing.faq.q${index}` as DictKey)}</span>
                    <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-pill border border-border text-muted-foreground transition-colors group-open:border-primary group-open:text-primary">
                      <Plus className="size-3.5 group-open:hidden" aria-hidden />
                      <Minus className="hidden size-3.5 group-open:block" aria-hidden />
                    </span>
                  </summary>
                  <p className="max-w-[60ch] pb-6 pe-10 text-[14px] leading-relaxed text-muted-foreground">
                    {t(`landing.faq.a${index}` as DictKey)}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ cta */}
        <section className="on-dark band">
          <div className="shell">
            <div className="flex flex-col items-start justify-between gap-8 border-t border-border pt-14 md:flex-row md:items-end">
              <div className="max-w-[30rem]">
                <h2 className="title-1 text-paper">{t('landing.cta.title')}</h2>
                <p className="mt-4 text-[14px] leading-relaxed text-paper/60">{t('landing.cta.body')}</p>
              </div>
              <Link
                href="/register"
                className="inline-flex h-11 shrink-0 items-center gap-2 rounded-pill bg-action px-6 text-[14px] font-medium text-action-foreground transition-colors hover:bg-action-hover"
              >
                {t('landing.cta.button')}
                <Arrow className="size-4" aria-hidden />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
      {showTabBar && <PatientTabBar />}
    </div>
  );
}
