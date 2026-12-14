import Link from "next/link";
import type { ReactNode } from "react";

// Safe Markdown renderer for the assistant's replies in the help chat.
//
// Everything is built as React elements: text nodes are escaped by React, so
// no HTML from the model ever reaches the DOM, there is no
// dangerouslySetInnerHTML and nothing here can execute. Supported syntax is
// deliberately small: paragraphs, bold, italic, inline code, lists, tables
// and headings sized for a chat bubble. Anything else (including links and
// raw HTML) stays visible as plain text.

type Block =
  | { type: "heading"; level: number; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "paragraph"; text: string };

const HEADING_PATTERN = /^(#{1,6})\s+(.*)$/;
const UNORDERED_ITEM_PATTERN = /^\s*[-*+]\s+(.*)$/;
const ORDERED_ITEM_PATTERN = /^\s*\d+[.)]\s+(.*)$/;
const INDENTED_PATTERN = /^\s+\S/;

// Splits the source into blocks. Blank lines separate blocks; a heading or a
// list marker opens its own block; indented lines continue the list item.
export function parseHelpMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  function flushParagraph() {
    if (paragraph.length === 0) return;
    blocks.push({ type: "paragraph", text: paragraph.join("\n") });
    paragraph = [];
  }

  function flushList() {
    if (!list) return;
    blocks.push({ type: "list", ordered: list.ordered, items: list.items });
    list = null;
  }

  function flushAll() {
    flushParagraph();
    flushList();
  }

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trim() === "") {
      flushAll();
      continue;
    }

    const table = readMarkdownTableAt(lines, index);
    if (table) {
      flushAll();
      blocks.push({ type: "table", headers: table.headers, rows: table.rows });
      index = table.endIndex;
      continue;
    }

    const heading = HEADING_PATTERN.exec(line.trim());
    if (heading) {
      flushAll();
      blocks.push({
        type: "heading",
        level: heading[1].length,
        text: heading[2].trim(),
      });
      continue;
    }

    const orderedItem = ORDERED_ITEM_PATTERN.exec(line);
    const unorderedItem = UNORDERED_ITEM_PATTERN.exec(line);
    const item = orderedItem ?? unorderedItem;
    if (item) {
      flushParagraph();
      const ordered = orderedItem !== null;
      if (!list || list.ordered !== ordered) {
        flushList();
        list = { ordered, items: [] };
      }
      list.items.push(item[1]);
      continue;
    }

    if (list && INDENTED_PATTERN.test(line)) {
      list.items[list.items.length - 1] += `\n${line.trim()}`;
      continue;
    }

    flushList();
    paragraph.push(line.trim());
  }

  flushAll();
  return blocks;
}

function readMarkdownTableAt(lines: readonly string[], start: number): { headers: string[]; rows: string[][]; endIndex: number } | null {
  if (!isPipeRow(lines[start]) || !isPipeRow(lines[start + 1])) return null;
  const headers = splitPipeRow(lines[start]);
  const separator = splitPipeRow(lines[start + 1]);
  if (headers.length === 0 || separator.length !== headers.length || separator.some((cell) => !/^:?-{3,}:?$/.test(cell))) return null;

  const rows: string[][] = [];
  let endIndex = start + 1;
  while (isPipeRow(lines[endIndex + 1])) {
    const row = splitPipeRow(lines[endIndex + 1]);
    if (row.length !== headers.length) break;
    rows.push(row);
    endIndex += 1;
  }
  return rows.length > 0 ? { headers, rows, endIndex } : null;
}

function isPipeRow(line: string | undefined): line is string {
  return line !== undefined && line.trim().startsWith("|") && line.trim().endsWith("|");
}

function splitPipeRow(line: string): string[] {
  return line.trim().slice(1, -1).split("|").map((cell) => cell.trim());
}

// Inline formatting: **bold**, *italic* and `code`. Unmatched markers stay
// visible as text, which is what a half-streamed message needs.
// Only this fixed internal destination may become a link. The model never
// supplies a URL; the phrase is replaced by a validated Next.js route.
const CHAT_DATOS_LABEL = "Chateá con tus datos";
const CHAT_DATOS_HREF = "/chat-datos";
const INLINE_PATTERN = new RegExp(
  `(\\*\\*[^*]+\\*\\*|\\*[^*\\n]+\\*|\`[^\`]+\`|${CHAT_DATOS_LABEL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`,
  "g",
);

