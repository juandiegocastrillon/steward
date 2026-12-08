import { beforeEach, describe, expect, it } from "vitest";
import { checkCode, hashCode, hasAccess, isAdmin } from "./access";

const jar = (entries: Record<string, string>) => ({
  get: (name: string) => (name in entries ? { value: entries[name] } : undefined),
});

beforeEach(() => {
  process.env.COOKIE_SECRET = "test-secret";
  process.env.ACCESS_CODE = "open-sesame";
  process.env.ADMIN_CODE = "root-sesame";
});

describe("checkCode", () => {
  it("accepts the right code", () => {
    expect(checkCode("open-sesame", "access")).toBe(true);
    expect(checkCode("root-sesame", "admin")).toBe(true);
  });

  it("rejects a wrong code of the same length", () => {
    expect(checkCode("open-sesamE", "access")).toBe(false);
  });

  it("rejects a code of a different length", () => {
    expect(checkCode("open", "access")).toBe(false);
    expect(checkCode("open-sesame-and-more", "access")).toBe(false);
  });

  it("rejects empty input", () => {
    expect(checkCode("", "access")).toBe(false);
    expect(checkCode(null, "access")).toBe(false);
  });

  it("keeps access and admin codes apart", () => {
    expect(checkCode("root-sesame", "access")).toBe(false);
    expect(checkCode("open-sesame", "admin")).toBe(false);
  });

  it("rejects everything when the code is not configured", () => {
    delete process.env.ACCESS_CODE;
    expect(checkCode("open-sesame", "access")).toBe(false);
  });
});

describe("cookies", () => {
  it("grants access for a cookie holding the hash of the current code", () => {
    expect(hasAccess(jar({ steward_access: hashCode("open-sesame") }))).toBe(true);
    expect(hasAccess(jar({}))).toBe(false);
    expect(hasAccess(jar({ steward_access: "open-sesame" }))).toBe(false);
  });

  it("locks out an old cookie after the code changes", () => {
    const cookie = jar({ steward_access: hashCode("open-sesame") });
    process.env.ACCESS_CODE = "new-code";
    expect(hasAccess(cookie)).toBe(false);
  });

  it("checks the admin cookie against the admin code", () => {
    expect(isAdmin(jar({ steward_admin: hashCode("root-sesame") }))).toBe(true);
    expect(isAdmin(jar({ steward_admin: hashCode("open-sesame") }))).toBe(false);
  });
});
