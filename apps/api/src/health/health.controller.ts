import { Public } from "../auth/access.guard";
import { Controller, Get } from "@nestjs/common";

@Controller("health")
export class HealthController {
  @Public()
  @Get()
  getHealth(): { status: "ok"; service: "lab-management-api" } {
    return { status: "ok", service: "lab-management-api" };
  }
}
