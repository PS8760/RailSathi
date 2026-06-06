import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { IncidentsService } from "./incidents.service";
import { CreateIncidentDto } from "./dto/create-incident.dto";
import { UpdateIncidentDto } from "./dto/update-incident.dto";
import { AuthGuard } from "@nestjs/passport";
import { RolesGuard } from "../../lib/common/guards/roles.guard";
import { Roles } from "../../lib/common/decorators/roles.decorator";
import { UserRole } from "@prisma/client";

@ApiTags("incidents")
@ApiBearerAuth()
@UseGuards(AuthGuard("jwt"), RolesGuard)
@Controller("incidents")
export class IncidentsController {
  constructor(private readonly incidentsService: IncidentsService) {}

  @Get()
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER, UserRole.STATION_MANAGER)
  findAll() {
    return this.incidentsService.findAll();
  }

  @Get(":id")
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER, UserRole.STATION_MANAGER)
  findOne(@Param("id") id: string) {
    return this.incidentsService.findOne(id);
  }

  @Post()
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER)
  create(@Body() dto: CreateIncidentDto) {
    return this.incidentsService.create(dto);
  }

  @Patch(":id")
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER, UserRole.STATION_MANAGER)
  update(@Param("id") id: string, @Body() dto: UpdateIncidentDto) {
    return this.incidentsService.update(id, dto);
  }

  @Delete(":id")
  @Roles(UserRole.ADMIN)
  remove(@Param("id") id: string) {
    return this.incidentsService.remove(id);
  }
}
