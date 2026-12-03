import { PERMISSIONS, permissionsGranting, type Permission } from "./auth/policy";
import { NAV } from "./nav";

/**
 * Wiersz macierzy dostępów: zakładka menu (href) albo uprawnienie bez własnej zakładki.
 * linkedTo: zakładka korzysta z tego samego uprawnienia co wcześniejsza – przełącza się razem z nią.
 */
export type AccessRow = { section: string; label: string; href?: string; permission: Permission; linkedTo?: string; desc?: string };

/** Mapowanie zakładka → uprawnienie (z menu i policy); zakładki tylko dla admina pomijane. */
export function accessMatrixRows(): AccessRow[] {
  const rows: AccessRow[] = [];
  const first = new Map<Permission, string>();
  for (const g of NAV) {
    for (const i of g.items) {
      const permission = permissionsGranting(i.perm)[0];
      if (!permission) continue;
      const linkedTo = first.get(permission);
      if (!linkedTo) first.set(permission, i.label);
      rows.push({ section: g.label, label: i.label, href: i.href, permission, ...(linkedTo ? { linkedTo } : {}) });
    }
  }
  for (const p of PERMISSIONS) {
    if (!first.has(p.key)) rows.push({ section: "Dodatkowe uprawnienia", label: p.label, permission: p.key, desc: p.desc });
  }
  return rows;
}
