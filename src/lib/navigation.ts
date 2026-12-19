import {
  BarChart3Icon,
  BotIcon,
  Building2Icon,
  InboxIcon,
  KanbanSquareIcon,
  MegaphoneIcon,
  PhoneIcon,
  ScrollTextIcon,
  SettingsIcon,
  UserCogIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";

import type { SessionUser, UserRole } from "@/lib/api/types";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  roles: readonly UserRole[];
  section: "platform" | "main" | "secondary";
}

const ALL: readonly UserRole[] = ["admin", "manager", "agent"];
const MANAGERS: readonly UserRole[] = ["admin", "manager"];
const ADMINS: readonly UserRole[] = ["admin"];

/** Menu from docs/design (Inbox … Números WhatsApp | Campanhas, Relatórios) + admin-only Usuários. */
export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/inbox", label: "Inbox", icon: InboxIcon, roles: ALL, section: "main" },
  { href: "/pipeline", label: "Pipeline", icon: KanbanSquareIcon, roles: ALL, section: "main" },
  { href: "/leads", label: "Leads", icon: UsersIcon, roles: ALL, section: "main" },
  { href: "/agent", label: "Agente de IA", icon: BotIcon, roles: MANAGERS, section: "main" },
  { href: "/numbers", label: "Números WhatsApp", icon: PhoneIcon, roles: MANAGERS, section: "main" },
  { href: "/campaigns", label: "Campanhas", icon: MegaphoneIcon, roles: MANAGERS, section: "secondary" },
  { href: "/reports", label: "Relatórios", icon: BarChart3Icon, roles: MANAGERS, section: "secondary" },
  { href: "/users", label: "Usuários", icon: UserCogIcon, roles: ADMINS, section: "secondary" },
  { href: "/settings", label: "Configuração", icon: SettingsIcon, roles: ADMINS, section: "secondary" },
];

export const HOME_PATH = "/inbox";
export const PLATFORM_HOME_PATH = "/platform";

/** Super admin only (any tenant or none). */
export const PLATFORM_NAV_ITEMS: readonly NavItem[] = [
  { href: "/platform", label: "Instituições", icon: Building2Icon, roles: [], section: "platform" },
  { href: "/platform/audit", label: "Auditoria", icon: ScrollTextIcon, roles: [], section: "platform" },
];

const isPlatformPath = (pathname: string) => pathname === "/platform" || pathname.startsWith("/platform/");

/** Menu of a session: platform items for the super admin, tenant items by role. */
export function navItemsForSession(user: SessionUser): NavItem[] {
  const tenantItems = user.role ? navItemsFor(user.role) : [];
  return user.kind === "platform_admin" ? [...PLATFORM_NAV_ITEMS, ...tenantItems] : tenantItems;
}

export function homePathFor(user: SessionUser): string {
  return user.role ? HOME_PATH : PLATFORM_HOME_PATH;
}

/** /platform is the super admin's; every other page needs a tenant role allowed by the menu. */
export function canAccessPath(user: SessionUser, pathname: string): boolean {
  if (isPlatformPath(pathname)) return user.kind === "platform_admin";
  return user.role !== null && canAccess(user.role, pathname);
}

export function navItemsFor(role: UserRole): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}

/** The nav item that owns a pathname (longest matching prefix), if any. */
export function findNavItem(pathname: string): NavItem | undefined {
  return [...PLATFORM_NAV_ITEMS, ...NAV_ITEMS]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
}

/** Pages not in the navigation are open to every signed-in user. */
export function canAccess(role: UserRole, pathname: string): boolean {
  if (isPlatformPath(pathname)) return false;
  const item = findNavItem(pathname);
  return item ? item.roles.includes(role) : true;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrador",
  manager: "Gestor",
  agent: "Atendente",
};
