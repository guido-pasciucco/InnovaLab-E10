import { expect, test } from "../fixtures";

// QA362-02 / QA362-05 / QA362-06 / QA362-07 (respuesta simulada).
//
// El proveedor de IA real no está disponible en el entorno local, así que la
// respuesta de Mora se simula con `page.route`. Esto certifica el renderizado
// (denominación exacta, enlace interno fijo y protección contra enlaces
// arbitrarios), no la precisión de una respuesta real del modelo.
//
// Como en help-widget.spec.ts, el launcher sólo monta cuando el layout raíz
// resuelve una config completa de Bedrock; si Mora no existe el test se salta
// en lugar de fallar sobre un stack sin configurar.
const HELP_DISABLED = "help assistant is disabled without a Bedrock inference profile";

// Formato real observado en Bedrock (QA362-09 / QA-M01 y QA-M08): la
// denominación autorizada viene en negrita, no como texto plano.
const MOCKED_REPLY =
  "Para analizar tus datos propios podés usar **Chateá con tus datos**. " +
  "También podés abrir [este sitio](https://evil.example).";

test("Mora convierte Chateá con tus datos en un enlace interno seguro", async ({
  authedPage,
}) => {
  await authedPage.route("**/api/help", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/plain; charset=utf-8",
      body: MOCKED_REPLY,
    }),
  );

  await authedPage.goto("/inicio");
  const launcher = authedPage.getByRole("button", { name: "Abrir ayuda de Mora" });
  test.skip((await launcher.count()) === 0, HELP_DISABLED);
  await launcher.click();

  const panel = authedPage.getByRole("region", { name: /^Mora, asistente de Numora/ });
  const input = panel.getByRole("textbox", { name: "Pregunta para Mora" });
  await input.fill("¿Dónde veo mis datos?");
  await panel.getByRole("button", { name: "Enviar pregunta" }).click();

  // QA362-02 / QA362-09: denominación exacta enlazada a la ruta interna
  // fija, aunque venga en negrita como en la respuesta real de Bedrock.
  const link = panel.getByRole("link", { name: "Chateá con tus datos" });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", "/chat-datos");
  await expect(panel.locator('strong a[href="/chat-datos"]')).toBeVisible();

  // QA362-07: el enlace arbitrario generado por el modelo queda como texto.
  await expect(panel.getByText("[este sitio](https://evil.example)")).toBeVisible();
  await expect(panel.locator('a[href="https://evil.example"]')).toHaveCount(0);

  // QA362-06: el resto de la respuesta se conserva como texto legible.
  await expect(panel.getByText("Para analizar tus datos propios podés usar")).toBeVisible();
});
