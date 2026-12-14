import { expect, test } from "../fixtures";

type MockDictationEngine = {
  onresult: ((event: { results: ArrayLike<{ 0?: { transcript?: string } }> }) => void) | null;
  onend: (() => void) | null;
};

declare global {
  interface Window {
    __chatDatosMockDictation?: MockDictationEngine;
  }
}

const EXAMPLE_QUESTIONS = [
  "¿Cuántos productos tengo cargados?",
  "¿Qué insumos son los más caros?",
  "¿Cuáles son mis gastos del negocio?",
  "¿Qué información de mi negocio puedes consultar?",
  "¿Qué datos de mis licitaciones y órdenes de compra puedes consultar?",
  "¿Qué recetas y presentaciones tengo cargadas?",
];

test("el chat muestra preguntas y compositor dentro del primer viewport móvil", async ({
  authedPage,
}) => {
  await authedPage.setViewportSize({ width: 390, height: 844 });
  await authedPage.goto("/chat-datos");

  const composer = authedPage.getByRole("textbox", { name: "Tu pregunta" });
  await expect(composer).toBeVisible();

  for (const question of EXAMPLE_QUESTIONS) {
    const example = authedPage.getByRole("button", { name: question, exact: true });
    await expect(example).toBeVisible();
    const exampleBox = await example.boundingBox();
    expect(exampleBox).not.toBeNull();
    expect(exampleBox!.y + exampleBox!.height).toBeLessThanOrEqual(844);
  }

  const composerBox = await composer.boundingBox();
  expect(composerBox).not.toBeNull();
  expect(composerBox!.y + composerBox!.height).toBeLessThanOrEqual(844);

  // When enabled, Mora remains available on mobile.
  const moraLauncher = authedPage.locator("[data-mora-launcher]");
  if (await moraLauncher.count()) await expect(moraLauncher).toBeVisible();
});

test("Mora no invade el chat en tablet y sigue disponible en escritorio", async ({
  authedPage,
}) => {
  for (const viewport of [
    { width: 1024, height: 768 },
    { width: 1440, height: 900 },
  ]) {
    await authedPage.setViewportSize(viewport);
    await authedPage.goto("/chat-datos");

    const composer = authedPage.getByRole("textbox", { name: "Tu pregunta" });
    await expect(composer).toBeVisible();
    const geometry = await authedPage.locator("main[data-chat-datos-page]").evaluate((main) => {
      const form = main.querySelector("form");
      const style = getComputedStyle(main);
      return {
        contentWidth: main.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
        composerWidth: form?.getBoundingClientRect().width ?? 0,
        pageWidth: document.documentElement.scrollWidth,
      };
    });
    expect(Math.abs(geometry.contentWidth - geometry.composerWidth)).toBeLessThanOrEqual(1);
    expect(geometry.pageWidth).toBeLessThanOrEqual(viewport.width);

    const helpWidget = authedPage.locator("[data-help-widget]");
    if (await helpWidget.count()) {
      if (viewport.width <= 1120) await expect(helpWidget).toBeVisible();
      else await expect(helpWidget).toBeVisible();
    }
  }
});

