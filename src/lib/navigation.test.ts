import { describe, expect, it } from "vitest";

import { canAccess, findNavItem, navItemsFor } from "./navigation";

describe("navigation by role", () => {
  it("agents see only the service screens", () => {
    expect(navItemsFor("agent").map((item) => item.href)).toEqual([
      "/inbox",
      "/pipeline",
      "/leads",
      "/handoffs",
      "/knowledge",
    ]);
  });

  it("managers also see audit and number health, but not users or agent settings", () => {
    const hrefs = navItemsFor("manager").map((item) => item.href);
    expect(hrefs).toContain("/ai-audit");
    expect(hrefs).toContain("/numbers");
    expect(hrefs).not.toContain("/users");
    expect(hrefs).not.toContain("/agent-settings");
  });

  it("admins see everything", () => {
    expect(navItemsFor("admin").map((item) => item.href)).toContain("/users");
    expect(navItemsFor("admin").map((item) => item.href)).toContain("/agent-settings");
  });

  it("gates nested paths by their section", () => {
    expect(findNavItem("/leads/123")?.href).toBe("/leads");
    expect(canAccess("agent", "/users/abc")).toBe(false);
    expect(canAccess("admin", "/users/abc")).toBe(true);
    expect(canAccess("agent", "/some-unlisted-page")).toBe(true);
  });
});
