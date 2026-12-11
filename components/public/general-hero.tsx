import Link from "next/link";

import { ArrowRightIcon, SparklesIcon } from "@/components/home/icons";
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

type GeneralHeroProps = {
  ctaHref: string;
};

export function GeneralHero({ ctaHref }: GeneralHeroProps) {
  return (
    <section aria-labelledby="general-hero-title" className={heroSection}>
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
            Herramientas gratuitas para emprendedores
          </p>

          <h1 id="general-hero-title" className={heroTitle}>
            Numora: costos, compras e IA{" "}
            <span className="mt-2 block text-link">para emprendedores.</span>
          </h1>

          <p className={heroLead}>
            Calculá el costo real de lo que vendés, comprá insumos con licitaciones y consultá tus
            datos con inteligencia artificial. Sin planillas ni fórmulas.
          </p>

          <div className={heroActions}>
            <Link href={ctaHref} className={primaryButton}>
              Empezar gratis
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
            <a href="#funcionalidades" className={secondaryButton}>
              Ver funcionalidades
            </a>
          </div>
        </div>

        <div className={`${panel} p-6 sm:p-7`}>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-link">
            Todo en un solo lugar
          </p>
          <ul className="mt-5 space-y-4">
            {[
              {
                title: "Calculadora de costos",
                body: "Tus productos, sus presentaciones y el equilibrio del negocio.",
              },
              {
                title: "Licitaciones de insumos",
                body: "Ofertas cerradas por rondas entre tus proveedores registrados.",
              },
              {
                title: "Asistente IA",
                body: "Preguntas en lenguaje natural sobre los datos de tu cuenta.",
              },
            ].map((item) => (
              <li key={item.title} className="flex items-start gap-3">
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-action-primary" />
                <div>
                  <p className="text-sm font-semibold text-fg">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-5 text-fg-muted">{item.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
