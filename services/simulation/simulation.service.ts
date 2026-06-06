import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../lib/database/prisma.service";
import { RunSimulationDto } from "./dto/run-simulation.dto";

@Injectable()
export class SimulationService {
  constructor(private readonly prisma: PrismaService) {}

  async run(dto: RunSimulationDto) {
    return {
      scenario: dto.scenario,
      incidentCount: Math.floor(Math.random() * 20) + 5,
      projectedDelayMinutes: Math.floor(Math.random() * 120),
      outcome: "Simulation completed successfully",
    };
  }

  async history() {
    return this.prisma.simulation.findMany({ orderBy: { createdAt: "desc" } });
  }
}