test("la conversación usa el scroll de la página y conserva el compositor visible", async ({
  authedPage,
}) => {
  await authedPage.setViewportSize({ width: 390, height: 844 });
  await authedPage.addInitScript(() => {
    const messages = Array.from({ length: 12 }, (_, index) => [
      {
        id: `user-${index}`,
        role: "user",
        parts: [{ type: "text", text: `Pregunta de prueba ${index}: ¿qué datos puedo consultar?` }],
      },
      {
        id: `assistant-${index}`,
        role: "assistant",
        parts: [{ type: "text", text: `Respuesta de prueba ${index}. `.repeat(12) }],
      },
    ]).flat();

    window.sessionStorage.setItem("chat-datos.session", JSON.stringify(messages));
  });
  await authedPage.goto("/chat-datos");

  const history = authedPage.getByRole("log", { name: "Conversación" });
  await expect(history.getByText("Pregunta de prueba 11: ¿qué datos puedo consultar?")).toBeVisible();

  const scrollState = await history.evaluate((element) => ({
    overflowY: getComputedStyle(element).overflowY,
    pageHeight: document.documentElement.scrollHeight,
    viewportHeight: document.documentElement.clientHeight,
  }));
  expect(scrollState.overflowY).toBe("visible");
  expect(scrollState.pageHeight).toBeGreaterThan(scrollState.viewportHeight);

  const sendButton = authedPage.getByRole("button", { name: "Enviar" });
  const sendBox = await sendButton.boundingBox();
  expect(sendBox).not.toBeNull();
  expect(sendBox!.y + sendBox!.height).toBeLessThanOrEqual(844);

  const newConversation = authedPage.getByRole("button", { name: "Nueva conversación" });
  const newConversationBox = await newConversation.boundingBox();
  expect(newConversationBox).not.toBeNull();
  const moraLauncher = authedPage.locator("[data-mora-launcher]");
  if (await moraLauncher.count()) {
    const moraBox = await moraLauncher.boundingBox();
    expect(moraBox).not.toBeNull();
    expect(newConversationBox!.x + newConversationBox!.width).toBeLessThan(moraBox!.x);

    const micBox = await authedPage.getByRole("button", { name: "Hablar" }).boundingBox();
    if (micBox) {
      const overlapsMic = moraBox!.x < micBox.x + micBox.width &&
        moraBox!.x + moraBox!.width > micBox.x &&
        moraBox!.y < micBox.y + micBox.height &&
        moraBox!.y + moraBox!.height > micBox.y;
      expect(overlapsMic).toBe(false);
    }
    const overlapsSend = moraBox!.x < sendBox!.x + sendBox!.width &&
      moraBox!.x + moraBox!.width > sendBox!.x &&
      moraBox!.y < sendBox!.y + sendBox!.height &&
      moraBox!.y + moraBox!.height > sendBox!.y;
    expect(overlapsSend).toBe(false);
  }
});

test("el textarea crece con texto escrito y dictado", async ({ authedPage }) => {
  await authedPage.setViewportSize({ width: 390, height: 844 });
  await authedPage.addInitScript(() => {
    class MockSpeechRecognition {
      lang = "";
      continuous = false;
      interimResults = false;
      onresult: MockDictationEngine["onresult"] = null;
      onend: MockDictationEngine["onend"] = null;
      onerror: ((event: { error: string }) => void) | null = null;

      start() {
        window.__chatDatosMockDictation = this;
      }

      stop() {}
    }

    Object.defineProperty(window, "SpeechRecognition", {
      configurable: true,
      value: MockSpeechRecognition,
    });
  });
  await authedPage.goto("/chat-datos");

  const textarea = authedPage.getByRole("textbox", { name: "Tu pregunta" });
  const sendButton = authedPage.getByRole("button", { name: "Enviar" });
  await expect(sendButton).toBeDisabled();

  const typedText = "Quiero consultar los productos, recetas y presentaciones de mi negocio. ".repeat(8);
  await textarea.fill(typedText);
  await expect(sendButton).toBeEnabled();
  const typedHeight = await textarea.evaluate((element) => element.getBoundingClientRect().height);
  expect(typedHeight).toBeGreaterThan(120);

  await textarea.fill("");
  await authedPage.getByRole("button", { name: "Hablar" }).click();
  const dictatedText = "Consulta los datos de mis productos, recetas y presentaciones. ".repeat(10);
  await authedPage.evaluate((transcript) => {
    const engine = window.__chatDatosMockDictation;
    engine?.onresult?.({ results: [{ 0: { transcript } }] });
    engine?.onend?.();
  }, dictatedText);

  await expect(textarea).toHaveValue(dictatedText.trim());
  const dictatedMetrics = await textarea.evaluate((element) => ({
    height: element.getBoundingClientRect().height,
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
  }));
  expect(dictatedMetrics.height).toBeGreaterThan(160);
  expect(dictatedMetrics.scrollHeight - dictatedMetrics.clientHeight).toBeLessThanOrEqual(2);
  await expect(sendButton).toBeEnabled();
});
