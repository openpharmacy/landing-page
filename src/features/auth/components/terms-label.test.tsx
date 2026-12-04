import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TermsLabel } from "./terms-label";

describe("TermsLabel", () => {
  it("opens the documents in a new tab, so the form keeps what was typed", () => {
    render(<TermsLabel htmlFor="terms" />);
    for (const [name, href] of [
      ["Terms of Use", "/terms"],
      ["Privacy Policy", "/privacy"],
    ]) {
      const link = screen.getByRole("link", { name });
      expect(link).toHaveAttribute("href", href);
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });
});
