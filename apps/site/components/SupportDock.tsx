"use client";

import {
  assistantPresentation,
  assistantMascotState,
  nextAssistantReplyPhase,
  observeAssistantGaze,
  observeAssistantPanel,
  observeAssistantViewport,
  assistantVisibilityState,
  observeAssistantVisibility,
  type AssistantPassiveState,
  liventoBrand,
} from "@livento/web-contract";
import { ArrowUpRight, RotateCcw, Send, X } from "lucide-react";
import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import { replySupportConversation, startSupportConversation, type SupportMessage } from "@/lib/api";
import { migrationHref } from "@/lib/legacy";

function mergeMessages(current: SupportMessage[], incoming: SupportMessage[]) {
  const seen = new Set(current.map((message) => message.id));
  return [...current, ...incoming.filter((message) => !seen.has(message.id))];
}

export function SupportDock() {
  const [open, setOpen] = useState(false);
  const [passiveState, setPassiveState] = useState<AssistantPassiveState>("idle");
  useEffect(() => observeAssistantVisibility(setPassiveState), []);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [value, setValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [handoff, setHandoff] = useState(false);
  const [reply, setReply] = useState<"speaking" | "success" | null>(null);
  const [lastAttempt, setLastAttempt] = useState("");
  const rootRef = useRef<HTMLElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const startedRef = useRef(false);

  const openerRef = useRef<HTMLElement | null>(null);
  const close = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) setTimeout(() => (openerRef.current ?? launcherRef.current)?.focus(), 0);
  };

  // Header/menu entries open the assistant without a floating launcher; focus returns to them.
  useEffect(() => {
    const openSupport = () => {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setOpen(true);
    };
    window.addEventListener("livento:open-support", openSupport);
    return () => window.removeEventListener("livento:open-support", openSupport);
  }, []);

  useEffect(() => {
    if (rootRef.current) return observeAssistantGaze(rootRef.current);
  }, []);

  useEffect(() => {
    if (!reply) return;
    const timer = setTimeout(
      () => setReply(nextAssistantReplyPhase(reply)),
      assistantPresentation.mascot.replyPhaseMs[reply],
    );
    return () => clearTimeout(timer);
  }, [reply]);

  useEffect(() => {
    if (rootRef.current) return observeAssistantViewport(rootRef.current);
  }, []);

  useEffect(() => {
    if (!open || !rootRef.current || !launcherRef.current || !textareaRef.current) return;
    return observeAssistantPanel({
      root: rootRef.current,
      composer: textareaRef.current,
      launcher: launcherRef.current,
      close,
    });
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
      setReply("speaking");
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
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void sendMessage(value);
    }
  };

  return (
    <aside
      ref={rootRef}
      data-assistant-mascot={assistantMascotState({
        open,
        loading,
        error: !!error,
        handoff,
        reply,
      })}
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
            <span className="assistant-core" aria-hidden="true">
              {assistantPresentation.spatialLayers.map((layer) => (
                <span key={layer} className={layer} />
              ))}
            </span>
            <span className="assistant-heading">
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
        type="button"
        aria-expanded={open}
        aria-controls="livento-assistant-panel"
        aria-label={open ? assistantPresentation.closeLabel : assistantPresentation.openLabel}
        onClick={() => {
          if (open) close(true);
          else {
            openerRef.current = launcherRef.current;
            setOpen(true);
          }
        }}
      >
        <span className="assistant-core" aria-hidden="true">
          {assistantPresentation.spatialLayers.map((layer) => (
            <span key={layer} className={layer} />
          ))}
        </span>
        <svg
          className="assistant-brand-mark"
          aria-hidden="true"
          width={20}
          height={26}
          viewBox="0 0 33 42"
        >
          <image href="/brand/official/livento-logoAsset-3.svg" width="33" height="42" />
        </svg>
        <span className="support-trigger-label">{assistantPresentation.identity}</span>
      </button>
    </aside>
  );
}
