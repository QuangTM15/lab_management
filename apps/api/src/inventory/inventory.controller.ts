import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Param,
  Query,
  Req,
} from "@nestjs/common";
import { InventoryService } from "./inventory.service";
import { InventoryManageService } from "./inventory.manage";
import { InventoryCountService } from "./inventory.count";
import { InventoryArchiveService } from "./inventory.archive";
import type { Signed } from "../auth/policy";

@Controller("inventory")
export class InventoryController {
  constructor(
    private readonly inventory: InventoryService,
    private readonly manage: InventoryManageService,
    private readonly stocktaking: InventoryCountService,
    private readonly archiving: InventoryArchiveService,
  ) {}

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

  @Get("manage/options")
  manageOptions(@Req() request: Signed) {
    return this.manage.options(request);
  }

  @Get("manage")
  manageList(
    @Req() request: Signed,
    @Query() query: Record<string, unknown>,
  ) {
    return this.manage.list(request, query);
  }

  @Get("manage/suggestions")
  suggestions(
    @Req() request: Signed,
    @Query() query: Record<string, unknown>,
  ) {
    return this.manage.suggest(request, query);
  }

  @Post("manage/components")
  createComponent(
    @Req() request: Signed,
    @Body() body: unknown,
  ) {
    return this.manage.create(request, body);
  }

  @Post("manage/attach")
  attachComponent(
    @Req() request: Signed,
    @Body() body: unknown,
  ) {
    return this.manage.attach(request, body);
  }

  @Patch("manage/components/:id")
  updateComponent(
    @Req() request: Signed,
    @Param("id") componentId: string,
    @Body() body: unknown,
  ) {
    return this.manage.updateComponent(
      request,
      componentId,
      body,
    );
  }

  @Patch("manage/stock/:id")
  updateInventory(
    @Req() request: Signed,
    @Param("id") inventoryId: string,
    @Body() body: unknown,
  ) {
    return this.manage.updateInventory(
      request,
      inventoryId,
      body,
    );
  }

  @Post("manage/stock/:id/receive")
  receive(
    @Req() request: Signed,
    @Param("id") inventoryId: string,
    @Body() body: unknown,
  ) {
    return this.manage.receive(
      request,
      inventoryId,
      body,
    );
  }

  @Post("manage/count")
  count(
    @Req() request: Signed,
    @Body() body: unknown,
  ) {
    return this.stocktaking.count(request, body);
  }
  @Post("manage/stock/:id/archive")
  archive(
    @Req() request: Signed,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.archiving.archive(request, id, body);
  }

  @Post("manage/stock/:id/restore")
  restore(
    @Req() request: Signed,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.archiving.restore(request, id, body);
  }


  @Post("manage/stock/:id/restore-and-receive")
  restoreAndReceive(
    @Req() request: Signed,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.archiving.restoreAndReceive(
      request,
      id,
      body,
    );
  }
}