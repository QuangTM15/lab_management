import { BadRequestException } from "@nestjs/common";
import { z } from "zod";
import { id } from "../auth/policy";

const text = (max: number) =>
  z.string().trim().max(max).refine((s) => !s.includes("\0"));

const required = (max: number) => text(max).refine((s) => s.length > 0);

const optional = (max: number) =>
  text(max).nullable().optional();

export const quantity = z
  .number()
  .int()
  .min(0)
  .max(2147483647);

export const componentSchema = z.strictObject({
  name: required(180),
  model: optional(100),
  categoryId: id,
  unit: required(32),
  description: optional(4000),
  specs: optional(4000),
});

export const inventorySchema = z.strictObject({
  zoneId: id,
  location: optional(500),
  condition: optional(80),
  note: optional(2000),
  available: quantity.nullable(),
});

export const createComponentSchema = inventorySchema.extend({
  component: componentSchema,
});

export const attachComponentSchema = inventorySchema.extend({
  componentId: id,
});

export const updateComponentSchema = componentSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0);

export const updateInventorySchema = z
  .strictObject({
    location: optional(500),
    condition: optional(80),
    note: optional(2000),
  })
  .refine((data) => Object.keys(data).length > 0);

export const receiveSchema = z.strictObject({
  quantity: quantity.min(1),
  note: optional(2000),
});

export const suggestSchema = z.strictObject({
  zoneId: id,
  q: required(180),
});

export const manageQuerySchema = z.strictObject({
  zoneId: id.optional(),
  q: text(180).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  state: z.enum(["active", "archived"]).default("active"),
});

export function parseInventory<T>(
  schema: z.ZodType<T>,
  raw: unknown,
): T {
  const result = schema.safeParse(raw);

  if (!result.success) {
    throw new BadRequestException({
      message: "Dữ liệu quản lý kho không hợp lệ.",
      errors: result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  return result.data;
}