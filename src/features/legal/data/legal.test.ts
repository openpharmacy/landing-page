import { describe, expect, it } from "vitest";

import {
  clauseId,
  documentDate,
  type LegalClause,
  type LegalDocument,
  type LegalItem,
  type RichText,
  type Run,
} from "./legal";
import { PRIVACY_POLICY } from "./privacy-policy";
import { TERMS_OF_USE } from "./terms-of-use";

const DOCS: [string, LegalDocument, number][] = [
  ["Terms of Use", TERMS_OF_USE, 19],
  ["Privacy Policy", PRIVACY_POLICY, 12],
];

function allClauses(doc: LegalDocument): LegalClause[] {
  return doc.clauses.flatMap((c) => [c, ...(c.clauses ?? [])]);
}

function allTexts(doc: LegalDocument): RichText[] {
  const items = (list: LegalItem[]): RichText[] =>
    list.flatMap((i) => [i.text, ...items(i.items ?? [])]);
  return allClauses(doc).flatMap((c) =>
    (c.blocks ?? []).flatMap((b) =>
      b.type === "p"
        ? [b.text]
        : b.type === "list"
          ? items(b.items)
          : b.rows.flatMap((r) => r.lines),
    ),
  );
}

function runs(doc: LegalDocument): Run[] {
  return allTexts(doc).flatMap((t) =>
    typeof t === "string"
      ? [{ text: t }]
      : t.map((r) => (typeof r === "string" ? { text: r } : r)),
  );
}

function lists(doc: LegalDocument): LegalItem[][] {
  const nested = (items: LegalItem[]): LegalItem[][] => [
    items,
    ...items.flatMap((i) => (i.items ? nested(i.items) : [])),
  ];
  return allClauses(doc).flatMap((c) =>
    (c.blocks ?? []).flatMap((b) => (b.type === "list" ? nested(b.items) : [])),
  );
}

const LETTERS = [..."abcdefghijklmnopqrstuvwxyz"];
const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"];

describe.each(DOCS)("%s", (_, doc, count) => {
  it("numbers its clauses 1 to the last, with no gaps", () => {
    expect(doc.clauses.map((c) => c.number)).toEqual(
      Array.from({ length: count }, (_, i) => String(i + 1)),
    );
    for (const clause of doc.clauses) {
      expect(clause.clauses?.map((c) => c.number) ?? []).toEqual(
        (clause.clauses ?? []).map((_, i) => `${clause.number}.${i + 1}`),
      );
    }
  });

  it("letters each list from (a), and its inner lists from (i)", () => {
    for (const list of lists(doc)) {
      const labels = list.map((i) => i.label);
      const series = labels[0] === "(i)" ? ROMAN : LETTERS;
      expect(labels).toEqual(labels.map((_, i) => `(${series[i]})`));
    }
  });

  it("links every cross-reference to a clause on the page", () => {
    const ids = new Set(allClauses(doc).map((c) => clauseId(c.number)));
    const anchors = runs(doc).filter((r) => r.href?.startsWith("#"));
    expect(anchors.length).toBeGreaterThan(0);
    for (const run of anchors) {
      expect(ids).toContain(run.href!.slice(1));
      expect(run.href).toBe(`#${clauseId(run.text.replace(/^clause /, ""))}`);
    }
  });

  it("leaves no clause number in the text unlinked", () => {
    for (const run of runs(doc).filter((r) => !r.href)) {
      expect(run.text).not.toMatch(/\bclause \d/);
    }
  });

  it("links every email address and web address", () => {
    for (const run of runs(doc)) {
      if (/@/.test(run.text)) expect(run.href).toBe(`mailto:${run.text}`);
      if (/^https?:/.test(run.text)) expect(run.href).toBe(run.text);
    }
  });

  it("keeps formatting off spaces at the ends of runs", () => {
    for (const run of runs(doc).filter((r) => r.bold || r.href)) {
      expect(run.text).toBe(run.text.trim());
    }
  });
});

describe("Terms of Use", () => {
  it("is the client's document", () => {
    expect(TERMS_OF_USE.title).toBe("OpenPharmacy Terms of Use");
    expect(TERMS_OF_USE.party).toBe("EASY AS HEALTH PTY LTD ACN 673 356 977");
    expect(TERMS_OF_USE.clauses[16].title).toBe("Termination");
    expect(TERMS_OF_USE.clauses[16].clauses?.[0].title).toBe(
      "Termination by either party",
    );
  });

  it("keeps clause 12, which Word numbers from a list of its own", () => {
    expect(TERMS_OF_USE.clauses[11]).toMatchObject({
      number: "12",
      title: "Confidentiality",
    });
  });

  it("keeps all eleven cross-references", () => {
    const refs = runs(TERMS_OF_USE)
      .filter((r) => r.href?.startsWith("#"))
      .map((r) => r.text);
    expect(refs).toEqual([
      "clause 19",
      "clause 17",
      "clause 17",
      "clause 12",
      "clause 12",
      "clause 11",
      "clause 16",
      "clause 16",
      "clause 16",
      "clause 2.2",
      "clause 17.1",
    ]);
  });
});

describe("Privacy Policy", () => {
  it("is the client's document, dated as its last line says", () => {
    expect(PRIVACY_POLICY.title).toBe("Privacy Policy");
    expect(PRIVACY_POLICY.date).toBe("2026-12-03");
    const last = PRIVACY_POLICY.clauses.at(-1)?.blocks?.at(-1);
    expect(last).toEqual({
      type: "p",
      text: "This Policy was last updated on 03 December 2026.",
    });
  });

  it("lists the contact details as label and value", () => {
    const contacts = allClauses(PRIVACY_POLICY)
      .find((c) => c.number === "11")
      ?.blocks?.filter((b) => b.type === "contact");
    expect(contacts?.map((b) => b.rows.map((r) => r.term))).toEqual([
      ["Email:", "Post:"],
      ["Email:", "Telephone:", "Post:"],
    ]);
    expect(contacts?.[1].rows[2].lines).toEqual([
      "GPO Box 5218",
      "Sydney NSW 2001",
    ]);
  });
});

describe("clauseId", () => {
  it("turns a clause number into its anchor", () => {
    expect(clauseId("17")).toBe("clause-17");
    expect(clauseId("17.1")).toBe("clause-17-1");
  });
});

describe("documentDate", () => {
  it("writes the date the Australian way", () => {
    expect(documentDate("2026-12-03")).toBe("3 December 2026");
    expect(documentDate("2025-11-05")).toBe("5 November 2025");
  });
});
