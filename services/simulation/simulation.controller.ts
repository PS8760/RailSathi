import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { SimulationService } from "./simulation.service";
import { RunSimulationDto } from "./dto/run-simulation.dto";
import { AuthGuard } from "@nestjs/passport";
import { RolesGuard } from "../../lib/common/guards/roles.guard";
import { Roles } from "../../lib/common/decorators/roles.decorator";
import { UserRole } from "@prisma/client";

@ApiTags("simulation")
@ApiBearerAuth()
@UseGuards(AuthGuard("jwt"), RolesGuard)
@Controller("simulation")
export class SimulationController {
  constructor(private readonly simulationService: SimulationService) {}

  @Post("run")
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER)
  run(@Body() dto: RunSimulationDto) {
    return this.simulationService.run(dto);
  }

  @Get("history")
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER)
  history() {
    return this.simulationService.history();
  }
}
