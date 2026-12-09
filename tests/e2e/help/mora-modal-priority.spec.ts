import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";

// QA-377-09: el contenedor fijo de Mora usa z-[70] y, antes de la corrección,
// CatalogModal usaba z-50 dentro del mismo stacking context. En viewport
// mobile el diálogo queda alineado abajo y el avatar de Mora lo tapaba:
// `document.elementFromPoint()` sobre el centro de Cancelar devolvía la
// imagen del launcher y los clics no llegaban al modal.
//
// El diálogo ahora se apila por encima de Mora (z-[80]). Como en
// help-widget.spec.ts, el launcher sólo monta cuando el layout raíz resuelve
// una config completa de Bedrock o el flag local de preview; si Mora no
// existe el test se salta en lugar de fallar sobre un stack sin configurar.
const HELP_DISABLED =
  "help assistant is disabled without a Bedrock inference profile";

// Reproduce la geometría mobile donde la interferencia era reproducible.
test.use({ viewport: { width: 390, height: 844 } });

// Hit-testing real de las acciones del modal, sin force:true y sin ocultar
// elementos. Cada botón se centra en el viewport (como haría un usuario con
// scroll) y "ok" significa que su punto central resuelve dentro del propio
// botón; cualquier otro elemento recibe el sufijo ":blocked-by:<origen>".
async function hitTestDialogActions(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const root = document.querySelector('[role="dialog"][aria-modal="true"]');
    if (!root) return ["dialog:missing"];

    return ["Guardar", "Cancelar"].map((label) => {
      const button = Array.from(root.querySelectorAll("button")).find(
        (candidate) => candidate.textContent?.trim() === label,
      );
      if (!button) return `${label}:missing`;

      button.scrollIntoView({ block: "center", inline: "nearest" });

      const rect = button.getBoundingClientRect();
      const hit = document.elementFromPoint(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
      );

      if (hit && (hit === button || button.contains(hit))) return `${label}:ok`;

      const source =
        hit instanceof Element
          ? `${hit.tagName.toLowerCase()}${
              hit.getAttribute("aria-label")
                ? `[${hit.getAttribute("aria-label")}]`
                : ""
            }`
          : String(hit);
      return `${label}:blocked-by:${source}`;
    });
  });
}

test("con Mora cerrado, Cancelar y Guardar del modal no son interceptados", async ({
  authedPage,
}) => {
  // Arrange
  await authedPage.goto("/supplies");
  const launcher = authedPage.getByRole("button", {
    name: "Abrir ayuda de Mora",
  });
  test.skip((await launcher.count()) === 0, HELP_DISABLED);

  const trigger = authedPage.getByRole("button", { name: "+ Nuevo" });
  await trigger.click();
  const dialog = authedPage.getByRole("dialog", { name: "Nuevo insumo" });
  await expect(dialog).toBeVisible();

  // Act/Assert: hit-testing sobre ambas acciones (defecto previo: el centro
  // de Cancelar devolvía el <img> del launcher de Mora).
  expect(await hitTestDialogActions(authedPage)).toEqual([
    "Guardar:ok",
    "Cancelar:ok",
  ]);

  // Clic real, sin force, sobre Cancelar: cierra el diálogo.
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(dialog).toHaveCount(0);

  // Escape sigue cerrando y restaura el foco al disparador.
  await trigger.click();
  await expect(dialog).toBeVisible();
  await authedPage.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();

  // Mora sigue funcionando después de cerrar el modal.
  await launcher.click();
  const panel = authedPage.getByRole("region", {
    name: /^Mora, asistente de Numora/,
  });
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Cerrar Mora" }).click();
  await expect(panel).toHaveCount(0);
  await expect(launcher).toBeFocused();
});

test("con Mora abierto, el modal se apila por encima del asistente", async ({
  authedPage,
}) => {
  // Arrange: Mora abierto antes de invocar el modal.
  await authedPage.goto("/supplies");
  const launcher = authedPage.getByRole("button", {
    name: "Abrir ayuda de Mora",
  });
  test.skip((await launcher.count()) === 0, HELP_DISABLED);

  await launcher.click();
  const panel = authedPage.getByRole("region", {
    name: /^Mora, asistente de Numora/,
  });
  await expect(panel).toBeVisible();

  // A 390x844 el panel abierto de Mora cubre el disparador "+ Nuevo"
  // (solapamiento propio del widget flotante, fuera de alcance de este
  // hallazgo), por lo que el modal se invoca por teclado: foco + Enter.
  const trigger = authedPage.getByRole("button", { name: "+ Nuevo" });
  await trigger.focus();
  await authedPage.keyboard.press("Enter");
  const dialog = authedPage.getByRole("dialog", { name: "Nuevo insumo" });
  await expect(dialog).toBeVisible();

  // Assert: el diálogo gana por encima de Mora (abierto) en hit-testing.
  expect(await hitTestDialogActions(authedPage)).toEqual([
    "Guardar:ok",
    "Cancelar:ok",
  ]);

  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(dialog).toHaveCount(0);

  // Mora permanece abierto y operable tras cerrar el modal.
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Cerrar Mora" }).click();
  await expect(panel).toHaveCount(0);
  await expect(launcher).toBeFocused();
});
