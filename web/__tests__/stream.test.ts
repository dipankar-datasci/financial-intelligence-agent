import {
  describe,
  it,
  expect,
  vi,
  afterEach,
} from "vitest";

import { streamQuery } from "@/lib/api";


function mockResponse(parts: string[]): Response {
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const part of parts) {
        controller.enqueue(encoder.encode(part));
      }

      controller.close();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
    },
  });
}


function callbacks() {
  return {
    onToken: vi.fn(),
    onSources: vi.fn(),
    onVerification: vi.fn(),
    onMeta: vi.fn(),
    onDone: vi.fn(),
    onError: vi.fn(),
  };
}


function mockFetch(parts: string[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => mockResponse(parts))
  );
}


afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});


describe("Streaming reliability", () => {

  it("reconstructs SSE events split across network chunks", async () => {
    mockFetch([
      'data: {"type":"token","te',
      'xt":"Apple revenue"}\n',
      '\ndata: {"type":"done"}\n\n',
    ]);

    const cb = callbacks();

    await streamQuery({
      question: "Apple revenue?",
      ticker: "AAPL",
      ...cb,
    });

    expect(cb.onToken).toHaveBeenCalledWith(
      "Apple revenue"
    );

    expect(cb.onDone).toHaveBeenCalledTimes(1);

    expect(cb.onError).not.toHaveBeenCalled();
  });


  it("ignores SSE keepalive comments", async () => {
    mockFetch([
      ": keepalive\n\n",
      'data: {"type":"token","text":"Revenue"}\n\n',
      'data: {"type":"done"}\n\n',
    ]);

    const cb = callbacks();

    await streamQuery({
      question: "Revenue?",
      ticker: null,
      ...cb,
    });

    expect(cb.onToken).toHaveBeenCalledTimes(1);

    expect(cb.onToken).toHaveBeenCalledWith(
      "Revenue"
    );

    expect(cb.onDone).toHaveBeenCalledTimes(1);
  });


  it("reports an incomplete stream as an error", async () => {
    mockFetch([
      'data: {"type":"token","text":"Incomplete answer"}\n\n',
    ]);

    const cb = callbacks();

    await streamQuery({
      question: "Revenue?",
      ticker: null,
      ...cb,
    });

    expect(cb.onError).toHaveBeenCalledWith(
      "The response ended before completion. Please try again."
    );

    expect(cb.onDone).not.toHaveBeenCalled();
  });


  it("ignores additional events after completion", async () => {
    mockFetch([
      'data: {"type":"done"}\n\n',
      'data: {"type":"token","text":"Unexpected token"}\n\n',
      'data: {"type":"done"}\n\n',
    ]);

    const cb = callbacks();

    await streamQuery({
      question: "Revenue?",
      ticker: null,
      ...cb,
    });

    expect(cb.onDone).toHaveBeenCalledTimes(1);

    expect(cb.onToken).not.toHaveBeenCalled();

    expect(cb.onError).not.toHaveBeenCalled();
  });


  it("does not report success after a terminal error", async () => {
    mockFetch([
      'data: {"type":"error","message":"Backend failure"}\n\n',
      'data: {"type":"done"}\n\n',
    ]);

    const cb = callbacks();

    await streamQuery({
      question: "Revenue?",
      ticker: null,
      ...cb,
    });

    expect(cb.onError).toHaveBeenCalledWith(
      "Backend failure"
    );

    expect(cb.onError).toHaveBeenCalledTimes(1);

    expect(cb.onDone).not.toHaveBeenCalled();
  });

});