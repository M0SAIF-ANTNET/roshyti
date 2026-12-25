'use client';

import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { PatientTabBar } from '@/components/layout/patient-tab-bar';
import { HeroSearch } from '@/components/marketing/hero-search';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';

/** Three moves, one line each. The page explains itself in a glance. */
const STEPS = ['landing.v2.step1', 'landing.v2.step2', 'landing.v2.step3'] as const;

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

      <main id="main" data-landing="v2">
        {/* ------------------------------------------------ the one screen that matters */}
        <section className="border-b border-border">
          <div className="shell pb-12 pt-10 md:pb-16 md:pt-16">
            <div className="mx-auto grid max-w-[68rem] gap-10 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-center lg:gap-16">
            <div className="max-w-[42rem]">
              <p className="text-[12px] font-medium text-primary">{t('landing.v2.eyebrow')}</p>

              <h1 className="mt-3 text-[2.1rem] font-semibold leading-[1.24] tracking-[-0.01em] text-foreground md:mt-4 md:text-[3.2rem] md:leading-[1.12]">
                {t('landing.v2.title')}
              </h1>

              <p className="mt-3 max-w-[34rem] text-[14.5px] leading-[1.85] text-muted-foreground md:mt-4 md:text-[16.5px]">
                {t('landing.v2.subtitle')}
              </p>

              {/* The field is the page's single next step: most people arrive
                  with one medicine in mind. */}
              <HeroSearch />

              <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px]">
                <Link href="/register" className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline">
                  {t('landing.v2.rx')}
                  <Arrow className="size-3.5" aria-hidden />
                </Link>
                <Link href="/medicines" className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
                  {t('landing.v2.store')}
                </Link>
                {status !== 'authenticated' && (
                  <Link href="/login" className="text-muted-foreground hover:text-foreground">
                    {t('nav.login')}
                  </Link>
                )}
              </div>
            </div>

            {/* On a desk the steps sit beside the hero instead of below it, so the
                first screen is full without adding a word. */}
            <div className="hidden lg:block">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {t('landing.v2.stepsLabel')}
              </p>
              <ol className="mt-5 space-y-4">
                {STEPS.map((key, index) => (
                  <li key={key} className="flex items-start gap-3">
                    <span className="numeric mt-0.5 grid size-6 shrink-0 place-items-center rounded-pill bg-primary text-[11.5px] font-semibold text-primary-foreground">
                      {index + 1}
                    </span>
                    <span className="text-[14px] leading-[1.7] text-foreground">{t(key as DictKey)}</span>
                  </li>
                ))}
              </ol>
            </div>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ how it works, three lines */}
        <section id="how" className="border-b border-border lg:hidden">
          <div className="shell py-12 md:py-16">
            <div className="mx-auto max-w-[64rem]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {t('landing.v2.stepsLabel')}
            </p>
            <ol className="mt-6 grid gap-6 md:mt-8 md:grid-cols-3 md:gap-10">
              {STEPS.map((key, index) => (
                <li key={key} className="flex items-start gap-3">
                  <span className="numeric mt-0.5 grid size-6 shrink-0 place-items-center rounded-pill bg-primary text-[11.5px] font-semibold text-primary-foreground">
                    {index + 1}
                  </span>
                  <span className="text-[14.5px] leading-[1.7] text-foreground md:text-[15px]">{t(key as DictKey)}</span>
                </li>
              ))}
            </ol>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ what this is, said plainly */}
        <section id="prototype" className="bg-card">
          <div className="shell py-10 md:py-14">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-10">
              <div className="max-w-[46rem]">
                <p className="inline-flex items-center gap-2 rounded-pill bg-muted px-3 py-1 text-[11.5px] font-medium text-foreground">
                  <span className="size-1.5 rounded-pill bg-primary" aria-hidden />
                  {t('landing.v2.prototype')}
                </p>
                <p className="mt-3 text-[13.5px] leading-[1.85] text-muted-foreground">{t('landing.v2.prototypeLine')}</p>
              </div>
              <Link
                href="/medicines"
                className="inline-flex h-10 shrink-0 items-center gap-2 self-start rounded-pill border border-[var(--c-line-strong)] px-4 text-[13px] font-medium text-foreground transition-colors hover:border-primary hover:text-primary md:self-auto"
              >
                {t('landing.v2.storeCta')}
                <Arrow className="size-3.5" aria-hidden />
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
