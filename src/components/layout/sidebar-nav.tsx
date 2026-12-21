"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import type { SessionUser } from "@/lib/api/types";
import { findNavItem, navItemsForSession } from "@/lib/navigation";
import { cn } from "@/lib/utils";

interface SidebarNavProps {
  user: SessionUser;
  onNavigate?: () => void;
  /** Small counters next to items, e.g. { "/inbox": 12 }. */
  badges?: Partial<Record<string, number>>;
}


export function SidebarNav({ user, onNavigate, badges }: SidebarNavProps) {
  const pathname = usePathname();
  const active = findNavItem(pathname);
  const items = navItemsForSession(user);
  const sections = (["platform", "main", "secondary"] as const)
    .map((section) => ({ section, items: items.filter((item) => item.section === section) }))
    .filter((group) => group.items.length > 0);

  return (
    <nav aria-label="Navegação principal" className="flex flex-col">
      {sections.map(({ section, items: sectionItems }, index) => (
        <div key={section} className={cn(index > 0 && "mx-3 mt-3 border-t pt-3")}>
          <ul className={cn("space-y-1", index > 0 && "-mx-3")}>
            {sectionItems.map((item) => {
              const isActive = active?.href === item.href;
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 border-r-2 px-6 py-3 text-sm font-medium transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                      isActive
                        ? "border-primary bg-sidebar-accent text-sidebar-accent-foreground"
                        : "border-transparent text-sidebar-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden />
                    {item.label}
                    {badges?.[item.href] ? (
                      <span className="ml-auto rounded-full bg-primary px-2 text-xs font-semibold text-primary-foreground">
                        {badges[item.href]}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
