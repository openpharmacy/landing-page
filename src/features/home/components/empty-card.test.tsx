import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EmptyCard } from "./empty-card";

const props = {
  iconSrc: "/icons/home/capsule.svg",
  title: "No repeats yet",
  text: "Add a script to see medications you can get again.",
};

describe("EmptyCard", () => {
  it("puts the icon beside the text by default", () => {
    const { container } = render(<EmptyCard {...props} />);
    expect(container.firstChild).toHaveClass("items-center");
    expect(container.firstChild).not.toHaveClass("flex-col");
    expect(screen.getByText(props.text)).toHaveClass("w-[213px]");
  });

  it("stacks the icon above the title when asked", () => {
    const { container } = render(<EmptyCard {...props} stacked />);
    const card = container.firstElementChild!;
    expect(card).toHaveClass("flex-col", "items-start");
    expect(card.firstElementChild?.tagName).toBe("IMG");
    expect(card.lastElementChild).toHaveTextContent(props.title);
    expect(screen.getByText(props.text)).not.toHaveClass("w-[213px]");
  });
});
