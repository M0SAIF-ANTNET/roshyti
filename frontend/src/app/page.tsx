'use client';

import Link from 'next/link';
import { ArrowLeft, ArrowRight, Minus, Plus, ShieldCheck } from 'lucide-react';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { HeroArt, HeroArtMobile } from '@/components/marketing/hero-art';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';

const STEPS = [
  ['landing.steps.oneTitle', 'landing.steps.oneBody'],
  ['landing.steps.twoTitle', 'landing.steps.twoBody'],
  ['landing.steps.threeTitle', 'landing.steps.threeBody'],
  ['landing.steps.fourTitle', 'landing.steps.fourBody'],
] as const;

const BENEFITS = [
  ['landing.benefits.priceTitle', 'landing.benefits.priceBody'],
  ['landing.benefits.stockTitle', 'landing.benefits.stockBody'],
  ['landing.benefits.splitTitle', 'landing.benefits.splitBody'],
  ['landing.benefits.trackTitle', 'landing.benefits.trackBody'],
] as const;

const MATCHING = [
  ['landing.matching.oneTitle', 'landing.matching.oneBody'],
  ['landing.matching.twoTitle', 'landing.matching.twoBody'],
  ['landing.matching.threeTitle', 'landing.matching.threeBody'],
] as const;

const FAQ = [1, 2, 3, 4, 5, 6] as const;

/** The three plans, described by the trade-off each one makes. No figures:
 *  the numbers belong to a real request, not to a marketing panel. */
const PLANS = [
  { kind: 'optimization.planKind.LOWEST_COST', body: 'landing.planStrip.costBody', tag: 'landing.planStrip.tagCheapest' },
  { kind: 'optimization.planKind.FASTEST', body: 'landing.planStrip.fastBody', tag: 'landing.planStrip.tagFastest' },
  { kind: 'optimization.planKind.MINIMUM_PHARMACIES', body: 'landing.planStrip.fewestBody', tag: 'landing.planStrip.tagFewest' },
] as const;

