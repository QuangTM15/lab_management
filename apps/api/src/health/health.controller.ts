import { Controller, Get } from "@nestjs/common";

@Controller("health")
export class HealthController {
  @Get()
  getHealth(): { status: "ok"; service: "lab-management-api" } {
    return { status: "ok", service: "lab-management-api" };
  }
}
