/**
 * Typed client for the financial intelligence agent streaming endpoint.
 *
 * Sends POST requests to /query/stream and processes Server-Sent Events
 * using fetch and ReadableStream.
 */

import { API_BASE_URL } from "./config";

// ── Backend event contract ──────────────────────────────────────

export interface Citation {
  ticker: string;
  chunk_idx: string;
  source: string;
  cited?: boolean;
}

export interface TokenEvent {
  type: "token";
  text: string;
}

export interface SourcesEvent {
  type: "sources";
  items: Citation[];
}

// Execution metrics returned by the backend.

export interface AnswerMeta {
  latency_ms: number | null;
  llm_calls: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cost_usd: number | null;
  tools: Record<string, number>;
  tool_ms_total: number | null;
  trace_id: string | null;
  backend?: string;
  thread_id?: string;
  thread_turns?: number;
}

export interface MetaEvent extends AnswerMeta {
  type: "meta";
}

// Answer verification contract.

export interface VerificationFailure {
  check: string;
  claim: string;
  detail: string;
}

export interface AnswerVerification {
  status: "verified" | "unverified" | "refused" | "skipped";
  mode?: string;
  n_claims?: number;
  n_figures?: number;
  n_supported?: number;
  failures?: VerificationFailure[];
  cited?: string[];
  not_disclosed?: boolean;
  attempts?: number;
  repaired?: boolean;
  error?: string | null;
  reason?: string;
}

export interface VerificationEvent extends AnswerVerification {
  type: "verification";
}

export interface DoneEvent {
  type: "done";
}

export interface ErrorEvent {
  type: "error";
  message: string;
}

// All supported backend SSE event types.

export type StreamEvent =
  | TokenEvent
  | SourcesEvent
  | VerificationEvent
  | MetaEvent
  | DoneEvent
  | ErrorEvent;

// ── Streaming request configuration ────────────────────────────

export interface StreamQueryOptions {
  question: string;
  ticker: string | null;
  threadId?: string | null;

  onToken: (text: string) => void;

  onSources: (items: Citation[]) => void;

  onVerification?: (
    verification: AnswerVerification
  ) => void;

  onMeta?: (meta: AnswerMeta) => void;

  onDone: () => void;

  onError: (message: string) => void;

  signal?: AbortSignal;
}

// ── Streaming API client ────────────────────────────────────────

/**
 * Opens a streaming research request and dispatches backend events
 * to the appropriate frontend callbacks.
 *
 * Transport failures and interrupted streams are reported through
 * onError rather than being treated as successful completion.
 */

export async function streamQuery(
  opts: StreamQueryOptions
): Promise<void> {
  const {
    question,
    ticker,
    threadId,
    onToken,
    onSources,
    onVerification,
    onMeta,
    onDone,
    onError,
    signal,
  } = opts;

  let res: Response;

  // Send the request to FastAPI.

  try {
    res = await fetch(`${API_BASE_URL}/query/stream`, {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
      },

      body: JSON.stringify(
        threadId
          ? {
              question,
              ticker,
              thread_id: threadId,
            }
          : {
              question,
              ticker,
            }
      ),

      signal,
    });
  } catch (err) {
    if (signal?.aborted) return;

    onError(
      err instanceof Error
        ? err.message
        : "Network error"
    );

    return;
  }

  // Validate the HTTP response.

  if (!res.ok || !res.body) {
    onError(
      `Request failed (${res.status} ${res.statusText})`
    );

    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();

  let buffer = "";
  let doneEmitted = false;

  // Dispatch a parsed backend event.

  const dispatch = (payload: string) => {

    // Ignore additional events after completion or failure.
    if (doneEmitted) return;

    let evt: StreamEvent;

    try {
      evt = JSON.parse(payload) as StreamEvent;
    } catch {
      // Ignore malformed JSON events.
      return;
    }

    switch (evt.type) {

      case "token":
        onToken(evt.text);
        break;

      case "sources":
        onSources(evt.items);
        break;

      case "verification": {
        const {
          type: _vtype,
          ...verification
        } = evt;

        void _vtype;

        onVerification?.(verification);
        break;
      }

      case "meta": {
        const {
          type: _type,
          ...meta
        } = evt;

        void _type;

        onMeta?.(meta);
        break;
      }

      case "done":
        doneEmitted = true;
        onDone();
        break;

      case "error":
        doneEmitted = true;
        onError(evt.message);
        break;
    }
  };

  try {

    // Read incoming network chunks.
    // Complete SSE events are separated by a blank line.

    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      buffer += decoder.decode(value, {
        stream: true,
      });

      let sep: number;

      while ((sep = buffer.indexOf("\n\n")) !== -1) {

        const rawEvent = buffer.slice(0, sep);

        buffer = buffer.slice(sep + 2);

        const data = rawEvent
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.replace(/^data:\s?/, ""))
          .join("\n");

        // Keepalive comments do not contain data.
        if (data) {
          dispatch(data);
        }
      }
    }

    // An interrupted stream must not be considered successful.

    if (!doneEmitted && !signal?.aborted) {
      onError(
        "The response ended before completion. Please try again."
      );
    }

  } catch (err) {

    // Cancellation is intentional and should not display an error.

    if (
      signal?.aborted ||
      (err instanceof DOMException &&
        err.name === "AbortError")
    ) {
      return;
    }

    // Do not report another failure after a terminal event.

    if (doneEmitted) return;

    onError(
      err instanceof Error
        ? err.message
        : "Stream error"
    );

  } finally {

    // Release the stream reader lock.

    reader.releaseLock();
  }
}