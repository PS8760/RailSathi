import { Controller, Get, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { AnalyticsService } from "./analytics.service";
import { AuthGuard } from "@nestjs/passport";
import { RolesGuard } from "../../lib/common/guards/roles.guard";
import { Roles } from "../../lib/common/decorators/roles.decorator";
import { UserRole } from "@prisma/client";

@ApiTags("analytics")
@ApiBearerAuth()
@UseGuards(AuthGuard("jwt"), RolesGuard)
@Controller("analytics")
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get("overview")
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER)
  getOverview() {
    return this.analyticsService.getOverview();
  }

  @Get("agent-performance")
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER)
  getAgentPerformance() {
    return this.analyticsService.getAgentPerformance();
  }
}
