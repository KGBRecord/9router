import { beforeEach, describe, expect, it, vi } from "vitest";

const settingsMock = { current: {} };

vi.mock("@/lib/localDb", () => ({
  getSettings: async () => settingsMock.current,
  updateSettings: async (updates) => {
    settingsMock.current = { ...settingsMock.current, ...updates };
    return settingsMock.current;
  },
}));

const {
  isSsoEmailAllowed,
  parseSsoAllowedEmails,
} = await import("../../src/lib/auth/oidc.js");

describe("parseSsoAllowedEmails", () => {
  it("splits on commas, semicolons and newlines and lowercases", () => {
    expect(parseSsoAllowedEmails(" A@Example.com, b@example.com\nc@example.com;d@example.com ")).toEqual([
      "a@example.com",
      "b@example.com",
      "c@example.com",
      "d@example.com",
    ]);
  });

  it("returns an empty array for empty / missing input", () => {
    expect(parseSsoAllowedEmails("")).toEqual([]);
    expect(parseSsoAllowedEmails(undefined)).toEqual([]);
    expect(parseSsoAllowedEmails("   \n , ; ")).toEqual([]);
  });
});

describe("isSsoEmailAllowed", () => {
  beforeEach(() => {
    settingsMock.current = {};
  });

  it("denies everything when no allowlist is configured (fail-closed)", () => {
    const result = isSsoEmailAllowed({ ssoAllowedEmails: "" }, "someone@example.com");
    expect(result.allowed).toBe(false);
    expect(result.reason).toMatch(/allowlist/i);
  });

  it("allows an exact address, case-insensitively", () => {
    const settings = { ssoAllowedEmails: "Admin@Example.com" };
    expect(isSsoEmailAllowed(settings, "admin@example.com").allowed).toBe(true);
    expect(isSsoEmailAllowed(settings, "ADMIN@EXAMPLE.COM").allowed).toBe(true);
  });

  it("rejects an address that is not listed", () => {
    const settings = { ssoAllowedEmails: "admin@example.com" };
    expect(isSsoEmailAllowed(settings, "intruder@example.com").allowed).toBe(false);
  });

  it("allows any address on an @domain entry, but only that exact domain", () => {
    const settings = { ssoAllowedEmails: "@example.com" };
    expect(isSsoEmailAllowed(settings, "anyone@example.com").allowed).toBe(true);
    expect(isSsoEmailAllowed(settings, "someone@sub.example.com").allowed).toBe(false);
    expect(isSsoEmailAllowed(settings, "someone@example.com.evil.tld").allowed).toBe(false);
  });

  it("does not match a lookalike domain for an exact address", () => {
    const settings = { ssoAllowedEmails: "ceo@example.com" };
    expect(isSsoEmailAllowed(settings, "ceo@example.com.evil.tld").allowed).toBe(false);
  });

  it("denies when the IdP returns no email claim", () => {
    const settings = { ssoAllowedEmails: "admin@example.com" };
    const result = isSsoEmailAllowed(settings, "");
    expect(result.allowed).toBe(false);
    expect(result.reason).toMatch(/no email/i);
  });
});
