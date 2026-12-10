import { expect, test } from "../fixtures";

// The launcher only mounts when the root layout resolves a complete Bedrock
// config. Playwright builds and starts the app with the env from `.env.test`
// (production `next start`), where no application inference-profile ARN or
// AWS credentials exist; `HELP_ENABLED=true` alone cannot turn the widget on,
// and `HELP_PREVIEW` needs NODE_ENV=development. Each test therefore skips
// itself when the launcher is absent instead of failing on an unconfigured
// stack. With a fully configured env, both flows run against the real UI.
const HELP_DISABLED = "help assistant is disabled without a Bedrock inference profile";

test("a signed-in user opens Mora and the greeting bubble disappears", async ({
  authedPage,
}) => {
  // Arrange
  await authedPage.goto("/inicio");
  const launcher = authedPage.getByRole("button", { name: "Abrir ayuda de Mora" });
  test.skip((await launcher.count()) === 0, HELP_DISABLED);

  const greeting = authedPage.getByRole("status").filter({ hasText: "¡Hola! Soy Mora 👋" });
  await launcher.hover();
  await expect(greeting).toBeVisible();

  // Act
  await launcher.click();

  // Assert
  const panel = authedPage.getByRole("region", { name: /^Mora, asistente de Numora/ });
  await expect(panel.getByRole("button", { name: "Cerrar Mora" })).toBeVisible();
  await expect(greeting).toHaveCount(0);
});

test("a signed-in user closes Mora and gets focus back on the launcher", async ({
  authedPage,
}) => {
  // Arrange
  await authedPage.goto("/inicio");
  const launcher = authedPage.getByRole("button", { name: "Abrir ayuda de Mora" });
  test.skip((await launcher.count()) === 0, HELP_DISABLED);
  await launcher.click();

  const panel = authedPage.getByRole("region", { name: /^Mora, asistente de Numora/ });
  const closeButton = panel.getByRole("button", { name: "Cerrar Mora" });
  await expect(closeButton).toBeVisible();

  // Act
  await closeButton.click();

  // Assert
  await expect(launcher).toBeFocused();
  await expect(launcher).toHaveAttribute("aria-label", "Abrir ayuda de Mora");
});

test("preview accepts typing without sending a help request", async ({ authedPage }) => {
  await authedPage.setViewportSize({ width: 390, height: 844 });
  let helpRequests = 0;
  await authedPage.route("**/api/help", async (route) => {
    helpRequests += 1;
    await route.abort();
  });

  await authedPage.goto("/inicio");
  const launcher = authedPage.getByRole("button", { name: "Abrir ayuda de Mora" });
  test.skip((await launcher.count()) === 0, HELP_DISABLED);
  await launcher.click();

  const panel = authedPage.getByRole("region", { name: /vista previa/i });
  test.skip((await panel.count()) === 0, "HELP_PREVIEW is not enabled");
  const input = panel.getByRole("textbox", { name: "Pregunta para Mora" });
  await expect(input).toBeEditable();
  await input.fill("Prueba de teclado Android");
  await input.press("Enter");

  await expect(input).toHaveValue("Prueba de teclado Android");
  await expect(panel.getByRole("button", { name: "Enviar pregunta" })).toBeDisabled();
  expect(helpRequests).toBe(0);
});
