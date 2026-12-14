"use client";

import { Button } from "@/components/ui/button";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { ArrowUp, MessageSquarePlus, Mic, TriangleAlert } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from "react";

import { FormBanner } from "@/components/ui/page-shell";
import { CHAT_DATOS_MAX_QUESTION_CHARS } from "@/lib/chat-datos/request";

import { Answer } from "./answer";
import { bindDictation, joinDictation, speechRecognitionCtor, type DictationEngine } from "./dictation";
import { buildChatRequestBody, describeChatError, messageText, toAnswerView } from "./messages";
import { readChatSession, writeChatSession } from "./session";

const SUGGESTIONS = [
  "¿Cuántos productos tengo cargados?",
  "¿Qué insumos son los más caros?",
  "¿Cuáles son mis gastos del negocio?",
  "¿Qué información de mi negocio puedes consultar?",
  "¿Qué datos de mis licitaciones y órdenes de compra puedes consultar?",
  "¿Qué recetas y presentaciones tengo cargadas?",
];

// The transport sends the new question and the history of finished pairs. The
// signed-in user is not in the body: the server reads it from the session.
const transport = new DefaultChatTransport({
  api: "/api/chat-datos",
  prepareSendMessagesRequest: ({ messages }) => ({ body: buildChatRequestBody(messages) }),
});

const composerClass =
  "w-full rounded-[28px] border border-border-default bg-surface px-3 py-2 shadow-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus";

function subscribeToDictation() {
  return () => undefined;
}

function dictationSupported() {
  return speechRecognitionCtor() !== null;
}

