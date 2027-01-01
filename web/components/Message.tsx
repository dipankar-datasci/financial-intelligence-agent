"use client";

import { useState } from "react";
import ReactMarkdown, {
  type Components,
  type Options,
} from "react-markdown";
import remarkGfm from "remark-gfm";

import type {
  AnswerMeta,
  AnswerVerification,
  Citation,
} from "@/lib/api";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: Citation[];
  streaming: boolean;
  error?: string;
  meta?: AnswerMeta;
  verification?: AnswerVerification;
}

const remarkPlugins: Options["remarkPlugins"] = [
  [remarkGfm, { singleTilde: false }],
];

const markdownComponents: Components = {
  h1: ({ children }) => (
    <h1 className="mb-3 mt-5 text-xl font-bold">
      {children}
    </h1>
  ),

  h2: ({ children }) => (
    <h2 className="mb-2 mt-4 text-lg font-semibold">
      {children}
    </h2>
  ),

  h3: ({ children }) => (
    <h3 className="mb-2 mt-3 font-semibold">
      {children}
    </h3>
  ),

  p: ({ children }) => (
    <p className="mb-3 last:mb-0">{children}</p>
  ),

  ul: ({ children }) => (
    <ul className="mb-3 list-disc space-y-1 pl-6">
      {children}
    </ul>
  ),

  ol: ({ children }) => (
    <ol className="mb-3 list-decimal space-y-1 pl-6">
      {children}
    </ol>
  ),

  strong: ({ children }) => (
    <strong className="font-semibold">
      {children}
    </strong>
  ),

  a: ({ href, children }) =>
    href ? (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-accent underline"
      >
        {children}
      </a>
    ) : (
      <span>{children}</span>
    ),

  img: ({ alt }) => <span>{alt}</span>,

  table: ({ children }) => (
    <div className="my-4 overflow-x-auto rounded-lg border border-border">
      <table className="w-full border-collapse text-sm">
        {children}
      </table>
    </div>
  ),

  th: ({ children, style }) => (
    <th
      style={style}
      className="border border-border bg-background px-3 py-2 text-left font-semibold"
    >
      {children}
    </th>
  ),

  td: ({ children, style }) => (
    <td
      style={style}
      className="border border-border px-3 py-2"
    >
      {children}
    </td>
  ),
};


function VerificationPanel({
  verification,
}: {
  verification: AnswerVerification;
}) {
  const styles = {
    verified: "border-emerald-200 bg-emerald-50 text-emerald-800",
    unverified: "border-amber-200 bg-amber-50 text-amber-800",
    refused: "border-red-200 bg-red-50 text-red-800",
    skipped: "border-slate-200 bg-slate-50 text-slate-600",
  };

  const labels = {
    verified: "Verified answer",
    unverified: "Unverified answer",
    refused: "Answer withheld",
    skipped: "Verification skipped",
  };

  return (
    <section
      className={`rounded-lg border p-3 ${styles[verification.status]}`}
    >
      <h3 className="text-sm font-semibold">
        {labels[verification.status]}
      </h3>

      <div className="mt-1 text-xs">
        {(verification.n_figures ?? 0) > 0 && (
          <p>
            Supported figures:{" "}
            {verification.n_supported ?? 0}/
            {verification.n_figures}
          </p>
        )}

        {verification.n_claims !== undefined && (
          <p>Claims checked: {verification.n_claims}</p>
        )}

        {verification.repaired && (
          <p>Answer repaired before serving.</p>
        )}

        {verification.failures?.map((failure, index) => (
          <p key={index} className="mt-1">
            {failure.detail}
          </p>
        ))}

        {verification.error && (
          <p>{verification.error}</p>
        )}
      </div>
    </section>
  );
}


