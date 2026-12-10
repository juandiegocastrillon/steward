import { beforeAll, describe, expect, it } from "vitest";
import { newVisitorCookie, readVisitorCookie } from "./visitor-cookie";

beforeAll(() => {
  process.env.COOKIE_SECRET = "test-secret";
});

describe("visitor cookie", () => {
  it("reads back the id it was made with", () => {
    const { id, value } = newVisitorCookie();
    expect(readVisitorCookie(value)).toBe(id);
  });

  it("gives each new cookie its own id", () => {
    expect(newVisitorCookie().id).not.toBe(newVisitorCookie().id);
  });

  it("rejects missing, malformed and forged values", () => {
    const { value } = newVisitorCookie();
    const [, mac] = value.split(".");
    expect(readVisitorCookie(undefined)).toBeNull();
    expect(readVisitorCookie("")).toBeNull();
    expect(readVisitorCookie("not-a-cookie")).toBeNull();
    expect(readVisitorCookie(`00000000-0000-4000-8000-000000000001.${mac}`)).toBeNull();
    expect(readVisitorCookie(value.slice(0, -1))).toBeNull();
  });

  it("stops trusting cookies when COOKIE_SECRET changes", () => {
    const { value } = newVisitorCookie();
    process.env.COOKIE_SECRET = "rotated";
    expect(readVisitorCookie(value)).toBeNull();
    process.env.COOKIE_SECRET = "test-secret";
  });
});
