'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Minus, Plus } from 'lucide-react';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { PatientTabBar } from '@/components/layout/patient-tab-bar';
import { HeroSearch } from '@/components/marketing/hero-search';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';

/** The three moves, each with one line under it. */
const STEPS = [
  ['landing.steps.oneTitle', 'landing.steps.oneBody'],
  ['landing.steps.twoTitle', 'landing.steps.twoBody'],
  ['landing.steps.threeTitle', 'landing.steps.threeBody'],
] as const;

/** What a patient actually gets: three promises, one line each. */
const GETS = [
  ['landing.v2.get1', 'landing.v2.get1b'],
  ['landing.v2.get2', 'landing.v2.get2b'],
  ['landing.v2.get3', 'landing.v2.get3b'],
] as const;

const FAQ = [
  ['landing.v2.faq1q', 'landing.v2.faq1a'],
  ['landing.v2.faq3q', 'landing.v2.faq3a'],
  ['landing.v2.faq4q', 'landing.v2.faq4a'],
  ['landing.v2.faq5q', 'landing.v2.faq5a'],
  ['landing.v2.faq6q', 'landing.v2.faq6a'],
  ['landing.v2.faq7q', 'landing.v2.faq7a'],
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

      <main id="main" data-landing="v3">
        {/* ------------------------------------------------ the one screen that matters */}
        <section className="border-b border-border">
          <div className="shell pb-10 pt-10 md:pb-14 md:pt-16">
            <div className="mx-auto grid max-w-[68rem] gap-10 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-center lg:gap-14">
            <div className="min-w-0 max-w-[40rem]">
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

            {/* The product itself, framed. Nothing drawn, nothing borrowed. */}
            <figure className="hidden min-w-0 lg:block">
              <div className="overflow-hidden rounded-xl bg-card shadow-lg ring-1 ring-black/5">
                <Image
                  src="/shots/medicine-390.png"
                  alt={t('landing.v2.shotMedicine')}
                  width={780}
                  height={1400}
                  className="h-[27rem] w-full object-cover object-top"
                  priority
                />
              </div>
              <figcaption className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">
                {t('landing.v2.shotMedicineCap')}
              </figcaption>
            </figure>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ how it works */}
        <section id="how" className="border-b border-border">
          <div className="shell py-12 md:py-16">
            <div className="mx-auto max-w-[64rem]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {t('landing.v2.stepsLabel')}
              </p>
              <ol className="mt-6 grid gap-8 md:mt-8 md:grid-cols-3 md:gap-10">
                {STEPS.map(([title, body], index) => (
                  <li key={title}>
                    <span className="numeric grid size-7 place-items-center rounded-pill bg-primary text-[12px] font-semibold text-primary-foreground">
                      {index + 1}
                    </span>
                    <h2 className="mt-3 text-[15.5px] font-semibold text-foreground">{t(title)}</h2>
                    <p className="mt-1.5 text-[13.5px] leading-[1.8] text-muted-foreground">{t(body)}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ what you get */}
        <section id="get" className="border-b border-border">
          <div className="shell py-12 md:py-16">
            <div className="mx-auto max-w-[64rem]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {t('landing.v2.getLabel')}
              </p>
              <ul className="mt-6 divide-y divide-border border-t border-border">
                {GETS.map(([title, body]) => (
                  <li key={title} className="grid gap-1 py-4 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] md:items-baseline md:gap-8">
                    <h2 className="text-[14.5px] font-semibold text-foreground">{t(title)}</h2>
                    <p className="text-[13.5px] leading-[1.8] text-muted-foreground">{t(body)}</p>
                  </li>
                ))}
              </ul>

              <figure className="mt-9">
                <div className="mx-auto max-w-[19rem] overflow-hidden rounded-xl bg-card shadow-lg ring-1 ring-black/5 md:hidden">
                  <Image
                    src="/shots/plan-compare-390.png"
                    alt={t('landing.v2.shotPlans')}
                    width={780}
                    height={1280}
                    className="w-full"
                  />
                </div>
                <div className="hidden overflow-hidden rounded-lg bg-card shadow-sm ring-1 ring-black/5 md:block">
                  <Image
                    src="/shots/plan-compare-1440.png"
                    alt={t('landing.v2.shotPlans')}
                    width={1020}
                    height={422}
                    className="w-full"
                  />
                </div>
                <figcaption className="mx-auto mt-3 max-w-[46rem] text-center text-[11.5px] leading-relaxed text-muted-foreground">
                  {t('landing.v2.shotPlansCap')}
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ the two other sides */}
        <section className="border-b border-border">
          <div className="shell py-12 md:py-16">
            <div className="mx-auto grid max-w-[64rem] gap-10 md:grid-cols-2 md:gap-16">
              <div id="pharmacies">
                <h2 className="text-[15.5px] font-semibold text-foreground">{t('landing.v2.pharmTitle')}</h2>
                <p className="mt-1.5 text-[13.5px] leading-[1.8] text-muted-foreground">{t('landing.v2.pharmLine')}</p>
                <Link
                  href="/register/pharmacy"
                  className="mt-4 inline-flex h-10 items-center gap-2 rounded-pill border border-[var(--c-line-strong)] px-4 text-[13px] font-medium text-foreground transition-colors hover:border-primary hover:text-primary"
                >
                  {t('landing.v2.pharmCta')}
                  <Arrow className="size-3.5" aria-hidden />
                </Link>
              </div>
              <div id="couriers">
                <h2 className="text-[15.5px] font-semibold text-foreground">{t('landing.v2.courierTitle')}</h2>
                <p className="mt-1.5 text-[13.5px] leading-[1.8] text-muted-foreground">{t('landing.v2.courierLine')}</p>
                <Link
                  href="/register/courier"
                  className="mt-4 inline-flex h-10 items-center gap-2 rounded-pill border border-[var(--c-line-strong)] px-4 text-[13px] font-medium text-foreground transition-colors hover:border-primary hover:text-primary"
                >
                  {t('landing.v2.courierCta')}
                  <Arrow className="size-3.5" aria-hidden />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ two questions */}
        <section id="faq" className="border-b border-border">
          <div className="shell py-12 md:py-16">
            <div className="mx-auto max-w-[44rem]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {t('landing.v2.faqLabel')}
              </p>
              <div className="mt-4 border-t border-border">
                {FAQ.map(([question, answer]) => (
                  <details key={question} className="group border-b border-border">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 text-[14.5px] font-medium text-foreground [&::-webkit-details-marker]:hidden">
                      <span>{t(question)}</span>
                      <span className="grid size-6 shrink-0 place-items-center rounded-pill text-muted-foreground group-open:text-primary">
                        <Plus className="size-4 group-open:hidden" aria-hidden />
                        <Minus className="hidden size-4 group-open:block" aria-hidden />
                      </span>
                    </summary>
                    <p className="pb-4 pe-10 text-[13.5px] leading-[1.8] text-muted-foreground">{t(answer)}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ one closing action */}
        <section>
          <div className="shell py-14 md:py-20">
            <div className="mx-auto flex max-w-[44rem] flex-col items-start gap-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[1.35rem] font-semibold leading-snug text-foreground md:text-[1.6rem]">
                {t('landing.v2.closeTitle')}
              </p>
              <Link
                href="/register"
                className="inline-flex h-11 shrink-0 items-center gap-2 rounded-pill bg-action px-6 text-[14px] font-medium text-action-foreground transition-colors hover:bg-action-hover"
              >
                {t('landing.v2.closeCta')}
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
