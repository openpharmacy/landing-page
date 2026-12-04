import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import PrivacyPage, { metadata as privacyMetadata } from "./privacy/page";
import TermsPage, { metadata as termsMetadata } from "./terms/page";

describe("/terms and /privacy", () => {
  it("publish the Terms of Use", () => {
    render(<TermsPage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "OpenPharmacy Terms of Use",
    );
    expect(screen.queryByText(/will be published here/)).toBeNull();
    expect(termsMetadata.title).toBe("Terms of Use · Open Pharmacy");
  });

  it("publish the Privacy Policy", () => {
    render(<PrivacyPage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Privacy Policy",
    );
    expect(screen.queryByText(/will be published here/)).toBeNull();
    expect(privacyMetadata.title).toBe("Privacy Policy · Open Pharmacy");
  });
});
