import Link from "next/link";

import { NumoraLogo } from "@/components/brand/numora-logo";

type BrandMarkProps = {
  tone?: "dark" | "light";
  compactOnMobile?: boolean;
};

export function BrandMark({ tone = "dark", compactOnMobile = false }: BrandMarkProps) {
  const logoVariant = tone === "light" ? "dark" : "light";
  const size = compactOnMobile
    ? "h-11 w-[clamp(6rem,32vw,9rem)] sm:h-14 sm:w-60 lg:h-16 lg:w-64"
    : "h-12 w-56 sm:h-14 sm:w-60 lg:h-16 lg:w-64";

  return (
    <Link
      href="/"
      aria-label="Numora, ir al inicio"
      className={`inline-flex shrink-0 items-center overflow-hidden rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus ${size}`}
    >
      <NumoraLogo variant={logoVariant} />
    </Link>
  );
}
