import { recheckRead, type Signed } from "../auth/policy";
import { BadRequestException, Injectable } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service";
import { Prisma } from "../generated/prisma/client";

function input(raw: unknown, key: string, max = 100): string {
  if (raw === undefined) return "";
  if (typeof raw !== "string" || raw.length > max || raw.includes("\0")) {
    throw new BadRequestException(`Tham số ${key} không hợp lệ.`);
  }
  return raw.trim();
}

function positive(raw: unknown, key: string, fallback: number, max: number) {
  if (raw === undefined) return fallback;
  const value = input(raw, key);
  if (!/^[1-9][0-9]*$/.test(value) || Number(value) > max) {
    throw new BadRequestException(`${key} phải là số nguyên từ 1 đến ${max}.`);
  }
  return Number(value);
}

const sql = Prisma.sql;
const orders = {
  default: sql`rank, id`,
  name: sql`lower(unaccent(name)), id`,
  quantity: sql`available DESC NULLS LAST, id`,
  location: sql`zone, location, id`,
};
const availability = {
  ready: sql`i.available - i.reserved > 0`,
  empty: sql`i.available - i.reserved = 0`,
  unknown: sql`i.available IS NULL`,
};

@Injectable()
export class InventoryService {
  constructor(private readonly db: PrismaService) {}
  async permissions(request: Signed) {
    return this.db.$transaction(async (tx) => {
      const user = await recheckRead(tx, request);

      const zones = await tx.zone.findMany({
        where:
          user.role === "ADMIN"
            ? {}
            : user.role === "MANAGER"
              ? {
                  managers: {
                    some: { userId: user.id },
                  },
                }
              : {
                  id: { in: [] },
                },
        select: {
          id: true,
          code: true,
          name: true,
        },
        orderBy: { code: "asc" },
      });

      return {
        role: user.role,
        canManageInventory: zones.length > 0,
        manageableZones: zones,
      };
    });
  }
  async filters() {
    const [zones, categories, states] = await this.db.read(() =>
      this.db.$transaction([
        this.db.zone.findMany({ select: { code: true, name: true }, orderBy: { code: "asc" } }),
        this.db.category.findMany({ select: { name: true }, orderBy: { name: "asc" } }),
        this.db.inventory.findMany({
          distinct: ["condition"],
          select: { condition: true },
          where: {active: true, condition: { not: null }, component: { active: true },},
          orderBy: { condition: "asc" },
        }),
      ]),
    );
    return { zones, categories: categories.map((c) => c.name), conditions: states.map((s) => s.condition) };
  }

  async list(query: Record<string, unknown>) {
    const page = positive(query.page, "page", 1, 100000);
    const limit = positive(query.limit, "limit", 10, 100);
    const zone = input(query.zone, "zone", 10).toUpperCase();
    const category = input(query.category, "category");
    const condition = input(query.condition, "condition");
    const status = input(query.status, "status");
    const sort = input(query.sort, "sort") || "default";
    const q = input(query.q, "q").normalize("NFC");
    const ids = input(query.ids, "ids", 3700);
    if (!Object.hasOwn(orders, sort) || (status && !Object.hasOwn(availability, status))) {
      throw new BadRequestException("Bộ lọc hoặc thứ tự không hợp lệ.");
    }
    const where = [sql`c.active`, sql`i.active`];
    if (zone) where.push(sql`z.code = ${zone}`);
    if (category) where.push(sql`g.name = ${category}`);
    if (condition) where.push(sql`i.condition = ${condition}`);
    if (status) where.push(availability[status as keyof typeof availability]);
    if (ids) {
      const selected = ids.split(",");
      if (selected.some((id) => !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))) {
        throw new BadRequestException("Mã vị trí không hợp lệ.");
      }
      where.push(sql`i.id IN (${Prisma.join(selected.map((id) => sql`${id}::uuid`))})`);
    }

    // Only punctuation-free copies participate in matching. The original specs stay intact.
    const tokens = q.split(/\s+/u);
    const fold = (value: Prisma.Sql) => sql`regexp_replace(lower(unaccent(${value})), '[^a-z0-9]+', '', 'g')`;
    const title = fold(sql`concat_ws(' ',c.name,c.model,c.legacy_code)`);
    const details = fold(sql`concat_ws(' ',c.specs,c.description,g.name,i.location)`);
    let rank = sql`0::int`;
    if (q) {
      const terms = tokens.filter((t) => /[\p{L}\p{N}]/u.test(t));
      if (!terms.length) where.push(sql`false`);
      else {
        const matches = terms.map((token) => {
          const t = fold(sql`${token}::text`);
          // Keep numeric model identifiers precise. Typo tolerance is for words only.
          const approximate = /^\p{L}{5,}$/u.test(token)
            ? sql`OR word_similarity(${t}, lower(unaccent(c.name))) >= 0.55`
            : Prisma.empty;
          return sql`(length(${t}) > 0 AND (strpos(${title}, ${t}) > 0
            OR strpos(${details}, ${t}) > 0 ${approximate}))`;
        });
        where.push(Prisma.join(matches, " AND "));
        const full = fold(sql`${q}::text`);
        rank = sql`CASE WHEN strpos(${title}, ${full}) = 1 THEN 0
          WHEN strpos(${title}, ${full}) > 0 THEN 1 ELSE 2 END`;
      }
    }
    // One snapshot for both the result count and the current page, including empty pages.
    const [result] = await this.db.read(() =>
      this.db.$queryRaw<{ total: number; items: Prisma.JsonArray }[]>(sql`
      WITH matches AS (
        SELECT i.id, c.id AS "componentId", c.name, c.model, c.unit, c.description,
          c.specs, c.image_path AS art, g.name AS category, z.code AS zone, z.name AS "zoneName",
          i.location, (i.available - i.reserved) AS available, i.available AS "physicalAvailable", i.reserved, i.condition, i.last_counted_at AS "countedAt", ${rank} AS rank
        FROM inventory i
        JOIN components c ON i.component_id = c.id
        JOIN zones z ON i.zone_id = z.id
        JOIN categories g ON c.category_id = g.id
        WHERE ${Prisma.join(where, " AND ")}
      )
      SELECT (SELECT count(*)::int FROM matches) AS total,
        COALESCE(jsonb_agg(to_jsonb(p) - 'rank' ORDER BY ${orders[sort as keyof typeof orders]}), '[]'::jsonb) AS items
      FROM (SELECT * FROM matches ORDER BY ${orders[sort as keyof typeof orders]}
            LIMIT ${limit} OFFSET ${(page - 1) * limit}) p`),
    );
    return { page, limit, total: result?.total ?? 0, items: result?.items ?? [] };
  }
}
