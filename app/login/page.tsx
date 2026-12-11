import { linkErrorMessage } from "@/app/reset-password/link-error";
import { safeNextPath } from "@/lib/safe-next-path";
import { AuthHeroPanel } from "@/components/auth/auth-hero-panel";
import { AuthPageShell } from "@/components/auth/auth-page-shell";
import GoogleSignInButton, { AuthMethodDivider } from "@/components/auth/google-sign-in-button";

import LoginForm from "./login-form";

const BENEFITS = ["Costo unitario", "Precio sugerido", "Punto de equilibrio"];

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// /auth/confirm and /auth/callback send users back here with `?error=<code>` when the signup
// confirmation link could not be exchanged for a session.
export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const linkError = linkErrorMessage(params.error);
  // Where to continue after signing in (e.g. back to public supplier registration).
  // Sanitized so it can only point inside the app.
  const next = safeNextPath(typeof params.next === "string" ? params.next : null, "/inicio");

  return (
    <AuthPageShell
      showHomeLink
      hero={
        <AuthHeroPanel
          title="Conocé el costo real de lo que vendés"
          description="Calculá costos, precio sugerido y punto de equilibrio con un recorrido guiado."
          benefits={BENEFITS}
          benefitsLabel="Beneficios de la calculadora"
          footnote="Herramienta de apoyo. No reemplaza asesoramiento contable o impositivo."
        />
      }
      title="Iniciar sesión"
      subtitle="Ingresá para guardar y retomar tus cálculos."
    >
      {linkError && (
        <p role="alert" className="mb-4 rounded-md bg-danger-subtle p-3 text-center text-sm text-danger">
          {linkError}
        </p>
      )}
      <LoginForm next={next} />
      <AuthMethodDivider />
      <GoogleSignInButton next={next} />
    </AuthPageShell>
  );
}
