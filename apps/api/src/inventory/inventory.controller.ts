import { Controller, Get, Query } from "@nestjs/common";
import { InventoryService } from "./inventory.service";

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
}
