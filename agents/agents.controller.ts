import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { AgentsService } from "./agents.service";
import { AgentAnalyzeDto, agentAnalyzeSchema } from "./dto/agent-analyze.dto";
import { AuthGuard } from "@nestjs/passport";
import { RolesGuard } from "../lib/common/guards/roles.guard";
import { Roles } from "../lib/common/decorators/roles.decorator";
import { UserRole } from "@prisma/client";
import { ZodValidationPipe } from "../lib/common/pipes/zod-validation.pipe";

@Controller("agents")
@ApiTags("Agents")
@UseGuards(AuthGuard("jwt"), RolesGuard)
@ApiBearerAuth("access-token")
export class AgentsController {
  constructor(private readonly agentsService: AgentsService) {}

  @Post("/analyze")
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER, UserRole.STATION_MANAGER)
  analyze(@Body(new ZodValidationPipe(agentAnalyzeSchema)) body: AgentAnalyzeDto) {
    return this.agentsService.analyze(body);
  }

  @Get("/results/:incidentId")
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER, UserRole.STATION_MANAGER)
  results(@Param("incidentId") incidentId: string) {
    return this.agentsService.getResults(incidentId);
  }
}
