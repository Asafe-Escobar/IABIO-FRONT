import {
  BookOpenIcon,
  BotIcon,
  HandshakeIcon,
  KanbanSquareIcon,
  MessagesSquareIcon,
  ScrollTextIcon,
  SmartphoneIcon,
  UserRoundSearchIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";

import type { UserRole } from "@/lib/api/types";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  roles: readonly UserRole[];
  section: "main" | "admin";
}

const ALL: readonly UserRole[] = ["admin", "manager", "agent"];
const MANAGERS: readonly UserRole[] = ["admin", "manager"];
const ADMINS: readonly UserRole[] = ["admin"];

export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/inbox", label: "Inbox", icon: MessagesSquareIcon, roles: ALL, section: "main" },
  { href: "/pipeline", label: "Funil", icon: KanbanSquareIcon, roles: ALL, section: "main" },
  { href: "/leads", label: "Leads", icon: UserRoundSearchIcon, roles: ALL, section: "main" },
  { href: "/handoffs", label: "Handoffs", icon: HandshakeIcon, roles: ALL, section: "main" },
  { href: "/knowledge", label: "Base de conhecimento", icon: BookOpenIcon, roles: ALL, section: "main" },
  { href: "/ai-audit", label: "Auditoria da IA", icon: ScrollTextIcon, roles: MANAGERS, section: "admin" },
  { href: "/numbers", label: "Saúde dos números", icon: SmartphoneIcon, roles: MANAGERS, section: "admin" },
  { href: "/agent-settings", label: "Configuração do agente", icon: BotIcon, roles: ADMINS, section: "admin" },
  { href: "/users", label: "Usuários", icon: UsersIcon, roles: ADMINS, section: "admin" },
];

export const HOME_PATH = "/inbox";

export function navItemsFor(role: UserRole): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}

/** The nav item that owns a pathname (longest matching prefix), if any. */
export function findNavItem(pathname: string): NavItem | undefined {
  return [...NAV_ITEMS]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
}

/** Pages not in the navigation are open to every signed-in user. */
export function canAccess(role: UserRole, pathname: string): boolean {
  const item = findNavItem(pathname);
  return item ? item.roles.includes(role) : true;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrador",
  manager: "Gestor",
  agent: "Atendente",
};
