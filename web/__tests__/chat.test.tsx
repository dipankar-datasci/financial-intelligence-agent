import { render, screen, fireEvent, act } from "@testing-library/react";
import {
  describe,
  it,
  expect,
  vi,
  afterEach,
} from "vitest";

import Home from "@/app/page";

interface QueryBody {
  question: string;
  ticker: string | null;
  thread_id?: string;
}

function sseResponse(events: object[]): Response {
  const body = events
    .map((event) => `data: ${JSON.stringify(event)}\n\n`)
    .join("");

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
    },
  });
}

function installFetch(
  respond: (body: QueryBody, index: number) => Response
) {
  const requests: QueryBody[] = [];

  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);

      if (url.endsWith("/health")) {
        return new Response(
          JSON.stringify({
            status: "healthy",
            mcp_server: true,
          }),
          { status: 200 }
        );
      }

      if (url.endsWith("/query/stream")) {
        const body = JSON.parse(
          init?.body as string
        ) as QueryBody;

        requests.push(body);

        return respond(body, requests.length);
      }

      throw new Error(`Unexpected request: ${url}`);
    })
  );

  return requests;
}

function send(question: string) {
  fireEvent.change(
    screen.getByRole("textbox", {
      name: "Research question",
    }),
    { target: { value: question } }
  );

  fireEvent.click(
    screen.getByRole("button", {
      name: "Send question →",
    })
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});


describe("Financial research dashboard", () => {

  it("shows backend and MCP connection status", async () => {
    installFetch(() => sseResponse([]));

    render(<Home />);

    expect(
      await screen.findByText("● Backend connected")
    ).toBeInTheDocument();

    expect(
      screen.getByText("MCP available")
    ).toBeInTheDocument();
  });


  it("checks backend health without continuous polling", async () => {
    vi.useFakeTimers();

    try {
      installFetch(() => sseResponse([]));

      function healthRequestCount() {
        return vi.mocked(fetch).mock.calls.filter(
          ([input]) => String(input).endsWith("/health")
        ).length;
      }

      await act(async () => {
        render(<Home />);
      });

      expect(healthRequestCount()).toBe(1);

      // Simulate two minutes of inactivity.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(120000);
      });

      // No additional background health requests.
      expect(healthRequestCount()).toBe(1);

      // Simulate the user returning to the browser window.
      await act(async () => {
        window.dispatchEvent(new Event("focus"));
      });

      expect(healthRequestCount()).toBe(2);

      // Simulate the internet connection returning.
      await act(async () => {
        window.dispatchEvent(new Event("online"));
      });

      expect(healthRequestCount()).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });


  it("disables submission for an empty question", () => {
    installFetch(() => sseResponse([]));

    render(<Home />);

    expect(
      screen.getByRole("button", {
        name: "Send question →",
      })
    ).toBeDisabled();
  });


  it("sends the selected ticker and displays the streamed answer", async () => {
    const requests = installFetch(() =>
      sseResponse([
        {
          type: "token",
          text: "Apple's iPhone revenue was ",
        },
        {
          type: "token",
          text: "$254,098 million.",
        },
        {
          type: "sources",
          items: [
            {
              ticker: "AAPL",
              source: "AAPL_10K_fact_271",
              chunk_idx: "fact_271",
              cited: true,
            },
          ],
        },
        {
          type: "verification",
          status: "verified",
          n_claims: 1,
          n_figures: 1,
          n_supported: 1,
        },
        {
          type: "meta",
          latency_ms: 8280,
          llm_calls: 3,
          input_tokens: 3626,
          output_tokens: 139,
          cost_usd: 0.001115,
          backend: "mcp",
          tools: {
            lookup_financial_fact: 1,
          },
          tool_ms_total: 5340,
          trace_id: "test-trace",
          thread_turns: 0,
        },
        { type: "done" },
      ])
    );

    render(<Home />);

    fireEvent.click(
      screen.getByRole("button", {
        name: /AAPL Apple/i,
      })
    );

    send("What was Apple's iPhone revenue in FY2026?");

    expect(
      await screen.findByText(
        "Apple's iPhone revenue was $254,098 million."
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText("Verified answer")
    ).toBeInTheDocument();

    expect(
      screen.getByText("AAPL_10K_fact_271")
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByText("Execution details")
    );

    expect(screen.getByText("3,765")).toBeInTheDocument();
    expect(screen.getByText("8.28s")).toBeInTheDocument();
    expect(screen.getByText("$0.001115")).toBeInTheDocument();

    expect(requests[0].ticker).toBe("AAPL");
    expect(requests[0].thread_id).toBeTruthy();
  });


  it("reuses the same thread for follow-ups and creates a new one for New Research", async () => {
    const requests = installFetch((_body, index) =>
      sseResponse([
        {
          type: "token",
          text: `Research answer ${index}`,
        },
        { type: "done" },
      ])
    );

    render(<Home />);

    send("What was Apple's revenue?");

    await screen.findByText("Research answer 1");

    send("And in 2025?");

    await screen.findByText("Research answer 2");

    expect(requests[0].thread_id).toBe(
      requests[1].thread_id
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "+ New Research",
      })
    );

    expect(
      screen.queryByText("Research answer 1")
    ).not.toBeInTheDocument();

    send("What was Microsoft's revenue?");

    await screen.findByText("Research answer 3");

    expect(requests[2].thread_id).not.toBe(
      requests[0].thread_id
    );
  });


  it("displays errors returned by the backend", async () => {
    installFetch(() =>
      sseResponse([
        {
          type: "error",
          message: "The agent hit an internal error.",
        },
      ])
    );

    render(<Home />);

    send("What was Apple's revenue?");

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(
      "The agent hit an internal error."
    );
  });


  it("submits a suggested research question", async () => {
    const requests = installFetch(() =>
      sseResponse([
        {
          type: "token",
          text: "Suggested question answer.",
        },
        { type: "done" },
      ])
    );

    render(<Home />);

    const question =
      "What was Apple's iPhone revenue in fiscal year 2026?";

    fireEvent.click(
      screen.getByRole("button", {
        name: question,
      })
    );

    expect(
      await screen.findByText("Suggested question answer.")
    ).toBeInTheDocument();

    expect(requests[0].question).toBe(question);

    expect(requests[0].ticker).toBeNull();
  });

});