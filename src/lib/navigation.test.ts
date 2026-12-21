import { describe, expect, it } from "vitest";

import { canAccess, findNavItem, navItemsFor } from "./navigation";

const hrefs = (role: Parameters<typeof navItemsFor>[0]) => navItemsFor(role).map((item) => item.href);

describe("navigation by role", () => {
  it("agents see the service screens only", () => {
    expect(hrefs("agent")).toEqual(["/dashboard", "/inbox", "/agenda", "/pipeline", "/leads", "/patients", "/messages"]);
  });

  it("managers also see agent, numbers, campaigns and reports, not users", () => {
    expect(hrefs("manager")).toEqual(["/dashboard", "/inbox", "/agenda", "/pipeline", "/leads", "/patients", "/agent", "/numbers", "/campaigns", "/reports", "/messages", "/ai-chat"]);
  });

  it("admins also see users and everything the doctor and the reception have", () => {
    expect(hrefs("admin")).toContain("/clinical");
    expect(hrefs("admin")).toContain("/agenda");
    expect(hrefs("admin")).toContain("/inbox");
    expect(hrefs("admin")).toContain("/users");
    expect(hrefs("admin")).toContain("/messages");
    expect(hrefs("admin")).toContain("/ai-chat");
    expect(hrefs("admin")).toContain("/settings");
  });

  it("keeps clinical and patient sectors in their own portal", () => {
    expect(hrefs("doctor")).toEqual(["/dashboard", "/clinical", "/patients", "/messages"]);
    expect(hrefs("patient")).toEqual(["/portal"]);
    expect(hrefs("agent")[0]).toBe("/dashboard");
    expect(canAccess("agent", "/clinical")).toBe(false);
    expect(canAccess("doctor", "/inbox")).toBe(false);
    expect(canAccess("doctor", "/clinical/paciente-1")).toBe(true);
    expect(canAccess("patient", "/clinical")).toBe(false);
  });

  it("gates nested paths by their section", () => {
    expect(findNavItem("/leads/123")?.href).toBe("/leads");
    expect(canAccess("agent", "/agent")).toBe(false);
    expect(canAccess("admin", "/users/abc")).toBe(true);
    expect(canAccess("admin", "/clinical")).toBe(true);
    expect(canAccess("manager", "/clinical")).toBe(false);
    expect(canAccess("agent", "/some-unlisted-page")).toBe(true);
  });
});