function SourcesPanel({
  citations,
}: {
  citations: Citation[];
}) {
  if (citations.length === 0) return null;

  return (
    <section className="border-t border-border pt-4">
      <h3 className="mb-3 text-sm font-semibold">
        Research evidence
      </h3>

      <div className="grid gap-2 sm:grid-cols-2">
        {citations.map((citation, index) => (
          <div
            key={`${citation.source}-${index}`}
            className="rounded-lg border border-border bg-background p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-accent">
                {citation.ticker}
              </span>

              <span
                className={`text-xs ${
                  citation.cited
                    ? "font-medium text-success"
                    : "text-muted"
                }`}
              >
                {citation.cited ? "✓ Cited" : "Retrieved"}
              </span>
            </div>

            <p className="mt-2 break-all font-mono text-xs text-foreground">
              {citation.source}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}


function Metric({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-background p-3">
      <p className="text-xs text-muted">{label}</p>

      <p className="mt-1 break-words text-sm font-semibold">
        {value}
      </p>
    </div>
  );
}


function MetricsPanel({ meta }: { meta: AnswerMeta }) {
  const totalTokens =
    meta.input_tokens !== null &&
    meta.output_tokens !== null
      ? meta.input_tokens + meta.output_tokens
      : null;

  return (
    <details className="rounded-lg border border-border p-3">
      <summary className="cursor-pointer text-sm font-semibold">
        Execution details
      </summary>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Metric
          label="Latency"
          value={
            meta.latency_ms != null
              ? `${(meta.latency_ms / 1000).toFixed(2)}s`
              : "N/A"
          }
        />

        <Metric
          label="Tokens"
          value={totalTokens?.toLocaleString() ?? "N/A"}
        />

        <Metric
          label="Estimated cost"
          value={
            meta.cost_usd != null
              ? `$${meta.cost_usd.toFixed(6)}`
              : "N/A"
          }
        />

        <Metric
          label="Backend"
          value={meta.backend?.toUpperCase() ?? "N/A"}
        />

        <Metric
          label="LLM calls"
          value={String(meta.llm_calls ?? "N/A")}
        />

        <Metric
          label="Input tokens"
          value={String(meta.input_tokens ?? "N/A")}
        />

        <Metric
          label="Output tokens"
          value={String(meta.output_tokens ?? "N/A")}
        />

        <Metric
          label="Tool execution"
          value={
            meta.tool_ms_total != null
              ? `${(meta.tool_ms_total / 1000).toFixed(2)}s`
              : "N/A"
          }
        />
      </div>

      {Object.keys(meta.tools ?? {}).length > 0 && (
        <div className="mt-4">
          <h4 className="text-xs font-semibold">
            Tools used
          </h4>

          <div className="mt-2 flex flex-wrap gap-2">
            {Object.entries(meta.tools).map(([tool, count]) => (
              <span
                key={tool}
                className="rounded-md bg-background px-2 py-1 text-xs text-muted"
              >
                {tool} × {count}
              </span>
            ))}
          </div>
        </div>
      )}

      {meta.trace_id && (
        <p className="mt-4 break-all font-mono text-xs text-muted">
          Trace ID: {meta.trace_id}
        </p>
      )}

      {meta.thread_turns !== undefined && (
        <p className="mt-2 text-xs text-muted">
          Previous conversation turns: {meta.thread_turns}
        </p>
      )}
    </details>
  );
}


export default function Message({
  message,
}: {
  message: ChatMessage;
}) {
  const [copyStatus, setCopyStatus] = useState("");

  async function copyAnswer() {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopyStatus("Copied");
    } catch {
      setCopyStatus("Copy failed");
    }
  }

  if (message.role === "user") {
    return (
      <article className="ml-auto max-w-[85%] rounded-2xl bg-sidebar px-5 py-4 text-white">
        <p className="mb-1 text-xs font-medium text-slate-300">
          Your question
        </p>

        <p className="whitespace-pre-wrap break-words text-sm">
          {message.content}
        </p>
      </article>
    );
  }

  return (
    <article className="min-w-0 space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-accent">
          Financial Intelligence Agent
        </h2>

        {!message.streaming &&
          !message.error &&
          message.content && (
            <button
              type="button"
              onClick={copyAnswer}
              className="rounded-md border border-border px-3 py-1 text-xs hover:bg-background"
            >
              {copyStatus || "Copy answer"}
            </button>
          )}
      </div>

      {message.error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-danger"
        >
          {message.error}
        </p>
      ) : (
        <>
          {message.streaming && !message.content && (
            <p
              role="status"
              className="animate-pulse text-sm text-muted"
            >
              Researching financial filings...
            </p>
          )}

          <div className="min-w-0 break-words text-sm leading-relaxed">
            <ReactMarkdown
              remarkPlugins={remarkPlugins}
              components={markdownComponents}
            >
              {message.content}
            </ReactMarkdown>
          </div>

          {message.streaming && message.content && (
            <span
              role="status"
              className="inline-block animate-pulse text-xs text-accent"
            >
              Receiving answer...
            </span>
          )}

          {message.verification && (
            <VerificationPanel
              verification={message.verification}
            />
          )}

          <SourcesPanel citations={message.citations} />

          {message.meta && (
            <MetricsPanel meta={message.meta} />
          )}
        </>
      )}
    </article>
  );
}