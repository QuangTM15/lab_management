import { Prisma } from "../generated/prisma/client";
import type { Tx } from "../auth/policy";

const sql = Prisma.sql;

export function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/ω/g, "ohm")
    .replace(/µ|μ/g, "u")
    .replace(/\s+/g, " ")
    .trim();
}

export type InventorySuggestion = {
  componentId: string;
  inventoryId: string | null;
  name: string;
  model: string | null;
  unit: string;
  specs: string | null;
  category: string;
  available: number | null;
  location: string | null;
  inZone: boolean;
  score: number;
  archived: boolean;
  updatedAt: Date | null;
};

export async function suggestComponents(
  tx: Tx,
  zoneId: string,
  query: string,
): Promise<InventorySuggestion[]> {
  const normalized = normalizeName(query);
  const terms = normalized
    .split(/\s+/u)
    .filter((term) => /[\p{L}\p{N}]/u.test(term))
    .slice(0, 12);

  if (!terms.length) return [];

  const title = sql`lower(unaccent(concat_ws(' ', c.name, c.model)))`;
  const compact = sql`
    regexp_replace(replace(${title}, 'ω', 'ohm'), '[^a-z0-9]+', '', 'g')
  `;

  const tokenMatches = terms.map((term) => {
    const clean = term.replace(/[^a-z0-9]/g, "");
    if (!clean) return sql`0`;

    const approximate = /^[a-z]{3,}$/u.test(clean)
      ? sql`OR word_similarity(${clean}, ${title}) >= 0.55`
      : Prisma.empty;

    return sql`
      CASE
        WHEN strpos(${compact}, ${clean}) > 0 ${approximate}
        THEN 1
        ELSE 0
      END
    `;
  });

  const coverage = sql`
    (${Prisma.join(tokenMatches, " + ")})::float8 / ${terms.length}::float8
  `;
  const queryCompact = normalized.replace(/[^a-z0-9]/g, "");

  return tx.$queryRaw<InventorySuggestion[]>(sql`
    WITH candidates AS (
      SELECT
        c.id AS "componentId",
        i.id AS "inventoryId",
        c.name,
        c.model,
        c.unit,
        c.specs,
        g.name AS category,
        i.available,
        i.location,
        (i.id IS NOT NULL) AS "inZone",
        COALESCE(NOT i.active, false) AS archived,
        i.updated_at AS "updatedAt",
        ${coverage} AS "tokenCoverage",
        GREATEST(
          similarity(${title}, ${normalized}),
          word_similarity(${normalized}, ${title}),
          similarity(${compact}, ${queryCompact}),
          ${coverage} * 0.90
        )::float8 AS score
      FROM components c
      JOIN categories g ON g.id = c.category_id
      LEFT JOIN inventory i
        ON i.component_id = c.id
        AND i.zone_id = ${zoneId}::uuid
      WHERE c.active = true
    )
    SELECT *
    FROM candidates
    WHERE score >= 0.45
      AND ("tokenCoverage" >= 0.50 OR score >= 0.65)
    ORDER BY "inZone" DESC, score DESC, name ASC
    LIMIT 15
  `);
}
