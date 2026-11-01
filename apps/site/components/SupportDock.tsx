"use client";

import {
  assistantPresentation,
  assistantMotionSource,
  observeAssistantMotion,
  assistantVisibilityState,
  observeAssistantVisibility,
  type AssistantPassiveState,
  liventoBrand,
} from "@livento/web-contract";
import { ArrowUpRight, RotateCcw, Send, X } from "lucide-react";
import Image from "next/image";
import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import { replySupportConversation, startSupportConversation, type SupportMessage } from "@/lib/api";
import { migrationHref } from "@/lib/legacy";

function mergeMessages(current: SupportMessage[], incoming: SupportMessage[]) {
  const seen = new Set(current.map((message) => message.id));
  return [...current, ...incoming.filter((message) => !seen.has(message.id))];
}

export function SupportDock() {
  const [open, setOpen] = useState(false);
  const [motionAllowed, setMotionAllowed] = useState(false);
  const [mediaFailed, setMediaFailed] = useState(false);
  const [mediaReady, setMediaReady] = useState(false);
  useEffect(() => observeAssistantMotion((allowed) => {
    setMotionAllowed(allowed);
    setMediaReady(false);
  }), []);
  const motionSource = assistantMotionSource(assistantPresentation.media.motionSource, {
    reducedMotion: !motionAllowed, saveData: false, failed: mediaFailed,
  });
  const [passiveState, setPassiveState] = useState<AssistantPassiveState>("idle");
  useEffect(() => observeAssistantVisibility(setPassiveState), []);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [value, setValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [handoff, setHandoff] = useState(false);
  const [lastAttempt, setLastAttempt] = useState("");
  const rootRef = useRef<HTMLElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const startedRef = useRef(false);

  const close = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) setTimeout(() => launcherRef.current?.focus(), 0);
  };

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => textareaRef.current?.focus());
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close(true);
      }
    };
    const outside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open]);

  async function sendMessage(content: string) {
    const question = content.trim();
    if (question.length < 2 || loading) return;
    setLoading(true);
    setError("");
    setLastAttempt(question);
    setValue("");
    try {
      const session = startedRef.current
        ? await replySupportConversation(question)
        : await startSupportConversation(question);
      startedRef.current = true;
      setMessages((current) => mergeMessages(current, session.messages));
      setHandoff(session.human_handoff_required);
      setLastAttempt("");
    } catch {
      setError(assistantPresentation.connectionFallback);
      setValue(question);
    } finally {
      setLoading(false);
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void sendMessage(value);
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(value);
    }
  };

  return (
    <aside
      ref={rootRef}
      data-assistant-state={assistantVisibilityState(open, passiveState)}
      className="support-dock support-dock-compact livento-assistant"
      aria-label={assistantPresentation.identity}
    >
      {open ? (
        <section
          id="livento-assistant-panel"
          className="assistant-panel"
          aria-labelledby="livento-assistant-title"
        >
          <header className="assistant-header">
            <Image
              src="/assets/livento/visual/assistant-orb-soft.webp"
              width="64"
              height="64"
              alt=""
              aria-hidden="true"
              loading="lazy"
            />
            <span>
              <strong id="livento-assistant-title">{assistantPresentation.identity}</strong>
              <small className="assistant-status">
                <i aria-hidden="true" /> {assistantPresentation.status}
              </small>
            </span>
            <button
              type="button"
              onClick={() => close(true)}
              aria-label={assistantPresentation.closeLabel}
            >
              <X size={20} aria-hidden="true" />
            </button>
          </header>

          <div className="assistant-messages" aria-live="polite" aria-relevant="additions text">
            {messages.length === 0 ? (
              <div className="assistant-intro">
                <p className="assistant-welcome">{assistantPresentation.welcome}</p>
                <strong>{assistantPresentation.introHeading}</strong>
                <p>{assistantPresentation.introHelper}</p>
                <div className="assistant-prompts" aria-label={assistantPresentation.promptsLabel}>
                  {assistantPresentation.quickPrompts.map(([label, question]) => (
                    <button
                      key={label}
                      type="button"
                      disabled={loading}
                      onClick={() => void sendMessage(question)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {messages.map((message) => (
              <article className={`assistant-message is-${message.role}`} key={message.id}>
                <span>
                  {message.role === "customer"
                    ? assistantPresentation.customerLabel
                    : assistantPresentation.agentLabel}
                </span>
                <p>{message.content}</p>
              </article>
            ))}

            {loading ? (
              <div className="assistant-typing" role="status">
                <span aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                {assistantPresentation.loadingText}
              </div>
            ) : null}

            {error ? (
              <div className="assistant-error" role="alert">
                <p>{error}</p>
                <button type="button" onClick={() => void sendMessage(lastAttempt || value)}>
                  <RotateCcw size={16} aria-hidden="true" /> {assistantPresentation.retryLabel}
                </button>
                <a href={migrationHref("/lien-he")}>{assistantPresentation.supportLabel}</a>
                <a href={`mailto:${liventoBrand.support.email}`}>
                  {assistantPresentation.emailLabel}
                </a>
              </div>
            ) : null}

            {handoff ? (
              <div className="assistant-handoff">
                <strong>{assistantPresentation.handoffHeading}</strong>
                <p>{assistantPresentation.handoff}</p>
                <a href={migrationHref("/lien-he")}>
                  {assistantPresentation.supportLabel} <ArrowUpRight size={16} aria-hidden="true" />
                </a>
                <a href={`mailto:${liventoBrand.support.email}`}>
                  {assistantPresentation.emailLabel}
                </a>
              </div>
            ) : null}
          </div>

          <form className="assistant-composer" onSubmit={submit}>
            <label htmlFor="livento-assistant-message">{assistantPresentation.composerLabel}</label>
            <div>
              <textarea
                ref={textareaRef}
                id="livento-assistant-message"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                onKeyDown={handleComposerKeyDown}
                maxLength={1500}
                rows={2}
                placeholder={assistantPresentation.composerPlaceholder}
                aria-describedby="livento-assistant-privacy"
              />
              <button
                type="submit"
                disabled={loading || value.trim().length < 2}
                aria-label={assistantPresentation.sendLabel}
              >
                <Send size={19} aria-hidden="true" />
              </button>
            </div>
            <small id="livento-assistant-privacy">{assistantPresentation.privacy}</small>
          </form>
        </section>
      ) : null}

      <button
        ref={launcherRef}
        className="assistant-launcher"
        data-assistant-media={motionSource && mediaReady ? "motion" : "poster"}
        type="button"
        aria-expanded={open}
        aria-controls="livento-assistant-panel"
        aria-label={open ? assistantPresentation.closeLabel : assistantPresentation.openLabel}
        onClick={() => (open ? close(true) : setOpen(true))}
      >
        <span className="assistant-launcher-ring" aria-hidden="true" />
        <Image
          src={assistantPresentation.media.poster}
          width="80"
          height="80"
          {...assistantPresentation.media.image}
          alt={assistantPresentation.media.image.alt}
        />
        {motionSource ? (
          <video
            {...assistantPresentation.media.video}
            src={motionSource}
            poster={assistantPresentation.media.poster}
            onLoadStart={() => setMediaReady(false)}
            onPlaying={() => setMediaReady(true)}
            onError={() => setMediaFailed(true)}
          />
        ) : null}
        <span className="support-trigger-label">{assistantPresentation.identity}</span>
      </button>
    </aside>
  );
}
