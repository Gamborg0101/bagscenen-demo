import type { Role } from "@prisma/client";

export const ROLE_LABEL: Record<Role, string> = {
  HELPER: "Medhjælper",
  LEAD: "Tovholder",
  ADMIN: "Admin",
  ADMINISTRATION: "Administration",
};
