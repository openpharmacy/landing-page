import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PRIVACY_POLICY } from "../data/privacy-policy";
import { TERMS_OF_USE } from "../data/terms-of-use";
import { LegalPage } from "./legal-page";

function headingLevels() {
  return screen.getAllByRole("heading").map((h) => Number(h.tagName.slice(1)));
}

describe("LegalPage", () => {
  it("shows the Terms of Use with its title and company, and no date it does not state", () => {
    render(<LegalPage doc={TERMS_OF_USE} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "OpenPharmacy Terms of Use",
    );
    expect(
      screen.getByText("EASY AS HEALTH PTY LTD ACN 673 356 977"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Last updated/)).toBeNull();
  });

  it("shows the date the Privacy Policy states", () => {
    render(<LegalPage doc={PRIVACY_POLICY} />);
    expect(screen.getByText("3 December 2026")).toHaveAttribute(
      "datetime",
      "2026-12-03",
    );
  });

  it("has one h1 and never skips a heading level", () => {
    for (const doc of [TERMS_OF_USE, PRIVACY_POLICY]) {
      const { unmount } = render(<LegalPage doc={doc} />);
      const levels = headingLevels();
      expect(levels.filter((l) => l === 1)).toHaveLength(1);
      expect(levels[0]).toBe(1);
      levels.forEach((level, i) => {
        if (i > 0) expect(level - levels[i - 1]).toBeLessThanOrEqual(1);
      });
      unmount();
    }
  });

  it("shows the clause numbers as written and anchors each clause", () => {
    render(<LegalPage doc={TERMS_OF_USE} />);
    const termination = screen.getByRole("heading", {
      level: 2,
      name: "17. Termination",
    });
    expect(termination).toHaveAttribute("id", "clause-17");
    expect(
      screen.getByRole("heading", {
        level: 3,
        name: "17.1 Termination by either party",
      }),
    ).toHaveAttribute("id", "clause-17-1");
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(19);
  });

  it("links cross-references to their clause on the page", () => {
    const { container } = render(<LegalPage doc={TERMS_OF_USE} />);
    const links = screen.getAllByRole("link", { name: "clause 16" });
    expect(links).toHaveLength(3);
    for (const link of links)
      expect(link).toHaveAttribute("href", "#clause-16");
    for (const link of container.querySelectorAll('a[href^="#"]')) {
      const id = link.getAttribute("href")!.slice(1);
      expect(container.querySelector(`[id="${id}"]`)).not.toBeNull();
    }
  });

  it("links the email address and opens the website in a new tab", () => {
    render(<LegalPage doc={TERMS_OF_USE} />);
    expect(
      screen.getByRole("link", { name: "hello@openpharmacy.com" }),
    ).toHaveAttribute("href", "mailto:hello@openpharmacy.com");
    const site = screen.getByRole("link", {
      name: "https://www.openpharmacy.com/",
    });
    expect(site).toHaveAttribute("target", "_blank");
    expect(site).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("keeps the bold defined terms and the italic Act names", () => {
    render(<LegalPage doc={TERMS_OF_USE} />);
    expect(screen.getByText("Event of Force Majeure").tagName).toBe("STRONG");
    expect(screen.getByText("Privacy Act 1988").tagName).toBe("EM");
  });

  it("shows the lettered items with their labels, inner lists inside", () => {
    render(<LegalPage doc={PRIVACY_POLICY} />);
    const section = screen
      .getByRole("heading", {
        name: "7.1 Who we share your Personal Information with?",
      })
      .closest("section")!;
    const [outer] = within(section).getAllByRole("list");
    const items = within(outer).getAllByRole("listitem");
    expect(items.map((li) => li.firstElementChild?.textContent)).toEqual([
      "(a)",
      "(b)",
      "(c)",
      "(d)",
      "(i)",
      "(ii)",
      "(iii)",
      "(iv)",
    ]);
    expect(within(items[3]).getAllByRole("listitem")).toHaveLength(4);
  });

  it("lists the Privacy Policy's contact details", () => {
    render(<LegalPage doc={PRIVACY_POLICY} />);
    expect(screen.getByText("3 December 2026")).toHaveAttribute(
      "datetime",
      "2026-12-03",
    );
    expect(
      screen.getByRole("link", { name: "enquiries@oaic.gov.au" }),
    ).toHaveAttribute("href", "mailto:enquiries@oaic.gov.au");
    const terms = screen.getAllByRole("term").map((t) => t.textContent);
    expect(terms).toEqual(["Email:", "Post:", "Email:", "Telephone:", "Post:"]);
    expect(screen.getByText("Sydney NSW 2001")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "7.2" })).toHaveAttribute(
      "href",
      "#clause-7-2",
    );
  });
});
