import type { Locator, Page } from "@playwright/test";

export class LoginPage {
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly passwordToggle: Locator;
  readonly submitButton: Locator;
  readonly forgotPasswordLink: Locator;
  readonly signupLink: Locator;
  readonly errorAlert: Locator;
  readonly googleButton: Locator;
  readonly googleIcon: Locator;
  readonly authMethodDivider: Locator;
  readonly googleErrorAlert: Locator;

  constructor(private readonly page: Page) {
    this.emailInput = page.getByLabel("Correo electrónico");
    // Exact: the show/hide button's name also contains "contraseña".
    this.passwordInput = page.getByLabel("Contraseña", { exact: true });
    // Matches both states: "Mostrar contraseña" and "Ocultar contraseña".
    this.passwordToggle = page.getByRole("button", { name: /(mostrar|ocultar) contraseña/i });
    this.submitButton = page.getByRole("button", { name: "Ingresar", exact: true });
    this.forgotPasswordLink = page.getByRole("link", { name: "¿Olvidaste tu contraseña?" });
    this.signupLink = page.getByRole("link", { name: "Crear cuenta", exact: true });
    // The form-level banner only: per-field errors are alerts too, but their
    // ids end in "-error"; Next's empty route announcer lives outside <main>.
    this.errorAlert = page.locator('main form [role="alert"]:not([id$="-error"])');
    this.googleButton = page.getByRole("button", { name: "Continuar con Google" });
    this.googleIcon = this.googleButton.locator("svg");
    this.authMethodDivider = page.locator('div[aria-hidden="true"]').filter({ hasText: /^o$/ });
    this.googleErrorAlert = page
      .getByRole("alert")
      .filter({ hasText: "No pudimos conectar con el servicio de acceso" });
  }

  async goto(): Promise<void> {
    await this.page.goto("/login");
  }

  // Fills and submits the form. On success the form pushes to "/inicio".
  async logIn(credentials: { email: string; password: string }): Promise<void> {
    await this.emailInput.fill(credentials.email);
    await this.passwordInput.fill(credentials.password);
    await this.submitButton.click();
  }
}
