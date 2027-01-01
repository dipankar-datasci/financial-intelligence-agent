export const THREAD_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

export function sanitizeThreadId(raw: string): string {
  const cleaned = raw
    .replace(/[^A-Za-z0-9_-]/g, "_")
    .slice(0, 64);

  return cleaned.length >= 8
    ? cleaned
    : cleaned.padEnd(8, "x");
}

export function newThreadId(): string {
  const c: Crypto | undefined =
    typeof globalThis !== "undefined"
      ? globalThis.crypto
      : undefined;

  if (c && typeof c.randomUUID === "function") {
    return sanitizeThreadId(c.randomUUID());
  }

  if (c && typeof c.getRandomValues === "function") {
    const bytes = c.getRandomValues(new Uint8Array(16));

    return sanitizeThreadId(
      Array.from(bytes, (b) =>
        b.toString(16).padStart(2, "0")
      ).join("")
    );
  }

  return sanitizeThreadId(
    `${Date.now().toString(36)}${Math.random()
      .toString(36)
      .slice(2)}${Math.random()
      .toString(36)
      .slice(2)}`
  );
}