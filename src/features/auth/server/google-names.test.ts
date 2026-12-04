import { describe, expect, it } from "vitest";

import { googleNames } from "./google-names";

const token = (claims: unknown) =>
  `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;

describe("googleNames", () => {
  it("reads the given and family name", () => {
    expect(
      googleNames(
        token({
          sub: "1",
          email: "ann@b.com",
          name: "Ann Lee",
          given_name: "Ann",
          family_name: "Lee",
          picture: "https://lh3.googleusercontent.com/a/x",
        }),
      ),
    ).toEqual({ name: "Ann", surname: "Lee" });
  });

  it("keeps accents and other scripts", () => {
    expect(
      googleNames(token({ given_name: "Chloé", family_name: "Nguyễn" })),
    ).toEqual({ name: "Chloé", surname: "Nguyễn" });
  });

  it("trims the names", () => {
    expect(
      googleNames(token({ given_name: "  Ann ", family_name: "\tLee\n" })),
    ).toEqual({ name: "Ann", surname: "Lee" });
  });

  it("leaves out a missing, blank or non-text name", () => {
    expect(googleNames(token({ given_name: "Ann" }))).toEqual({ name: "Ann" });
    expect(googleNames(token({ family_name: "Lee" }))).toEqual({
      surname: "Lee",
    });
    expect(googleNames(token({ given_name: "   ", family_name: 7 }))).toEqual(
      {},
    );
    expect(googleNames(token({ given_name: null, family_name: {} }))).toEqual(
      {},
    );
    expect(googleNames(token({ name: "Ann Lee" }))).toEqual({});
  });

  it("cuts a very long name to 255 characters", () => {
    const { name, surname } = googleNames(
      token({
        given_name: "A".repeat(10_000),
        family_name: ` ${"L".repeat(300)}`,
      }),
    );
    expect(name).toBe("A".repeat(255));
    expect(surname).toBe("L".repeat(255));
  });

  it("never cuts an emoji in half", () => {
    const { name } = googleNames(token({ given_name: `${"A".repeat(254)}😀` }));
    expect(name).toBe("A".repeat(254));
  });

  it("reads nothing from a malformed token", () => {
    for (const bad of [
      "",
      "not-a-jwt",
      "h..s",
      "h.!!!.s",
      `h.${Buffer.from("not json").toString("base64url")}.s`,
      token(null),
      token("Ann"),
      token(["Ann", "Lee"]),
    ]) {
      expect(googleNames(bad)).toEqual({});
    }
  });
});
