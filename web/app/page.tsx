"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import CompanySelect from "@/components/CompanySelect";
import ChatInput from "@/components/ChatInput";
import MessageList from "@/components/MessageList";

import type { ChatMessage } from "@/components/Message";
import { streamQuery } from "@/lib/api";
import { newThreadId } from "@/lib/thread";
import { API_BASE_URL } from "@/lib/config";

const COMPANY_NAMES: Record<string, string> = {
  AAPL: "Apple",
  MSFT: "Microsoft",
  GOOGL: "Alphabet",
  AMZN: "Amazon",
  META: "Meta",
};

const DEFAULT_QUESTIONS = [
  "What was Apple's iPhone revenue in fiscal year 2026?",
  "What were Amazon's AWS net sales in 2025?",
  "Compare the major business risks of Apple and Microsoft.",
];

type ConnectionStatus =
  | "checking"
  | "connected"
  | "offline";

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [ticker, setTicker] = useState<string | null>(null);
  const [threadId, setThreadId] = useState(newThreadId);
  const [isStreaming, setIsStreaming] = useState(false);

  const [connection, setConnection] =
    useState<ConnectionStatus>("checking");

  const [mcpAvailable, setMcpAvailable] =
    useState<boolean | null>(null);

  const runningRef = useRef(false);

  const abortRef = useRef<AbortController | null>(null);

  // Check backend health on demand instead of continuously polling.
  // This allows Azure Container Apps to scale to zero when idle.
  useEffect(() => {
    const controller = new AbortController();
    let checking = false;

    async function checkHealth() {
      if (checking || controller.signal.aborted) return;

      checking = true;

      try {
        const response = await fetch(
          `${API_BASE_URL}/health`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          throw new Error("Backend unavailable");
        }

        const health = await response.json();

        if (controller.signal.aborted) return;

        setConnection(
          health.status === "healthy"
            ? "connected"
            : "offline"
        );

        setMcpAvailable(
          health.mcp_server === true
        );
      } catch {
        if (!controller.signal.aborted) {
          setConnection("offline");
          setMcpAvailable(null);
        }
      } finally {
        checking = false;
      }
    }

    function refreshHealth() {
      void checkHealth();
    }

    // Initial connection check.
    void checkHealth();

    // Refresh when the user returns or reconnects.
    window.addEventListener("focus", refreshHealth);
    window.addEventListener("online", refreshHealth);

    return () => {
      window.removeEventListener("focus", refreshHealth);
      window.removeEventListener("online", refreshHealth);
      controller.abort();
    };
  }, []);

  // Cancel an unfinished query when leaving the page.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Start a fresh conversation.
  const newResearch = useCallback(() => {
    if (runningRef.current) return;

    setMessages([]);
    setThreadId(newThreadId());
  }, []);

  // Update only the relevant assistant message.
  const updateMessage = useCallback(
    (
      id: string,
      update: (message: ChatMessage) => ChatMessage
    ) => {
      setMessages((previous) =>
        previous.map((message) =>
          message.id === id
            ? update(message)
            : message
        )
      );
    },
    []
  );

  // Send a research question to the FastAPI backend.
  const sendQuestion = useCallback(
    async (question: string) => {
      const text = question.trim();

      if (!text || runningRef.current) return;
      if (text.length > 2000) return;

      runningRef.current = true;

      const userMessage: ChatMessage = {
        id: newThreadId(),
        role: "user",
        content: text,
        citations: [],
        streaming: false,
      };

      const assistantId = newThreadId();

      const assistantMessage: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: "",
        citations: [],
        streaming: true,
      };

      setMessages((previous) => [
        ...previous,
        userMessage,
        assistantMessage,
      ]);

      setIsStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        await streamQuery({
          question: text,
          ticker,
          threadId,
          signal: controller.signal,

          onToken: (token) => {
            updateMessage(assistantId, (message) => ({
              ...message,
              content: message.content + token,
            }));
          },

          onSources: (citations) => {
            updateMessage(assistantId, (message) => ({
              ...message,
              citations,
            }));
          },

          onVerification: (verification) => {
            updateMessage(assistantId, (message) => ({
              ...message,
              verification,
            }));
          },

          onMeta: (meta) => {
            updateMessage(assistantId, (message) => ({
              ...message,
              meta,
            }));
          },

          onDone: () => {
            updateMessage(assistantId, (message) => ({
              ...message,
              streaming: false,
            }));
          },

          onError: (error) => {
            updateMessage(assistantId, (message) => ({
              ...message,
              error,
              streaming: false,
            }));
          },
        });
      } catch (error) {
        updateMessage(assistantId, (message) => ({
          ...message,
          error:
            error instanceof Error
              ? error.message
              : "Unexpected request failure.",
          streaming: false,
        }));
      } finally {
        updateMessage(assistantId, (message) => ({
          ...message,
          streaming: false,
        }));

        abortRef.current = null;
        runningRef.current = false;
        setIsStreaming(false);
      }
    },
    [ticker, threadId, updateMessage]
  );

  // Suggested questions follow the selected company.
  const company = ticker
    ? COMPANY_NAMES[ticker]
    : null;

  const exampleQuestions = company
    ? [
        `What was ${company}'s total revenue in its most recent fiscal year?`,
        `What were ${company}'s major business risks in its latest 10-K filing?`,
        `What are ${company}'s main business segments?`,
      ]
    : DEFAULT_QUESTIONS;

  return (
    <main className="min-h-screen bg-background">

      <div className="flex min-h-screen flex-col md:h-screen md:flex-row md:overflow-hidden">

        {/* LEFT SIDEBAR */}

        <aside className="shrink-0 bg-sidebar p-4 text-sidebar-foreground md:w-64 md:overflow-y-auto [scrollbar-width:thin]">

          <div className="text-xl font-bold tracking-tight text-white">
            Financial Intelligence
          </div>

          <p className="mt-1 text-sm text-slate-400">
            SEC Filing Research
          </p>

          <button
            type="button"
            onClick={newResearch}
            disabled={isStreaming}
            className="mt-4 w-full rounded-lg bg-white px-4 py-3 text-sm font-semibold text-sidebar transition-colors hover:bg-slate-200 disabled:opacity-50"
          >
            + New Research
          </button>

          <div className="mt-5">
            <CompanySelect
              value={ticker}
              onChange={setTicker}
              disabled={isStreaming}
            />
          </div>

          <div className="mt-5 border-t border-slate-700 pt-4">

            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Research coverage
            </h2>

            <div className="mt-4 grid grid-cols-2 gap-3">

              <div className="rounded-lg bg-sidebar-surface p-3">
                <p className="text-xl font-bold text-white">
                  5
                </p>
                <p className="text-xs text-slate-400">
                  Companies
                </p>
              </div>

              <div className="rounded-lg bg-sidebar-surface p-3">
                <p className="text-xl font-bold text-white">
                  4,879
                </p>
                <p className="text-xs text-slate-400">
                  Chunks
                </p>
              </div>

              <div className="col-span-2 rounded-lg bg-sidebar-surface p-3">
                <p className="text-xl font-bold text-white">
                  6,210
                </p>
                <p className="text-xs text-slate-400">
                  Structured XBRL facts
                </p>
              </div>

            </div>

          </div>

        </aside>

        {/* MAIN RESEARCH WORKSPACE */}

        <section className="flex min-h-0 min-w-0 flex-1 flex-col">

          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-6 py-4">

            <div>
              <h1 className="text-lg font-semibold">
                Research Workspace
              </h1>

              <p className="text-xs text-muted">
                Scope: {company ?? "All companies"}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">

              <span
                role="status"
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  connection === "connected"
                    ? "bg-emerald-100 text-emerald-800"
                    : connection === "offline"
                      ? "bg-red-100 text-red-800"
                      : "bg-slate-100 text-slate-600"
                }`}
              >
                {connection === "connected"
                  ? "● Backend connected"
                  : connection === "offline"
                    ? "● Backend offline"
                    : "● Connecting..."}
              </span>

              {connection === "connected" && (
                <span className="rounded-full bg-background px-3 py-1 text-xs text-muted">
                  {mcpAvailable
                    ? "MCP available"
                    : "Direct fallback available"}
                </span>
              )}

            </div>

          </header>

          {/* CONVERSATION AREA */}

          <div className="min-h-0 flex-1 overflow-y-auto">

            {messages.length === 0 ? (

              <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center px-6 py-12">

                <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
                  Financial research,
                  grounded in evidence.
                </h2>

                <p className="mt-4 text-muted">
                  Analyze financial performance, explore business
                  risks and retrieve evidence from annual SEC filings.
                </p>

                <div className="mt-8">

                  <h3 className="mb-3 text-sm font-semibold">
                    Suggested research questions
                  </h3>

                  <div className="space-y-3">
                    {exampleQuestions.map((question) => (
                      <button
                        key={question}
                        type="button"
                        onClick={() => void sendQuestion(question)}
                        disabled={isStreaming}
                        className="flex w-full items-center justify-between gap-4 rounded-xl border border-border bg-surface p-4 text-left text-sm transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
                      >
                        <span>{question}</span>
                        <span aria-hidden="true">↗</span>
                      </button>
                    ))}
                  </div>

                </div>

              </div>

            ) : (

              <MessageList messages={messages} />

            )}

          </div>

          {/* QUESTION INPUT */}

          <footer className="border-t border-border bg-background px-4 py-2 md:px-8">

            <div className="mx-auto max-w-5xl">

              <ChatInput
                onSend={(question) => void sendQuestion(question)}
                disabled={isStreaming}
              />

              <p className="mt-3 text-center text-xs text-muted">
                AI-generated financial research. Verify important
                conclusions against the original SEC filings.
              </p>

            </div>

          </footer>

        </section>

      </div>

    </main>
  );
}