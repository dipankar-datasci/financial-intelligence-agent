"use client";

import { useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";

const MAX_QUESTION_LENGTH = 2000;

interface ChatInputProps {
  onSend: (question: string) => void;
  disabled?: boolean;
}

export default function ChatInput({
  onSend,
  disabled = false,
}: ChatInputProps) {
  const [question, setQuestion] = useState("");

  const canSubmit =
    !disabled && question.trim().length > 0;

  function sendQuestion() {
    if (!canSubmit) return;

    onSend(question.trim());
    setQuestion("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    sendQuestion();
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLTextAreaElement>
  ) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      sendQuestion();
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-border bg-surface p-3 shadow-sm"
    >
      <textarea
        aria-label="Research question"
        value={question}
        onChange={(event) => setQuestion(event.target.value)}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        maxLength={MAX_QUESTION_LENGTH}
        placeholder="Ask a financial research question..."
        rows={2}
        className="w-full resize-none rounded-lg bg-transparent p-2 text-sm text-foreground placeholder:text-muted focus:outline-none disabled:opacity-50"
      />

      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-2">
        <div className="text-xs text-muted">
          {question.length}/{MAX_QUESTION_LENGTH}
          <span className="ml-3 hidden sm:inline">
            Enter to send · Shift+Enter for new line
          </span>
        </div>

        <button
          type="submit"
          disabled={!canSubmit}
          className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {disabled ? "Researching..." : "Send question →"}
        </button>
      </div>
    </form>
  );
}