import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { id, recheck, type Signed, type Tx } from "./policy";

export async function requireZoneAccess(
  tx: Tx,
  request: Signed,
  zoneId: string,
) {
  if (!id.safeParse(zoneId).success) {
    throw new BadRequestException("Mã khu vực không hợp lệ.");
  }

  const user = await recheck(tx, request);

  if (user.role === "MEMBER") {
    throw new ForbiddenException(
      "Bạn không có quyền quản lý kho.",
    );
  }

  const zone = await tx.zone.findUnique({
    where: { id: zoneId },
    select: {
      id: true,
      code: true,
      name: true,
    },
  });

  if (!zone) {
    throw new NotFoundException("Khu vực không tồn tại.");
  }

  if (user.role === "MANAGER") {
    const assignment = await tx.managerZone.findUnique({
      where: {
        userId_zoneId: {
          userId: user.id,
          zoneId: zone.id,
        },
      },
    });

    if (!assignment) {
      throw new ForbiddenException(
        "Bạn không có quyền quản lý khu vực này.",
      );
    }
  }

  return { user, zone };
}

export async function requireInventoryAccess(
  tx: Tx,
  request: Signed,
  inventoryId: string,
) {
  if (!id.safeParse(inventoryId).success) {
    throw new BadRequestException(
      "Mã bản ghi tồn kho không hợp lệ.",
    );
  }

  const inventory = await tx.inventory.findUnique({
    where: { id: inventoryId },
  });

  if (!inventory) {
    throw new NotFoundException(
      "Bản ghi tồn kho không tồn tại.",
    );
  }

  const access = await requireZoneAccess(
    tx,
    request,
    inventory.zoneId,
  );

  return { ...access, inventory };
}