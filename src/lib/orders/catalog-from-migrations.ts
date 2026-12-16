// Test helper: the catalog exactly as the migrations leave it, read from their SQL. Every catalog
// migration so far uses only INSERT … VALUES, UPDATE … SET … WHERE and DELETE … WHERE on "CatalogItem",
// with conditions `"col" = v`, `"col" <> v` and `"col" IN (…)`; anything else fails loudly here.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Row = Record<string, string | number | boolean | null>;
const VALUE = String.raw`'(?:[^']|'')*'|NULL|true|false|-?\d+|CURRENT_TIMESTAMP|"\w+"`;

function value(token: string, row: Row): Row[string] {
  if (token.startsWith("'")) return token.slice(1, -1).replaceAll("''", "'");
  if (token === "NULL") return null;
  if (token === "true" || token === "false") return token === "true";
  if (token === "CURRENT_TIMESTAMP") return "now";
  if (token.startsWith('"')) return row[token.slice(1, -1)] ?? null;
  return Number(token);
}

function matches(row: Row, where: string): boolean {
  const m = where.trim().match(/^"(\w+)" (=|<>|IN) ([\s\S]+)$/);
  if (!m) throw new Error(`catalog-from-migrations: unsupported WHERE: ${where}`);
  const [, col, op, rest] = m;
  if (op === "IN") return [...rest.matchAll(new RegExp(VALUE, "g"))].some((t) => value(t[0], row) === row[col]);
  const v = value(rest.trim(), row);
  return op === "=" ? row[col] === v : row[col] !== v;
}

export function catalogFromMigrations(dir = join(process.cwd(), "prisma/migrations")): Row[] {
  let rows: Row[] = [];
  for (const folder of readdirSync(dir).filter((d) => /^\d+_/.test(d)).sort()) {
    const sql = readFileSync(join(dir, folder, "migration.sql"), "utf8").replace(/--[^\n]*/g, "");
    for (const stmt of sql.split(/;\s*\n/)) {
      const s = stmt.trim();
      if (!/"CatalogItem"/.test(s) || /^(CREATE|ALTER)/.test(s)) continue;
      let m;
      if ((m = s.match(/^INSERT INTO "CatalogItem" \(([^)]+)\) VALUES([\s\S]+)$/))) {
        const cols = [...m[1].matchAll(/"(\w+)"/g)].map((c) => c[1]);
        for (const tuple of m[2].matchAll(new RegExp(String.raw`\(((?:\s*(?:${VALUE})\s*,?)+)\)`, "g"))) {
          const vals = [...tuple[1].matchAll(new RegExp(VALUE, "g"))].map((t) => t[0]);
          const row: Row = { active: true, noDeliveryDate: false, included: null };
          cols.forEach((c, i) => (row[c] = value(vals[i], row)));
          rows.push(row);
        }
      } else if ((m = s.match(/^UPDATE "CatalogItem" SET ([\s\S]+?) WHERE ([\s\S]+)$/))) {
        const sets = [...m[1].matchAll(new RegExp(String.raw`"(\w+)" = (${VALUE})`, "g"))];
        rows = rows.map((r) => {
          if (!matches(r, m![2])) return r;
          const next = { ...r };
          for (const [, col, tok] of sets) next[col] = value(tok, r); // right-hand sides see the old row, as in SQL
          return next;
        });
      } else if ((m = s.match(/^DELETE FROM "CatalogItem" WHERE ([\s\S]+)$/))) {
        rows = rows.filter((r) => !matches(r, m![1]));
      } else throw new Error(`catalog-from-migrations: unsupported statement in ${folder}: ${s.slice(0, 80)}`);
    }
  }
  return rows;
}
