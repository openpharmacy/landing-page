import { describe, expect, it } from "vitest";

import {
  editorSpans,
  fillEditor,
  lineSpans,
  noteSpans,
  noteText,
} from "./note-format";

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

  it("reads marks inside each other, all three included", () => {
    expect(noteSpans("**_very_ important**")).toEqual([
      { text: "very", bold: true, italic: true },
      { text: " important", bold: true },
    ]);
    expect(noteSpans("**___all___**")).toEqual([
      { text: "all", bold: true, underline: true, italic: true },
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
});

describe("noteText", () => {
  it("writes marks around styled words, spaces outside", () => {
    expect(
      noteText([
        { text: "Take " },
        { text: "with food ", bold: true },
        { text: "daily", italic: true, underline: true },
      ]),
    ).toBe("Take **with food** ___daily___");
  });

  it("joins neighbours with the same style and keeps the lines", () => {
    expect(
      noteText([
        { text: "a", bold: true },
        { text: "b", bold: true },
        { text: "\n\n" },
        { text: "c", italic: true },
        { text: "\n" },
      ]),
    ).toBe("**ab**\n\n_c_");
  });

  it("reads back what it writes", () => {
    for (const note of [
      "Take **with food** _daily_ __before 9am__",
      "**___all three___** and plain",
      "• line one\n\n1. **two**",
    ]) {
      expect(
        noteText(
          note
            .split("\n")
            .flatMap((line, i) => [
              ...(i ? [{ text: "\n" }] : []),
              ...noteSpans(line),
            ]),
        ),
      ).toBe(note);
    }
  });
});

describe("marks that could not be read back", () => {
  const roundTrip = (spans: Parameters<typeof noteText>[0]) =>
    noteSpans(noteText(spans));

  it("drops italic or underline glued to a letter instead of saving raw marks", () => {
    expect(
      noteText([{ text: "tablet", italic: true }, { text: "s daily" }]),
    ).toBe("tablets daily");
    expect(
      noteText([{ text: "snake_" }, { text: "case", underline: true }]),
    ).toBe("snake_case");
    expect(
      roundTrip([
        { text: "a", italic: true },
        { text: "b", underline: true },
      ]),
    ).toEqual([{ text: "ab" }]);
  });

  it("keeps bold inside a word", () => {
    expect(noteText([{ text: "tablet", bold: true }, { text: "s" }])).toBe(
      "**tablet**s",
    );
  });
});

describe("the note editor content", () => {
  const editor = (html: string) => {
    const root = document.createElement("div");
    root.innerHTML = html;
    return noteText(editorSpans(root));
  };

  it("turns the browser's markup into marks", () => {
    expect(editor("Take <b>with food</b> <i>daily</i>")).toBe(
      "Take **with food** _daily_",
    );
    expect(editor('<span style="font-weight: 700">x</span> <u>y</u>')).toBe(
      "**x** __y__",
    );
  });

  it("reads one line per block and keeps empty lines", () => {
    expect(
      editor("first<div>second</div><div><br></div><div>third</div>"),
    ).toBe("first\nsecond\n\nthird");
    expect(editor("a<br>b")).toBe("a\nb");
    expect(editor("<b>hello</b><div><b><br></b></div><div>world</div>")).toBe(
      "**hello**\n\nworld",
    );
  });

  it("is filled from a stored note and gives the same note back", () => {
    const root = document.createElement("div");
    const note = "• **Take with food**\n\n_Monitor_ __blood sugar__";
    fillEditor(root, note);
    expect(root.querySelectorAll("b, i, u")).toHaveLength(3);
    expect(noteText(editorSpans(root))).toBe(note);
  });

  it("puts typed text in as text, never as markup", () => {
    const root = document.createElement("div");
    fillEditor(root, "<img src=x onerror=alert(1)>");
    expect(root.querySelector("img")).toBeNull();
    expect(root.textContent).toBe("<img src=x onerror=alert(1)>");
  });
});

describe("list markers", () => {
  it("are never saved inside formatting", () => {
    expect(
      noteText([
        { text: "• take after dinner", underline: true },
        { text: "\n" },
        { text: "12. ", bold: true },
        { text: "one", bold: true },
      ]),
    ).toBe("• __take after dinner__\n12. **one**");
  });

  it("show plain when a stored note has them inside the marks", () => {
    expect(lineSpans("**___• Take after dinner___**")).toEqual([
      { text: "• " },
      { text: "Take after dinner", bold: true, underline: true, italic: true },
    ]);
    expect(lineSpans("__2.__ two")).toEqual([{ text: "2. " }, { text: "two" }]);
  });

  it("leave lines that are not list items alone", () => {
    expect(lineSpans("**•bold**")).toEqual([{ text: "•bold", bold: true }]);
    expect(lineSpans("**2026.**")).toEqual([{ text: "2026.", bold: true }]);
  });

  it("are read plain from the editor", () => {
    const root = document.createElement("div");
    root.innerHTML = "<div><u>• take</u></div><div><b>3. one</b></div>";
    expect(noteText(editorSpans(root))).toBe("• __take__\n3. **one**");
    fillEditor(root, "__• take__");
    expect(root.innerHTML).toBe("<div>• <u>take</u></div>");
  });
});
