"use client";

import { useEffect, useRef } from "react";

import Message, {
  type ChatMessage,
} from "@/components/Message";

interface MessageListProps {
  messages: ChatMessage[];
}

export default function MessageList({
  messages,
}: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: "auto",
      block: "end",
    });
  }, [messages]);

  return (
    <div
      className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 md:px-8"
      aria-label="Research conversation"
      role="log"
      aria-live="off"
    >
      {messages.map((message) => (
        <Message
          key={message.id}
          message={message}
        />
      ))}

      <div ref={bottomRef} />
    </div>
  );
}