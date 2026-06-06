import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../lib/database/prisma.service";
import { CreateActionPlanDto } from "./dto/create-action-plan.dto";

@Injectable()
export class ActionPlansService {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: CreateActionPlanDto) {
    const incident = await this.prisma.incident.findUnique({ where: { id: data.incidentId } });
    if (!incident) throw new NotFoundException("Incident not found");
    return this.prisma.actionPlan.create({
      data: {
        incidentId: data.incidentId,
        priority: data.priority,
        recommendations: data.recommendations,
      },
    });
  }

  async findOne(id: string) {
    const plan = await this.prisma.actionPlan.findUnique({ where: { id } });
    if (!plan) throw new NotFoundException("Action plan not found");
    return plan;
  }
}
