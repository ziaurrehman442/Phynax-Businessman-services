import type { AuthResponse } from "./api";
import { navigation, type Role } from "./components/layout/navigation";

const extraPages: Record<Role, string[]> = {
  user: ["Request service", "Notifications"],
  agent: ["Notifications"],
  admin: ["Notifications"],
  accountant: [],
  super_admin: [],
};

const roleSegments: Record<Role, string> = {
  user: "user",
  agent: "agent",
  admin: "admin",
  accountant: "accountant",
  super_admin: "super-admin",
};

function slugify(page: string) {
  return page
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function pagesForRole(role: Role) {
  return [
    ...navigation[role].flatMap((group) =>
      group.items.map((item) => item.label),
    ),
    ...extraPages[role],
  ];
}

export function pathForPage(role: Role, page: string) {
  return `/${roleSegments[role]}/${slugify(page)}`;
}

export function pageFromPath(
  role: AuthResponse["user"]["role"],
  pathname: string,
) {
  const parts = pathname.split("/").filter(Boolean);
  const validRoleSegments = [roleSegments[role]];
  if (role === "super_admin") validRoleSegments.push("super_admin");
  if (parts.length !== 2 || !validRoleSegments.includes(parts[0])) return null;

  const requestedSlug = parts[1];
  return (
    pagesForRole(role).find((page) => slugify(page) === requestedSlug) || null
  );
}
