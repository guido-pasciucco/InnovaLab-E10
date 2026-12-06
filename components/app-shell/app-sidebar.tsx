"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import LogoutButton from "@/components/auth/logout-button";
import { NumoraLogo } from "@/components/brand/numora-logo";

import { isActivePath, navSections, sectionFromPathname } from "./nav-sections";

type AppSidebarProps = {
  userName: string;
  userEmail: string;
  businessName: string;
  chatDatosEnabled: boolean;
};

// Basic sidebar for the new flow (flow 1): the pages of the section chosen in
// the navbar. Placeholder until the UX/UI redesign defines the final
// navigation.
export function AppSidebar({ userName, userEmail, businessName, chatDatosEnabled }: AppSidebarProps) {
  const pathname = usePathname();
  const profileId = useId();
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!profileOpen) return;

    function handleOutside(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !profileRef.current?.contains(event.target)
      ) {
        setProfileOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setProfileOpen(false);
      profileButtonRef.current?.focus();
    }

    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [profileOpen]);
  const section = sectionFromPathname(pathname, navSections({ chatDatosEnabled }));

  return (
    <aside className="flex w-full min-w-0 shrink-0 flex-col gap-5 border-b border-border-default bg-surface p-3.5 print:hidden md:fixed md:inset-y-0 md:left-0 md:h-screen md:w-56 md:border-r md:border-b-0">
      <div className="min-w-0">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <Link
            href="/inicio"
            aria-label="Numora, ir al inicio"
            className="block h-8 w-36 min-w-0 overflow-hidden md:w-24"
          >
            <NumoraLogo variant="light" />
          </Link>

          <div className="flex shrink-0 items-center gap-1">
            <div ref={profileRef} className="relative">
              <Button variant="ghost" size="sm"
                ref={profileButtonRef}
                type="button"
                aria-label="Mi perfil"
                aria-expanded={profileOpen}
                aria-controls={profileOpen ? profileId : undefined}
                title="Mi perfil"
                onClick={() => setProfileOpen((previous) => !previous)}
                className="inline-flex size-11! min-h-11! min-w-11! p-0! shrink-0 items-center justify-center rounded-xl text-fg-muted transition-colors hover:bg-surface-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-5"
                >
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
                </svg>
              </Button>

              {profileOpen && (
                <section
                  id={profileId}
                  aria-label="Mi perfil"
                  className="absolute -right-12 top-full z-40 mt-2 w-[min(16rem,calc(100vw-2rem))] rounded-xl border border-border-default bg-surface p-4 shadow-lg md:left-0 md:right-auto"
                >
                  <h2 className="mb-2 border-b border-border-default pb-2 text-sm font-semibold text-fg">
                    Mi perfil
                  </h2>
                  <dl className="min-w-0 text-sm">
                    {userName && (
                      <>
                        <dt className="sr-only">Nombre</dt>
                        <dd className="break-words font-semibold text-fg">{userName}</dd>
                      </>
                    )}
                    {userEmail && (
                      <>
                        <dt className="sr-only">Correo</dt>
                        <dd className="break-all text-fg-muted">{userEmail}</dd>
                      </>
                    )}
                  </dl>
                </section>
              )}
            </div>

            <LogoutButton iconOnly />
          </div>
        </div>

        {businessName && <p className="mt-1 truncate text-sm text-fg-muted">{businessName}</p>}
      </div>

      <nav aria-label="Principal">
        <ul className="flex max-w-full gap-1.5 overflow-x-auto md:flex-col md:overflow-visible">
          {section.items.map(({ href, label, icon: Icon }) => {
            const active = isActivePath(pathname, href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-10 items-center gap-2.5 whitespace-nowrap rounded-xl px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                    active
                      ? "bg-brand-green-50 text-brand-green-700"
                      : "text-fg-muted hover:bg-brand-green-50 hover:text-brand-green-700"
                  }`}
                >
                  <Icon aria-hidden="true" className="size-[18px]" />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>


    </aside>
  );
}
