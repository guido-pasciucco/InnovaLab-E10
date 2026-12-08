export const container = "mx-auto w-full max-w-7xl px-6 lg:px-8";

/* Shared rhythm for every public landing: home and product pages. */
export const section = "py-16 sm:py-20";
export const sectionAlt = `border-y border-border-default bg-surface ${section}`;
export const sectionDivider = `border-t border-border-default bg-surface ${section}`;

/* Cards and panels keep one radius, border and shadow scale across pages. */
export const card = "rounded-2xl border border-border-default bg-surface-tint";
export const cardSurface = "rounded-2xl border border-border-default bg-surface";
export const cardPadded = `${card} p-6`;
export const panel =
  "rounded-[26px] border border-border-default bg-surface shadow-2xl shadow-brand-tile/20";

export const heroSection = "relative overflow-hidden";
export const heroGrid = `${container} relative grid gap-10 pb-16 pt-14 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:pb-24 lg:pt-20`;
export const heroEyebrow =
  "inline-flex items-center gap-2 rounded-full border border-border-default bg-action-tonal px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-link";
export const heroTitle =
  "mt-5 max-w-3xl text-[2rem] font-semibold leading-[1.08] tracking-[-0.035em] text-fg sm:text-[2.55rem] lg:text-[2.9rem]";
export const heroLead =
  "mt-5 max-w-xl text-base leading-6 text-fg-muted sm:text-[1.0625rem] sm:leading-7";
export const heroActions = "mt-8 flex flex-col gap-3 sm:flex-row";

export const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

export const primaryButton = `${buttonBase} min-h-12 bg-action-primary px-5 py-3 text-sm text-on-action-primary shadow-lg shadow-action-primary/20 hover:bg-action-primary-hover`;

export const primaryButtonSmall = `${buttonBase} min-h-11 bg-action-primary px-4 py-2.5 text-sm text-on-action-primary shadow-lg shadow-action-primary/20 hover:bg-action-primary-hover`;

export const secondaryButton = `${buttonBase} min-h-12 border border-border-default bg-surface/70 px-5 py-3 text-sm text-fg hover:border-border-control hover:bg-surface`;

export const secondaryButtonOnDark =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-surface/35 px-5 py-3 text-sm font-semibold text-on-action-primary transition-colors hover:border-surface/60 hover:bg-surface/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface";

export const eyebrow =
  "text-xs font-bold uppercase tracking-[0.18em] text-link";

export const sectionTitle =
  "mt-3 text-3xl font-semibold tracking-[-0.025em] text-fg sm:text-4xl";

export const sectionLead = "mt-4 text-base leading-7 text-fg-muted";
