import Link from "next/link";

import { AuthHeroPanel } from "@/components/auth/auth-hero-panel";
import { AuthPageShell } from "@/components/auth/auth-page-shell";
import GoogleSignInButton, { AuthMethodDivider } from "@/components/auth/google-sign-in-button";

import SignupForm from "./signup-form";

const BENEFITS = ["Valores productivos", "Historial de precios", "Planes para compartir"];

export default function SignupPage() {
  return (
    <AuthPageShell
      showHomeLink
      hero={
        <AuthHeroPanel
          title="Guardá tus cálculos y retomalos cuando quieras"
          description="Creá tu cuenta gratis para calcular tus costos, comprar insumos con licitaciones y consultar tus datos con IA."
          benefits={BENEFITS}
          benefitsLabel="Beneficios de crear una cuenta"
        />
      }
      title="Crear cuenta"
      subtitle="Es gratis y te lleva un minuto."
    >
      <SignupForm />
      <AuthMethodDivider />
      <GoogleSignInButton />
      <p className="mt-6 text-center text-sm text-fg-muted">
        ¿Sos proveedor?{" "}
        <Link href="/proveedores/registro" className="font-semibold text-link hover:underline">
          Registrate como proveedor
        </Link>
      </p>
    </AuthPageShell>
  );
}
