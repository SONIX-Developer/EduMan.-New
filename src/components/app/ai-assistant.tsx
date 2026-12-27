"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import type { Role } from "@/lib/permissions";

type Message = { role: "user" | "assistant"; text: string };

const SUGGESTIONS: Record<Role, string[]> = {
  owner: ["How are fees doing?", "What is pending today?", "Show recent circulars"],
  teacher: ["What homework did I post?", "What is pending today?", "How are parent queries?"],
  parent: ["What is my fee due?", "Show recent homework", "What circulars are new?"],
};

function suggestionFor(role: Role, index: number): string {
  return SUGGESTIONS[role][index % SUGGESTIONS[role].length];
}

export function AiAssistant({ role, userName }: { role: Role; userName: string }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);

  async function ask(text: string) {
    const question = text.trim();
    if (!question || loading) return;
    setError("");
    setMessages((items) => [...items, { role: "user", text: question }]);
    setDraft("");
    setLoading(true);
    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: question, role }),
      });
      const data = (await response.json().catch(() => null)) as { response?: string; error?: string } | null;
      if (!response.ok || !data?.response) {
        throw new Error(data?.error || "I could not answer just now. Please try again.");
      }
      setMessages((items) => [...items, { role: "assistant", text: data.response ?? "" }]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "I could not answer just now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="glass-strong press fixed bottom-[calc(env(safe-area-inset-bottom,0rem)+6.75rem)] right-4 z-40 inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-semibold text-ink lg:bottom-6 lg:right-6"
        aria-label="Open AI Assistant"
      >
        <Icon name="sparkle" size={18} />
        <span className="hidden sm:inline">AI Assistant</span>
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#08161c]/40 p-3 sm:items-center" role="presentation">
          <section
            className="glass-strong flex max-h-[86dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl"
            role="dialog"
            aria-modal="true"
            aria-label="AI Assistant"
          >
            <header className="flex items-center justify-between border-b border-[color:var(--glass-line)] px-4 py-3">
              <div>
                <h2 className="font-display text-lg leading-none text-ink">AI Assistant</h2>
                <p className="text-xs text-muted">Answers use only records you may see.</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="btn-ghost min-h-9 px-2" aria-label="Close AI Assistant">
                <Icon name="close" size={18} />
              </button>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {messages.length === 0 ? (
                <div>
                  <p className="text-sm font-medium text-ink">Hello, {userName.split(" ")[0]}. How can I help?</p>
                  <p className="mt-1 text-sm text-muted">Ask about attendance, fees, homework, exams, or circulars.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {[0, 1, 2].map((index) => (
                      <button
                        key={index}
                        type="button"
                        onClick={() => void ask(suggestionFor(role, index))}
                        className="rounded-full border border-[color:var(--glass-line)] bg-surface-2 px-3 py-1.5 text-xs font-medium text-ink transition hover:border-primary/40"
                      >
                        {suggestionFor(role, index)}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              {messages.map((message, index) => (
                <div key={index} className={message.role === "user" ? "flex justify-end" : "flex justify-start"}>
                  <div
                    className={
                      message.role === "user"
                        ? "brand-panel max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2 text-sm"
                        : "max-w-[90%] whitespace-pre-line rounded-2xl border border-[color:var(--glass-line)] bg-surface-2 px-3.5 py-2 text-sm text-ink"
                    }
                  >
                    {message.text}
                  </div>
                </div>
              ))}
              {loading ? <p className="text-sm text-muted">Thinking…</p> : null}
              {error ? <p className="text-sm font-medium text-danger">{error}</p> : null}
              <div ref={endRef} />
            </div>

            <form
              className="flex items-center gap-2 border-t border-line p-3"
              onSubmit={(event) => {
                event.preventDefault();
                void ask(draft);
              }}
            >
              <label className="sr-only" htmlFor="ai-question">Ask the AI Assistant</label>
              <input
                id="ai-question"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                maxLength={500}
                placeholder="Ask about attendance, fees, homework…"
                className="input min-h-10 flex-1"
              />
              <button type="submit" disabled={loading || !draft.trim()} className="btn-primary min-h-10 px-3">
                Ask
              </button>
            </form>
          </section>
        </div>
      ) : null}
    </>
  );
}
