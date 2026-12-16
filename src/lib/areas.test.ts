import { describe, expect, it } from "vitest";
import type { Role, UserStatus } from "@prisma/client";
import { areaOf, gate, hasRole, homePath, type Need } from "./areas";

const user = (role: Role, status: UserStatus = "ACTIVE", anonymizedAt: Date | null = null) => ({ role, status, anonymizedAt });

const teknik: Need = { area: "teknik", minRole: "HELPER" };
const teknikLead: Need = { area: "teknik", minRole: "LEAD" };
const teknikAdmin: Need = { area: "teknik", minRole: "ADMIN" };
const administration: Need = { area: "administration" };
const any: Need = { area: "any" };

describe("gate", () => {
  it.each([
    // role, need, verdict
    ["HELPER", teknik, "ok"],
    ["HELPER", teknikLead, "home"],
    ["HELPER", administration, "notFound"],
    ["LEAD", teknikLead, "ok"],
    ["LEAD", teknikAdmin, "home"],
    ["LEAD", administration, "notFound"],
    ["ADMIN", teknikAdmin, "ok"],
    ["ADMIN", administration, "ok"],
    ["ADMINISTRATION", administration, "ok"],
    ["ADMINISTRATION", teknik, "notFound"],
    ["ADMINISTRATION", teknikLead, "notFound"],
    ["ADMINISTRATION", teknikAdmin, "notFound"],
    ["ADMINISTRATION", any, "ok"],
    ["HELPER", any, "ok"],
  ] as const)("%s on %o → %s", (role, need, verdict) => {
    expect(gate(user(role), need)).toBe(verdict);
  });

  it("sends visitors without a session to the login page", () => {
    expect(gate(null, any)).toBe("login");
  });

  it("lets pending users wait for approval in every area", () => {
    for (const need of [any, teknik, administration]) {
      expect(gate(user("HELPER", "PENDING"), need)).toBe("pending");
      expect(gate(user("ADMINISTRATION", "PENDING"), need)).toBe("pending");
    }
  });

  it("keeps disabled and anonymised users out of both areas", () => {
    for (const need of [any, teknik, administration]) {
      expect(gate(user("ADMIN", "DISABLED"), need)).toBe("login");
      expect(gate(user("ADMINISTRATION", "ACTIVE", new Date()), need)).toBe("login");
    }
  });
});

describe("hasRole", () => {
  it("ranks the teknik roles", () => {
    expect(hasRole("ADMIN", "LEAD")).toBe(true);
    expect(hasRole("LEAD", "LEAD")).toBe(true);
    expect(hasRole("HELPER", "LEAD")).toBe(false);
  });

  it("never lets ADMINISTRATION onto the teknik ladder", () => {
    expect(hasRole("ADMINISTRATION", "HELPER")).toBe(false);
  });
});

describe("homePath", () => {
  it("sends secretaries to their orders and everyone else to the dashboard", () => {
    expect(homePath("ADMINISTRATION")).toBe("/administration/bestillinger");
    expect(homePath("HELPER")).toBe("/");
    expect(homePath("ADMIN")).toBe("/admin");
  });
});

describe("areaOf", () => {
  it("is fixed by the role, except for ADMIN, who is in the area of the page", () => {
    expect(areaOf("HELPER", "/administration/bestillinger")).toBe("teknik");
    expect(areaOf("LEAD", "/admin/brugere")).toBe("teknik");
    expect(areaOf("ADMINISTRATION", "/profil")).toBe("administration");
    expect(areaOf("ADMIN", "/administration/bestillinger/ny")).toBe("administration");
    expect(areaOf("ADMIN", "/admin/arrangementer")).toBe("teknik");
    expect(areaOf("ADMIN", "/administrationfoo")).toBe("teknik");
  });
});
