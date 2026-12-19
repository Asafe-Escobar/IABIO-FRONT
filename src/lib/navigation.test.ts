import { describe, expect, it } from "vitest";

import { canAccess, findNavItem, navItemsFor } from "./navigation";

const hrefs = (role: Parameters<typeof navItemsFor>[0]) => navItemsFor(role).map((item) => item.href);

describe("navigation by role", () => {
  it("agents see the service screens only", () => {
    expect(hrefs("agent")).toEqual(["/inbox", "/pipeline", "/leads"]);
  });

  it("managers also see agent, numbers, campaigns and reports, not users", () => {
    expect(hrefs("manager")).toEqual(["/inbox", "/pipeline", "/leads", "/agent", "/numbers", "/campaigns", "/reports"]);
  });

  it("admins also see users", () => {
    expect(hrefs("admin")).toContain("/users");
    expect(hrefs("admin")).toContain("/settings");
  });

  it("gates nested paths by their section", () => {
    expect(findNavItem("/leads/123")?.href).toBe("/leads");
    expect(canAccess("agent", "/agent")).toBe(false);
    expect(canAccess("admin", "/users/abc")).toBe(true);
    expect(canAccess("agent", "/some-unlisted-page")).toBe(true);
  });
});
