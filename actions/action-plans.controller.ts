import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { ActionPlansService } from "./action-plans.service";
import { CreateActionPlanDto, createActionPlanSchema } from "./dto/create-action-plan.dto";
import { AuthGuard } from "@nestjs/passport";
import { RolesGuard } from "../lib/common/guards/roles.guard";
import { Roles } from "../lib/common/decorators/roles.decorator";
import { UserRole } from "@prisma/client";
import { ZodValidationPipe } from "../lib/common/pipes/zod-validation.pipe";

@Controller("action-plans")
@ApiTags("Action Plans")
@UseGuards(AuthGuard("jwt"), RolesGuard)
@ApiBearerAuth("access-token")
export class ActionPlansController {
  constructor(private readonly actionPlansService: ActionPlansService) {}

  @Post()
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER, UserRole.STATION_MANAGER)
  create(@Body(new ZodValidationPipe(createActionPlanSchema)) body: CreateActionPlanDto) {
    return this.actionPlansService.create(body);
  }

  @Get(":id")
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER, UserRole.STATION_MANAGER)
  findOne(@Param("id") id: string) {
    return this.actionPlansService.findOne(id);
  }
}
