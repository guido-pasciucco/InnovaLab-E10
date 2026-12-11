import { Calculator, Gavel, History, Home, MessageSquareText, Package, Scale, ShoppingBasket, Tags, Truck, Wallet, type LucideIcon } from "lucide-react";

// App navigation: the navbar switches between sections and the sidebar
// lists the pages of the current section.

export type NavItem = { href: string; label: string; icon: LucideIcon };
export type NavSection = { id: string; label: string; href: string; items: readonly NavItem[] };

export type NavSectionsOptions = {
  chatDatosEnabled: boolean;
  // Computed on the server from the Argentina month. The fallback keeps the
  // tab meaningful if a caller renders the sections without that value.
  currentMonthLabel?: string;
};

export const NAV_SECTIONS: readonly NavSection[] = [
  {
    id: "catalogo",
    label: "Este mes",
    href: "/inicio",
    items: [
      { href: "/inicio", label: "Inicio", icon: Home },
      { href: "/supplies", label: "Insumos", icon: ShoppingBasket },
      { href: "/products", label: "Productos", icon: Package },
      { href: "/period-costs", label: "Gastos del período", icon: Wallet },
      { href: "/total-costs", label: "Costo total", icon: Calculator },
      { href: "/precios", label: "Precios", icon: Tags },
      { href: "/equilibrio", label: "Punto de Equilibrio", icon: Scale },
      { href: "/versiones", label: "Versiones", icon: History },
    ],
  },
  {
    id: "licitaciones",
    label: "Licitaciones",
    href: "/licitaciones",
    items: [
      { href: "/licitaciones", label: "Licitaciones", icon: Gavel },
      { href: "/proveedores", label: "Proveedores", icon: Truck },
    ],
  },
];

// Cross-section shortcuts shown in the sidebar no matter which section is
// active. They are filtered against the current section so a page never
// appears twice in the same menu.
export const SIDEBAR_SHORTCUTS: readonly NavItem[] = [
  { href: "/licitaciones", label: "Licitaciones", icon: Gavel },
];

export function sidebarShortcuts(
  section: NavSection,
  shortcuts: readonly NavItem[] = SIDEBAR_SHORTCUTS,
): readonly NavItem[] {
  return shortcuts.filter(
    (shortcut) => !section.items.some((item) => item.href === shortcut.href),
  );
}

// Only listed when CHAT_DATOS_ENABLED is on (see navSections).
export const CHAT_DATOS_SECTION: NavSection = {
  id: "chat-datos",
  label: "Chateá con tus datos",
  href: "/chat-datos",
  items: [{ href: "/chat-datos", label: "Chat con tus datos", icon: MessageSquareText }],
};

// The sections the navbar lists. The chat tab only exists while its feature
// flag is on, so a switched-off deploy shows no trace of it. The month label
// arrives from the server: the browser clock must never decide the tab text.
export function navSections({
  chatDatosEnabled,
  currentMonthLabel,
}: NavSectionsOptions): readonly NavSection[] {
  const sections = currentMonthLabel
    ? NAV_SECTIONS.map((section, index) =>
        index === 0 ? { ...section, label: currentMonthLabel } : section,
      )
    : NAV_SECTIONS;
  return chatDatosEnabled ? [...sections, CHAT_DATOS_SECTION] : sections;
}

// One active/inactive style for the navbar and the sidebar, so both express
// the current page the same way (alongside aria-current="page").
export function navLinkClassName(active: boolean): string {
  return `min-h-10 rounded-xl text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
    active
      ? "bg-brand-green-50 text-brand-green-700"
      : "text-fg-muted hover:bg-brand-green-50 hover:text-brand-green-700"
  }`;
}

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

// The section a path belongs to; the first one by default.
export function sectionFromPathname(
  pathname: string,
  sections: readonly NavSection[] = NAV_SECTIONS,
): NavSection {
  return sections.find((section) => section.items.some((item) => isActivePath(pathname, item.href))) ?? sections[0];
}
