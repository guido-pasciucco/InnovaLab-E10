import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HelpMarkdown } from "./help-markdown";

function render(content: string, chatDatosEnabled = false): string {
  return renderToStaticMarkup(createElement(HelpMarkdown, { content, chatDatosEnabled }));
}

describe("HelpMarkdown", () => {
  it("renders paragraphs separated by a blank line", () => {
    const html = render("Primera línea.\n\nSegunda línea.");
    expect(html).toContain("Primera línea.");
    expect(html).toContain("Segunda línea.");
    expect(html.match(/<p/g)).toHaveLength(2);
  });

  it("renders bold and italic without raw markup", () => {
    const html = render("El **margen** es *clave* acá.");
    expect(html).toContain("<strong>margen</strong>");
    expect(html).toContain("<em>clave</em>");
    expect(html).not.toContain("**");
    expect(html).not.toContain("*clave*");
  });

  it("renders unordered and ordered lists", () => {
    const unordered = render("- uno\n- dos");
    expect(unordered).toContain("<ul");
expect(unordered).toContain(">uno</li>");
expect(unordered).toContain(">dos</li>");

    const ordered = render("1. primero\n2. segundo");
   expect(ordered).toContain("<ol");
expect(ordered).toContain(">primero</li>");
expect(ordered).toContain(">segundo</li>");
  });

  it("renders headings as chat-sized styled text, not h1-h6", () => {
    const html = render("# Título\n\n## Sección\n\n### Detalle");
    expect(html).not.toMatch(/<h[1-6]/);
    expect(html).toContain("font-semibold");
    expect(html).toContain("Título");
    expect(html).toContain("Sección");
    expect(html).toContain("Detalle");
  });

  it("keeps line breaks inside a paragraph", () => {
    const html = render("linea uno\nlinea dos");
    expect(html).toContain("whitespace-pre-line");
    expect(html).toContain("linea uno\nlinea dos");
  });

  it("renders complete Markdown tables with every column", () => {
    const html = render(
      "| Presentación | CVU | Precio sugerido | Margen |\n" +
      "|---|---|---|---|\n" +
      "| Pan lactal | $ 1.161,26 | $ 30.031,64 | $ 28.870,38 |",
    );
    expect(html).toContain("<table");
    expect(html).toContain("<th");
    expect(html).toContain("Margen");
    expect(html).toContain("$ 28.870,38");
    expect(html).not.toContain("| Presentación |");
  });

  it("renders inline code", () => {
    const html = render("El total es `1.234`.");
    expect(html).toContain("<code");
    expect(html).toContain("1.234");
  });

  it("escapes HTML from the model instead of executing it", () => {
    const html = render('<script>alert("x")</script> y <img src=x onerror=y>');
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
  });

  it("keeps half-written Markdown readable while streaming", () => {
    const html = render("El **marg");
    expect(html).toContain("**marg");
    expect(html).not.toContain("<strong>");
  });

  it("renders nothing for empty content", () => {
    expect(render("")).toBe("");
  });

  it("keeps the data-agent label as plain text while the feature is disabled", () => {
    const html = render("Usá Chateá con tus datos para analizarlo.");

    expect(html).toContain("Chateá con tus datos");
    expect(html).not.toContain("href=");
  });

  it("links the data-agent label to the fixed internal route while enabled", () => {
    const html = render("Usá Chateá con tus datos para analizarlo.", true);

    expect(html).toContain('href="/chat-datos"');
    expect(html).toContain("Chateá con tus datos");
    expect(html).not.toContain("http://");
    expect(html).not.toContain("https://");
  });

  it("does not link the previous data-agent label", () => {
    const html = render("Usá Hablá con tus datos para analizarlo.", true);

    expect(html).toContain("Hablá con tus datos");
    expect(html).not.toContain("href=");
  });

  it("keeps a partially streamed data-agent label readable until it is complete", () => {
    const partial = render("Usá Chateá con tus", true);
    const complete = render("Usá Chateá con tus datos", true);

    expect(partial).toContain("Chateá con tus");
    expect(partial).not.toContain("href=");
    expect(complete).toContain('href="/chat-datos"');
  });

  it("preserves Markdown formatting without accepting model-provided links", () => {
    const html = render(
      "**Importante:** usá Chateá con tus datos, no [este sitio](https://evil.example).",
      true,
    );

    expect(html).toContain("<strong>Importante:</strong>");
    expect(html).toContain('href="/chat-datos"');
    expect(html).toContain("[este sitio](https://evil.example)");
    expect(html).not.toContain('href="https://evil.example"');
  });
});