// Quote characters the model wraps the label in. They are part of the
// sentence, never of the name, so they must not hide the authorized label.
const WRAPPING_QUOTES = /^[\s«»"“”'‘’]+|[\s«»"“”'‘’]+$/g;

// True when the inner text of a formatting token is exactly the authorized
// label (optionally wrapped in quotes): **Chateá con tus datos**,
// *Chateá con tus datos*, «Chateá con tus datos». The model supplies no URL;
// only the fixed internal route may ever become a link.
function chatDatosNode(key: string, chatDatosEnabled: boolean): ReactNode {
  if (!chatDatosEnabled) return CHAT_DATOS_LABEL;
  return (
    <Link
      key={key}
      href={CHAT_DATOS_HREF}
      className="font-medium text-brand-green-700 underline underline-offset-2 hover:text-brand-green-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      {CHAT_DATOS_LABEL}
    </Link>
  );
}

function formattedChatDatosLabel(
  value: string,
  key: string,
  chatDatosEnabled: boolean,
): ReactNode | null {
  if (value.replace(WRAPPING_QUOTES, "") !== CHAT_DATOS_LABEL) return null;

  const labelStart = value.indexOf(CHAT_DATOS_LABEL);
  const labelEnd = labelStart + CHAT_DATOS_LABEL.length;
  return [
    value.slice(0, labelStart),
    chatDatosNode(key, chatDatosEnabled),
    value.slice(labelEnd),
  ];
}

function renderInline(text: string, keyPrefix: string, chatDatosEnabled: boolean): ReactNode[] {
  const nodes: ReactNode[] = [];
  INLINE_PATTERN.lastIndex = 0;
  let cursor = 0;
  let order = 0;
  let match: RegExpExecArray | null;

  function pushText(value: string) {
    if (value.length > 0) nodes.push(value);
  }

  while ((match = INLINE_PATTERN.exec(text)) !== null) {
    pushText(text.slice(cursor, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${order}`;
    if (token === CHAT_DATOS_LABEL) {
      nodes.push(chatDatosNode(key, chatDatosEnabled));
    } else if (token.startsWith("`")) {
      nodes.push(
        <code key={key} className="rounded bg-surface px-1 font-mono text-[0.9em]">
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      // Bold or italic. The label keeps its formatting and still becomes the
      // fixed internal link (QA362-09): the authorized name is recognized
      // inside **…** and *…* instead of rendering as a plain <strong>/<em>.
      const isBold = token.startsWith("**");
      const inner = isBold ? token.slice(2, -2) : token.slice(1, -1);
      const label = formattedChatDatosLabel(inner, key, chatDatosEnabled) ?? inner;
      nodes.push(
        isBold ? (
          <strong key={key}>{label}</strong>
        ) : (
          <em key={key}>{label}</em>
        ),
      );
    }
    order += 1;
    cursor = match.index + token.length;
  }

  pushText(text.slice(cursor));
  return nodes;
}

// Headings stay chat-sized: a styled paragraph instead of h1-h6, so a reply
// never breaks the page's heading outline or dwarfs the surrounding text.
function renderBlock(block: Block, index: number, chatDatosEnabled: boolean): ReactNode {
  const key = String(index);
  switch (block.type) {
    case "heading":
      return (
        <p
          key={key}
          className={
            block.level <= 2
              ? "text-sm font-semibold text-fg"
              : "text-xs font-semibold text-fg-muted"
          }
        >
          {renderInline(block.text, key, chatDatosEnabled)}
        </p>
      );
    case "list": {
      const items = block.items.map((item, itemIndex) => (
        <li key={`${key}-${itemIndex}`} className="whitespace-pre-line">
          {renderInline(item, `${key}-${itemIndex}`, chatDatosEnabled)}
        </li>
      ));
      return block.ordered ? (
        <ol key={key} className="list-decimal space-y-1 pl-5">
          {items}
        </ol>
      ) : (
        <ul key={key} className="list-disc space-y-1 pl-5">
          {items}
        </ul>
      );
    }
    case "paragraph":
      return (
        <p key={key} className="whitespace-pre-line">
          {renderInline(block.text, key, chatDatosEnabled)}
        </p>
      );
    case "table":
      return (
        <div key={key} className="overflow-x-auto rounded-2xl border border-border-default">
          <table className="w-full min-w-max border-collapse text-left text-sm">
            <thead className="bg-surface-tint text-fg">
              <tr>{block.headers.map((cell, index) => <th key={index} scope="col" className="px-3 py-2 font-semibold">{renderInline(cell, `${key}-head-${index}`, chatDatosEnabled)}</th>)}</tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex} className="border-t border-border-default">
                  {row.map((cell, cellIndex) => <td key={cellIndex} className="px-3 py-2 tabular-nums text-fg">{renderInline(cell, `${key}-${rowIndex}-${cellIndex}`, chatDatosEnabled)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

type HelpMarkdownProps = {
  content: string;
  chatDatosEnabled?: boolean;
};

export function HelpMarkdown({ content, chatDatosEnabled = false }: HelpMarkdownProps) {
  const blocks = parseHelpMarkdown(content);
  if (blocks.length === 0) return null;
  return (
    <div className="space-y-2 leading-relaxed">
      {blocks.map((block, index) => renderBlock(block, index, chatDatosEnabled))}
    </div>
  );
}
