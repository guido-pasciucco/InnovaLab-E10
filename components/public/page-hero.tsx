import Link from "next/link";
import type { ComponentType } from "react";

import { ArrowRightIcon, SparklesIcon, type IconProps } from "@/components/home/icons";
import {
  heroActions,
  heroEyebrow,
  heroGrid,
  heroLead,
  heroSection,
  heroTitle,
  panel,
  primaryButton,
  secondaryButton,
} from "@/components/home/styles";

type PageHeroProps = {
  eyebrow: string;
  title: string;
  highlight: string;
  description: string;
  ctaHref: string;
  ctaLabel: string;
  anchorLabel: string;
  anchorHref: string;
  stats: readonly { value: string; label?: string }[];
  icon: ComponentType<IconProps>;
};

export function PageHero({
  eyebrow,
  title,
  highlight,
  description,
  ctaHref,
  ctaLabel,
  anchorLabel,
  anchorHref,
  stats,
  icon: Icon,
}: PageHeroProps) {
  return (
    <section aria-labelledby="page-hero-title" className={heroSection}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 top-10 h-80 w-80 rounded-full bg-canvas/60 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 bottom-0 h-72 w-72 rounded-full bg-action-tonal/70 blur-3xl"
      />

      <div className={heroGrid}>
        <div>
          <p className={heroEyebrow}>
            <SparklesIcon className="h-3.5 w-3.5" />
            {eyebrow}
          </p>

          <h1 id="page-hero-title" className={heroTitle}>
            {title} <span className="mt-2 block text-link">{highlight}</span>
          </h1>

          <p className={heroLead}>{description}</p>

          <div className={heroActions}>
            <Link href={ctaHref} className={primaryButton}>
              {ctaLabel}
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
            <a href={anchorHref} className={secondaryButton}>
              {anchorLabel}
            </a>
          </div>
        </div>

        <div className={`${panel} p-6 sm:p-7`}>
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-action-tonal text-link">
            <Icon className="h-6 w-6" />
          </span>
          <dl className="mt-6 space-y-5">
            {stats.map((stat) => (
              <div key={stat.value} className="border-b border-border-default pb-4 last:border-0 last:pb-0">
                <dt className="text-sm font-semibold text-fg">{stat.value}</dt>
                {stat.label ? <dd className="mt-1 text-xs leading-5 text-fg-muted">{stat.label}</dd> : null}
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
