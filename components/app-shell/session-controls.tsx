"use client";

import LogoutButton from "@/components/auth/logout-button";
import { Button } from "@/components/ui/button";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

type SessionControlsProps = {
  userName: string;
  userEmail: string;
  className?: string;
};

function ProfileControl({ userName, userEmail }: Pick<SessionControlsProps, "userName" | "userEmail">) {
  const profileId = useId();
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!profileOpen) return;

    function handleOutside(event: PointerEvent) {
      if (event.target instanceof Node && !profileRef.current?.contains(event.target)) {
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

  return (
    <div ref={profileRef} className="relative">
      <Button variant="ghost" size="sm" ref={profileButtonRef} type="button" aria-label="Mi perfil"
        aria-expanded={profileOpen} aria-controls={profileOpen ? profileId : undefined} title="Mi perfil"
        onClick={() => setProfileOpen((previous) => !previous)}
        className="inline-flex size-11! min-h-11! min-w-11! shrink-0 items-center justify-center rounded-xl p-0! text-fg-muted transition-colors hover:bg-surface-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
          strokeLinecap="round" strokeLinejoin="round" className="size-5">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
        </svg>
      </Button>

      {profileOpen && (
        <section id={profileId} aria-label="Mi perfil"
          className="absolute right-0 top-full z-40 mt-2 w-[min(16rem,calc(100vw-2rem))] rounded-xl border border-border-default bg-surface p-4 shadow-lg">
          <h2 className="mb-2 border-b border-border-default pb-2 text-sm font-semibold text-fg">Mi perfil</h2>
          <dl className="min-w-0 text-sm">
            {userName && <><dt className="sr-only">Nombre</dt><dd className="break-words font-semibold text-fg">{userName}</dd></>}
            {userEmail && <><dt className="sr-only">Correo</dt><dd className="break-all text-fg-muted">{userEmail}</dd></>}
          </dl>
        </section>
      )}
    </div>
  );
}

export function SessionControls({ userName, userEmail, className = "" }: SessionControlsProps) {
  const pathname = usePathname();
  return (
    <div className={`shrink-0 items-center gap-1 ${className}`}>
      <ProfileControl key={pathname} userName={userName} userEmail={userEmail} />
      <LogoutButton iconOnly />
    </div>
  );
}
