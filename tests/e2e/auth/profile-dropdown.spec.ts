import { expect, test } from "../fixtures";

// QA-377-12: el desplegable de perfil permanecía abierto al navegar entre
// secciones porque AppSidebar persiste entre rutas y `profileOpen` sólo
// cambiaba por segundo clic, clic exterior o Escape. La corrección monta
// `ProfileControl` con `key={pathname}`, que lo remonta (y lo cierra) en
// cada cambio de ruta.
//
// La navegación se valida por TECLADO e HISTORIAL: un clic de ratón
// dispararía además el cierre por clic exterior (pointerdown) y enmascararía
// el defecto original. Escape y clic exterior se cubren aparte para
// comprobar que la corrección no los rompió. Sin force:true y sin tocar el
// estado del componente.
const VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
] as const;

for (const viewport of VIEWPORTS) {
  test(`el desplegable de perfil se cierra al navegar (${viewport.width}x${viewport.height})`, async ({
    authedPage,
  }) => {
    await authedPage.setViewportSize(viewport);

    const profileButton = authedPage.getByRole("button", {
      name: "Mi perfil",
    });
    const dropdown = authedPage.getByRole("region", { name: "Mi perfil" });
    const nav = authedPage.getByRole("navigation", { name: "Principal" });

    // --- Apertura del perfil ---
    await authedPage.goto("/supplies");
    await profileButton.click();
    await expect(dropdown).toBeVisible();
    await expect(profileButton).toHaveAttribute("aria-expanded", "true");

    // --- Navegación con el perfil abierto, por teclado ---
    // El foco queda en el botón de perfil: Tab salta al botón de sesión y
    // Tab al primer enlace del sidebar (Inicio).
    await authedPage.keyboard.press("Tab");
    await authedPage.keyboard.press("Tab");
    await expect(nav.getByRole("link", { name: "Inicio" })).toBeFocused();
    await authedPage.keyboard.press("Enter");

    // Cambio de ruta: el desplegable se cierra solo, sin reapertura.
    await expect(authedPage).toHaveURL(/\/inicio$/);
    await expect(dropdown).toHaveCount(0);
    await expect(profileButton).toHaveAttribute("aria-expanded", "false");

    // --- Historial: regreso a la ruta original sin reapertura ---
    await profileButton.click();
    await expect(dropdown).toBeVisible();
    await authedPage.goBack();
    await expect(authedPage).toHaveURL(/\/supplies$/);
    // Sólo tras asentarse la página se reconfirma que sigue cerrado.
    await expect(
      authedPage.getByRole("heading", { level: 1 }),
    ).toBeVisible();
    await expect(dropdown).toHaveCount(0);
    await expect(profileButton).toHaveAttribute("aria-expanded", "false");

    // --- Cierre conservado mediante Escape ---
    await profileButton.click();
    await expect(dropdown).toBeVisible();
    await authedPage.keyboard.press("Escape");
    await expect(dropdown).toHaveCount(0);
    await expect(profileButton).toBeFocused();

    // --- Cierre conservado mediante clic exterior ---
    // Esquina vacía del shell (padding del sidebar), sin enlaces ni
    // superposiciones en ninguno de los viewports.
    await profileButton.click();
    await expect(dropdown).toBeVisible();
    await authedPage.mouse.click(5, 5);
    await expect(dropdown).toHaveCount(0);
  });
}
