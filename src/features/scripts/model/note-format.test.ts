import { describe, expect, it } from "vitest";

import { noteSpans, toggleMark } from "./note-format";

describe("noteSpans", () => {
  it("reads bold, italic and underline marks", () => {
    expect(noteSpans("Take **with food** _daily_ __before 9am__")).toEqual([
      { text: "Take " },
      { text: "with food", bold: true },
      { text: " " },
      { text: "daily", italic: true },
      { text: " " },
      { text: "before 9am", underline: true },
    ]);
  });

  it("reads marks inside each other", () => {
    expect(noteSpans("**_very_ important**")).toEqual([
      { text: "very", bold: true, italic: true },
      { text: " important", bold: true },
    ]);
  });

  it("leaves lone or unclosed marks as typed", () => {
    for (const line of [
      "2 * 3 tablets",
      "with_food_now",
      "**open",
      "_ spaced _",
      "a__b__c",
      "** **",
    ]) {
      expect(noteSpans(line)).toEqual([{ text: line }]);
    }
  });

  it("keeps a bullet inside a bold line", () => {
    expect(noteSpans("**• Take with food**")).toEqual([
      { text: "• Take with food", bold: true },
    ]);
  });
});

describe("toggleMark", () => {
  it("wraps the selection and keeps it selected", () => {
    expect(toggleMark("Take with food", 5, 14, "**")).toEqual({
      value: "Take **with food**",
      start: 5,
      end: 18,
    });
  });

  it("leaves spaces at the edges outside the marks", () => {
    expect(toggleMark("Take with food ", 4, 15, "_").value).toBe(
      "Take _with food_ ",
    );
  });

  it("takes the marks off when they are already there", () => {
    expect(toggleMark("Take **with food**", 7, 16, "**")).toEqual({
      value: "Take with food",
      start: 5,
      end: 14,
    });
    expect(toggleMark("a __b__ c", 4, 5, "__").value).toBe("a b c");
  });

  it("does not read an underline as italic", () => {
    expect(toggleMark("a __b__ c", 4, 5, "_").value).toBe("a ___b___ c");
  });

  it("marks each selected line on its own", () => {
    const text = "• Take with food\n\n• Monitor sugar";
    expect(toggleMark(text, 0, text.length, "**").value).toBe(
      "**• Take with food**\n\n**• Monitor sugar**",
    );
  });

  it("leaves an empty pair with the caret inside when nothing is selected", () => {
    expect(toggleMark("Take ", 5, 5, "__")).toEqual({
      value: "Take ____",
      start: 7,
      end: 7,
    });
  });
});
