import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";

import Message, {
  type ChatMessage,
} from "@/components/Message";


function renderMessage(
  extra: Partial<ChatMessage> = {}
) {
  return render(
    <Message
      message={{
        id: "verification-test",
        role: "assistant",
        content: "Financial research answer.",
        citations: [],
        streaming: false,
        ...extra,
      }}
    />
  );
}


describe("Answer verification states", () => {

  it("displays supported figures for verified answers", () => {
    renderMessage({
      verification: {
        status: "verified",
        n_claims: 2,
        n_figures: 2,
        n_supported: 2,
      },
    });

    expect(
      screen.getByText("Verified answer")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Supported figures: 2/2")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Claims checked: 2")
    ).toBeInTheDocument();
  });


  it("flags unverified answers and displays failure details", () => {
    renderMessage({
      verification: {
        status: "unverified",
        n_figures: 1,
        n_supported: 0,
        failures: [
          {
            check: "unsupported_figure",
            claim: "Revenue was $300 billion.",
            detail: "Figure not supported by evidence.",
          },
        ],
      },
    });

    expect(
      screen.getByText("Unverified answer")
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "Figure not supported by evidence."
      )
    ).toBeInTheDocument();
  });


  it("displays withheld answers without marking them verified", () => {
    renderMessage({
      content: "I could not verify this answer.",
      verification: {
        status: "refused",
        mode: "strict",
      },
    });

    expect(
      screen.getByText("Answer withheld")
    ).toBeInTheDocument();

    expect(
      screen.getByText("I could not verify this answer.")
    ).toBeInTheDocument();

    expect(
      screen.queryByText("Verified answer")
    ).not.toBeInTheDocument();
  });


  it("clearly marks skipped verification", () => {
    renderMessage({
      verification: {
        status: "skipped",
        mode: "off",
      },
    });

    expect(
      screen.getByText("Verification skipped")
    ).toBeInTheDocument();

    expect(
      screen.queryByText("Verified answer")
    ).not.toBeInTheDocument();
  });


  it("distinguishes cited evidence from retrieved evidence", () => {
    renderMessage({
      citations: [
        {
          ticker: "AAPL",
          chunk_idx: "10",
          source: "AAPL_10K_chunk_10",
          cited: true,
        },
        {
          ticker: "AAPL",
          chunk_idx: "20",
          source: "AAPL_10K_chunk_20",
          cited: false,
        },
      ],
    });

    expect(
      screen.getByText("✓ Cited")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Retrieved")
    ).toBeInTheDocument();

    expect(
      screen.getByText("AAPL_10K_chunk_10")
    ).toBeInTheDocument();

    expect(
      screen.getByText("AAPL_10K_chunk_20")
    ).toBeInTheDocument();
  });


  it("does not mark an execution failure as a verified answer", () => {
    renderMessage({
      error: "Agent execution failed.",
    });

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent(
      "Agent execution failed."
    );

    expect(
      screen.queryByText("Verified answer")
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: "Copy answer",
      })
    ).not.toBeInTheDocument();
  });

});