export default function LandingPage() {
  const { t, isRtl } = useI18n();
  const Arrow = isRtl ? ArrowLeft : ArrowRight;

  return (
    <div className="flex min-h-dvh flex-col">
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

          <div className="shell relative z-10 flex flex-col justify-center py-14 md:py-20 lg:min-h-[calc(100svh-60px)] lg:py-24">
            <div className="max-w-[34rem]">
              <p className="eyebrow">{t('landing.hero.eyebrow')}</p>
              <h1 className="display mt-5 text-paper">{t('landing.hero.title')}</h1>
              <p className="lede mt-6 max-w-[32rem] text-paper/70">{t('landing.hero.subtitle')}</p>

              <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-3">
                {/* Most people arrive with one medicine in mind, so search is the
                    front door and wears the filled button. The prescription path is
                    still one tap away and keeps its own weight for anyone who came
                    for it. */}
                <Link
                  href="/medicines"
                  className="group inline-flex h-11 items-center gap-2 rounded-pill bg-action px-6 text-[14px] font-medium text-action-foreground transition-colors hover:bg-action-hover"
                >
                  {t('landing.hero.ctaSearch')}
                  <Arrow className="size-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5" aria-hidden />
                </Link>
                <Link
                  href="/register"
                  className="inline-flex h-11 items-center gap-2 rounded-pill border border-paper/25 px-5 text-[14px] text-paper/85 transition-colors hover:border-paper/45 hover:text-paper"
                >
                  {t('landing.hero.ctaPrescription')}
                </Link>
              </div>

              <p className="mt-8 flex max-w-[30rem] items-start gap-2 text-[12px] leading-relaxed text-paper/45">
                <ShieldCheck className="mt-[3px] size-3.5 shrink-0 text-mint-500" aria-hidden />
                {t('landing.hero.note')}
              </p>
            </div>
          </div>

          {/* Below lg the plate is its own block: the drawing is recomposed for
              a narrow stage instead of being cropped. */}
          <div className="relative aspect-[420/700] w-full lg:hidden">
            <HeroArtMobile />
          </div>
        </section>

        {/* ------------------------------------------------ steps */}
        <section id="how" className="band border-b border-border">
          <div className="shell grid gap-12 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:gap-20">
            <div className="lg:sticky lg:top-24 lg:self-start">
              <p className="eyebrow">{t('landing.steps.label')}</p>
              <h2 className="title-1 mt-4">{t('landing.steps.title')}</h2>
              <p className="lede mt-4 text-[15px]">{t('landing.steps.subtitle')}</p>
            </div>

            <ol className="border-t border-border">
              {STEPS.map(([title, body], index) => (
                <li key={title} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-5 border-b border-border py-7 sm:grid-cols-[3.5rem_minmax(0,1fr)] sm:gap-x-8 sm:py-9">
                  <span className="numeric pt-1 text-[13px] font-medium text-muted-foreground">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div>
                    <h3 className="title-3">{t(title)}</h3>
                    <p className="mt-2 max-w-[52ch] text-[14px] leading-relaxed text-muted-foreground">{t(body)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ------------------------------------------------ the plans */}
        <section id="plans" className="on-dark band">
          <div className="shell">
            <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
              <div className="max-w-[34rem]">
                <p className="eyebrow">{t('landing.planStrip.label')}</p>
                <h2 className="title-1 mt-4 text-paper">{t('landing.planStrip.title')}</h2>
              </div>
              <p className="max-w-[24rem] text-[13px] leading-relaxed text-paper/55">{t('landing.planStrip.body')}</p>
            </div>

            <div className="mt-10 overflow-hidden rounded-lg bg-paper text-ink-900">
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

        {/* ------------------------------------------------ benefits */}
        <section className="band border-b border-border">
          <div className="shell">
            <div className="max-w-[36rem]">
              <p className="eyebrow">{t('landing.benefits.label')}</p>
              <h2 className="title-1 mt-4">{t('landing.benefits.title')}</h2>
              <p className="lede mt-4 text-[15px]">{t('landing.benefits.subtitle')}</p>
            </div>

            <div className="mt-12 grid gap-x-16 gap-y-10 sm:grid-cols-2">
              {BENEFITS.map(([title, body], index) => (
                <div key={title} className="border-t border-border pt-5">
                  <span className="numeric text-[11px] font-medium text-muted-foreground">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <h3 className="title-3 mt-2">{t(title)}</h3>
                  <p className="mt-2 max-w-[44ch] text-[14px] leading-relaxed text-muted-foreground">{t(body)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ network */}
        <section id="network" className="band">
          <div className="shell grid gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-20">
            <div>
              <p className="eyebrow">{t('landing.matching.label')}</p>
              <h2 className="title-1 mt-4">{t('landing.matching.title')}</h2>
              <p className="lede mt-4 max-w-[40rem] text-[15px]">{t('landing.matching.subtitle')}</p>

              <ol className="mt-10 max-w-[44rem] space-y-8">
                {MATCHING.map(([title, body], index) => (
                  <li key={title} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-4">
                    <span className="mt-1 grid size-7 place-items-center rounded-pill border border-border text-[11px] font-medium text-muted-foreground">
                      {index + 1}
                    </span>
                    <div>
                      <h3 className="title-3">{t(title)}</h3>
                      <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">{t(body)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <aside className="self-start rounded-lg border border-border bg-card p-6">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                {t('landing.matching.disclaimerTitle')}
              </p>
              <p className="mt-3 text-[13px] leading-relaxed text-foreground/80">{t('landing.matching.disclaimer')}</p>
              <div className="mt-5 flex items-center gap-2 rounded-md bg-info-soft px-3 py-2 text-[12px] text-info">
                <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
                {t('misc.medicalDisclaimer')}
              </div>
            </aside>
          </div>
        </section>

        {/* ------------------------------------------------ faq */}
        <section id="faq" className="band border-t border-border bg-card">
          <div className="shell grid gap-10 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:gap-20">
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
    </div>
  );
}