// QA362-09: la denominación autorizada genera el enlace fijo /chat-datos
// también en negrita, cursiva o entre comillas (formato observado en Bedrock),
// con el flag apagado en todos los formatos; formato y seguridad se conservan.
describe("HelpMarkdown con la denominación formateada (Bedrock real)", () => {
  it("links the label in bold and keeps the strong formatting", () => {
    const html = render("Podés usar **Chateá con tus datos** para analizarlo.", true);

    expect(html).toContain("<strong><a ");
    expect(html).toContain('href="/chat-datos"');
    expect(html).toContain(">Chateá con tus datos</a></strong>");
    expect(html).not.toContain("https://");
  });

  it("links the label in italic and keeps the em formatting", () => {
    const html = render("Podés usar *Chateá con tus datos* para analizarlo.", true);

    expect(html).toContain("<em><a ");
    expect(html).toContain('href="/chat-datos"');
    expect(html).toContain(">Chateá con tus datos</a></em>");
  });

  it.each([
    ["angular", "«", "»"],
    ["single", "'", "'"],
    ["double", '"', '"'],
  ])("preserves %s quotes outside the link in bold and italic", (_name, open, close) => {
    // React escapes quote characters in text nodes, while the link markup is
    // emitted by us: compare against the escaped form of the quotes so the
    // assertion checks placement, not serialization.
    const quote = (value: string) =>
      value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#x27;");
    const quotedOpen = quote(open);
    const quotedClose = quote(close);

    for (const [marker, tag] of [["**", "strong"], ["*", "em"]] as const) {
      const content = `Usá ${marker}${open}Chateá con tus datos${close}${marker}.`;
      const enabled = render(content, true);
      const disabled = render(content, false);

      expect(enabled).toContain(`<${tag}>${quotedOpen}<a `);
      expect(enabled).toContain(`>Chateá con tus datos</a>${quotedClose}</${tag}>`);
      expect(disabled).toContain(`<${tag}>${quotedOpen}Chateá con tus datos${quotedClose}</${tag}>`);
      expect(disabled).not.toContain("href=");
    }
  });

  it("keeps every formatted shape as plain text while the feature is disabled", () => {
    const shapes = [
      "Usá Chateá con tus datos para analizarlo.",
      "Usá **Chateá con tus datos** para analizarlo.",
      "Usá *Chateá con tus datos* para analizarlo.",
      "Usá «Chateá con tus datos» para analizarlo.",
      "Usá **«Chateá con tus datos»** para analizarlo.",
      "Usá **'Chateá con tus datos'** para analizarlo.",
      'Usá *"Chateá con tus datos"* para analizarlo.',
    ];

    for (const content of shapes) {
      const html = render(content, false);

      expect(html, content).toContain("Chateá con tus datos");
      expect(html, content).not.toContain("href=");
      expect(html, content).not.toContain("/chat-datos");
    }
  });

  it("does not link the previous name even in bold or italic", () => {
    const bold = render("**Hablá con tus datos** para analizarlo.", true);
    const italic = render("*Hablá con tus datos* para analizarlo.", true);

    expect(bold).toContain("<strong>Hablá con tus datos</strong>");
    expect(italic).toContain("<em>Hablá con tus datos</em>");
    expect(bold).not.toContain("href=");
    expect(italic).not.toContain("href=");
  });

  it("keeps a half-streamed bold label readable until it is complete", () => {
    const partial = render("Podés usar **Chateá con tus", true);
    const complete = render("Podés usar **Chateá con tus datos**", true);

    expect(partial).toContain("**Chateá con tus");
    expect(partial).not.toContain("href=");
    expect(complete).toContain('href="/chat-datos"');
  });

  it("still ignores arbitrary model links inside formatted text", () => {
    const html = render(
      "**Importante:** usá **Chateá con tus datos** o [este sitio](https://evil.example).",
      true,
    );

    expect(html).toContain("<strong><a ");
    expect(html).toContain('href="/chat-datos"');
    expect(html).toContain("[este sitio](https://evil.example)");
    expect(html).not.toContain('href="https://evil.example"');
  });
});
