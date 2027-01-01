import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";

import Message, {
  type ChatMessage,
} from "@/components/Message";


function renderAnswer(
  content: string,
  extra: Partial<ChatMessage> = {}
) {
  return render(
    <Message
      message={{
        id: "test-message",
        role: "assistant",
        content,
        citations: [],
        streaming: false,
        ...extra,
      }}
    />
  );
}


describe("Financial answer Markdown rendering", () => {

  it("renders headings and bold financial figures", () => {
    renderAnswer(
      "## Revenue Analysis\n\n" +
      "Apple reported **$478,834 million**."
    );

    expect(
      screen.getByRole("heading", {
        name: "Revenue Analysis",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText("$478,834 million").tagName
    ).toBe("STRONG");
  });


  it("renders financial comparison tables", () => {
    renderAnswer(
      "| Company | Revenue |\n" +
      "|---|---:|\n" +
      "| Apple | $478,834 million |\n" +
      "| Microsoft | $331,839 million |"
    );

    expect(
      screen.getByRole("table")
    ).toBeInTheDocument();

    expect(
      screen.getByRole("columnheader", {
        name: "Revenue",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("cell", {
        name: "$478,834 million",
      })
    ).toBeInTheDocument();
  });


  it("renders structured financial risk lists", () => {
    renderAnswer(
      "- Supply chain disruption\n" +
      "- Regulatory uncertainty\n" +
      "- Foreign exchange risk"
    );

    expect(
      screen.getByRole("list")
    ).toBeInTheDocument();

    expect(
      screen.getAllByRole("listitem")
    ).toHaveLength(3);
  });


  it("preserves approximation symbols in financial answers", () => {
    const { container } = renderAnswer(
      "Estimated revenue ranges from ~$5B to ~$7B."
    );

    expect(container.querySelector("del")).toBeNull();

    expect(
      screen.getByText(
        "Estimated revenue ranges from ~$5B to ~$7B."
      )
    ).toBeInTheDocument();
  });

});


describe("Financial answer rendering security", () => {

  it("does not render raw script elements", () => {
    const { container } = renderAnswer(
      '<script>alert("unsafe")</script>'
    );

    expect(
      container.querySelector("script")
    ).toBeNull();
  });


  it("does not create executable javascript links", () => {
    const { container } = renderAnswer(
      "[Unsafe link](javascript:alert%281%29)"
    );

    expect(
      container.querySelector("a")
    ).toBeNull();

    expect(
      screen.getByText("Unsafe link")
    ).toBeInTheDocument();
  });


  it("does not load model-generated remote images", () => {
    const { container } = renderAnswer(
      "![Financial chart](https://example.com/chart.png)"
    );

    expect(
      container.querySelector("img")
    ).toBeNull();

    expect(
      screen.getByText("Financial chart")
    ).toBeInTheDocument();
  });


  it("renders safe links with external link protections", () => {
    renderAnswer(
      "[SEC EDGAR](https://www.sec.gov/edgar/search/)"
    );

    const link = screen.getByRole("link", {
      name: "SEC EDGAR",
    });

    expect(link).toHaveAttribute(
      "href",
      "https://www.sec.gov/edgar/search/"
    );

    expect(link).toHaveAttribute(
      "target",
      "_blank"
    );

    expect(link).toHaveAttribute(
      "rel",
      "noopener noreferrer"
    );
  });

});