export function ChatDatosChat() {
  const { messages, sendMessage, setMessages, status, error, clearError } = useChat({
    id: "chat-datos",
    transport,
  });
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [micMessage, setMicMessage] = useState<string | null>(null);
  const canDictate = useSyncExternalStore(subscribeToDictation, dictationSupported, () => false);
  const endRef = useRef<HTMLLIElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const hydrated = useRef(false);
  const cleared = useRef(false);
  const engineRef = useRef<DictationEngine | null>(null);
  const inputBeforeDictation = useRef("");

  const busy = status === "submitted" || status === "streaming";
  const errorText = describeChatError(error);
  const lastMessage = messages[messages.length - 1];
  const waiting = status === "submitted" || (busy && lastMessage?.role === "user");
  const empty = messages.length === 0;

  // Restore before paint, so coming back does not flash the empty greeting.
  // The write waits until that restore has landed, so the first empty render
  // does not erase the saved conversation.
  useLayoutEffect(() => {
    const stored = readChatSession();
    if (stored.length > 0) setMessages(stored);
    hydrated.current = true;
  }, [setMessages]);

  useEffect(() => {
    if (!hydrated.current) return;
    if (empty && !cleared.current && readChatSession().length > 0) return;
    writeChatSession(messages);
  }, [empty, messages]);

  // Resize for typed, pasted, and dictated text alike.
  useLayoutEffect(() => {
    const textarea = inputRef.current;
    if (!textarea) return;

    textarea.style.height = "auto";
    const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
    const maxHeight = Math.min(viewportHeight * 0.8, 768);
    textarea.style.height = `${Math.min(textarea.scrollHeight, maxHeight)}px`;
  }, [input]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, waiting]);

  useEffect(() => {
    return () => engineRef.current?.stop();
  }, []);

  function stopDictation() {
    const engine = engineRef.current;
    engineRef.current = null;
    engine?.stop();
    setListening(false);
  }

  function ask(question: string) {
    const text = question.trim();
    if (text === "" || busy) return;
    stopDictation();
    clearError();
    setInput("");
    if (inputRef.current) inputRef.current.style.height = "";
    void sendMessage({ text });
  }

  function toggleMic() {
    if (engineRef.current) {
      stopDictation();
      return;
    }
    const Ctor = speechRecognitionCtor();
    if (!Ctor || busy) return;
    const engine = new Ctor();
    inputBeforeDictation.current = input;
    bindDictation(engine, {
      onTranscript: (spoken) => {
        if (engineRef.current !== engine) return;
        setMicMessage(null);
        setInput(joinDictation(inputBeforeDictation.current, spoken, CHAT_DATOS_MAX_QUESTION_CHARS));
      },
      onEnd: () => {
        if (engineRef.current !== engine) return;
        engineRef.current = null;
        setListening(false);
      },
      onError: (message) => {
        if (engineRef.current !== engine) return;
        setMicMessage(message);
      },
    });
    engineRef.current = engine;
    setMicMessage(null);
    setListening(true);
    try {
      engine.start();
    } catch {
      engineRef.current = null;
      setListening(false);
      setMicMessage("No se pudo usar el micrófono.");
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    ask(input);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      ask(input);
    }
  }

  function reset() {
    stopDictation();
    clearError();
    cleared.current = true;
    setMessages([]);
    writeChatSession([]);
  }

  const composer = (
    <form onSubmit={handleSubmit} className="w-full space-y-1 sm:space-y-2">
      <FormBanner message={errorText ?? micMessage} />
      <p className="flex items-start gap-2 text-xs leading-5 text-fg-muted">
        <TriangleAlert aria-hidden="true" size={14} className="mt-0.5 shrink-0" />
        <span>Es una herramienta en prueba: revisá los números importantes.</span>
      </p>
      <div className={composerClass}>
        <span id="chat-question-hint" className="sr-only">
          Presioná Enter para enviar o Shift+Enter para escribir en otra línea.
        </span>
        <textarea
          ref={inputRef}
          aria-label="Tu pregunta"
          aria-describedby="chat-question-hint"
          value={input}
          rows={2}
          maxLength={CHAT_DATOS_MAX_QUESTION_CHARS}
          autoComplete="off"
          placeholder={listening ? "Te escucho…" : "Escribí tu pregunta"}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          className="block w-full max-h-[min(80dvh,48rem)] min-h-16 resize-none bg-transparent px-1 py-2.5 text-base leading-6 text-fg outline-none placeholder:text-fg-muted"
        />
        <div className="flex h-10 items-center justify-end gap-2 px-1 pt-1">
          {listening && (
            <span className="sr-only" role="status">
              Escuchando
            </span>
          )}
          {canDictate && (
            <Button variant="ghost" size="sm"
              type="button"
              aria-label={listening ? "Dejar de escuchar" : "Hablar"}
              aria-pressed={listening}
              disabled={busy}
              onClick={toggleMic}
              className={`inline-flex size-9 shrink-0 items-center justify-center rounded-full! p-0! focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-focus! disabled:cursor-not-allowed! disabled:text-fg-disabled! ${
                listening
                  ? "bg-action-primary! text-on-action-primary! hover:bg-action-primary-hover!"
                  : "text-fg-muted! hover:bg-brand-green-50! hover:text-brand-green-700!"
              }`}
            >
              <Mic aria-hidden="true" size={18} />
            </Button>
          )}
          <Button variant="primary" size="sm"
            type="submit"
            aria-label="Enviar"
            disabled={busy || input.trim() === ""}
            className="inline-flex! size-9! shrink-0! items-center! justify-center! rounded-full! bg-action-primary! text-on-action-primary! hover:bg-action-primary-hover! focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-focus! disabled:cursor-not-allowed! disabled:bg-action-disabled! disabled:text-fg-disabled!"
          >
            <ArrowUp aria-hidden="true" size={18} strokeWidth={2.5} />
          </Button>
        </div>
      </div>
      {!empty && (
        <div className="flex justify-start">
          <Button variant="ghost" size="md"
            type="button"
            onClick={reset}
            disabled={busy}
            className="inline-flex! min-h-10! items-center! gap-2! rounded-full! border! border-border-default! bg-surface! px-4! text-sm! font-semibold! text-brand-green-700! shadow-sm! transition-colors! hover:bg-brand-green-50! focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-focus! disabled:cursor-not-allowed! disabled:opacity-50!"
          >
            <MessageSquarePlus aria-hidden="true" size={17} />
            Nueva conversación
          </Button>
        </div>
      )}
    </form>
  );

  return (
    <section aria-label="Chat con tus datos" className="flex flex-col">
      {empty ? (
        <div className="flex flex-col items-center gap-3 py-2 sm:gap-6 sm:py-10">
          <div className="w-full max-w-3xl space-y-2 text-center">
            <p className="text-2xl font-semibold text-fg sm:text-3xl">Hola, ¿qué querés saber?</p>
            <p className="text-sm text-fg-muted sm:text-base">
              Preguntame por tus productos, insumos y gastos, o cómo funciona la calculadora.
            </p>
          </div>
          <ul className="grid w-full max-w-3xl grid-cols-2 gap-2 sm:gap-3" aria-label="Preguntas de ejemplo">
            {SUGGESTIONS.map((suggestion) => (
              <li key={suggestion}>
                <Button variant="outline" size="md"
                  type="button"
                  onClick={() => ask(suggestion)}
                  className="flex! min-h-14! w-full! cursor-pointer! items-center! rounded-2xl! border! border-border-default! bg-surface! px-2! py-2! text-left! text-xs! font-semibold! text-brand-green-700! hover:bg-brand-green-50! focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-focus! sm:min-h-16! sm:px-4! sm:py-3! sm:text-sm!"
                >
                  {suggestion}
                </Button>
              </li>
            ))}
          </ul>
          <div className="w-full max-w-3xl">{composer}</div>
        </div>
      ) : (
        <>
          <ol role="log" aria-live="polite" aria-label="Conversación" className="space-y-6 py-6 pb-48">
            {messages.map((message, index) => (
              <li key={message.id} className={message.role === "user" ? "flex justify-end" : undefined}>
                {message.role === "user" ? (
                  <p className="max-w-[85%] rounded-3xl bg-action-primary px-4 py-3 text-base whitespace-pre-wrap text-on-action-primary">
                    {messageText(message)}
                  </p>
                ) : (
                  <div className="max-w-full">
                    <Answer
                      view={toAnswerView(message)}
                      finished={!(busy && index === messages.length - 1)}
                    />
                  </div>
                )}
              </li>
            ))}
            {waiting && (
              <li role="status" className="text-sm text-fg-muted">
                Pensando…
              </li>
            )}
            <li ref={endRef} aria-hidden="true" className="scroll-mb-48" />
          </ol>
          <div className="sticky bottom-0 z-20 bg-surface-tint pt-2 pb-12">{composer}</div>
        </>
      )}
    </section>
  );
}
