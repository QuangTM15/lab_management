import { Controller, Get, Query, Req } from "@nestjs/common";
import { InventoryService } from "./inventory.service";
import type { Signed } from "../auth/policy";

@Controller("inventory")
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  list(@Query() query: Record<string, unknown>) {
    return this.inventory.list(query);
  }

  @Get("filters")
  filters() {
    return this.inventory.filters();
  }

  @Get("permissions")
  permissions(@Req() request: Signed) {
    return this.inventory.permissions(request);
  }
}