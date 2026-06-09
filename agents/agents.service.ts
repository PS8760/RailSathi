import { Injectable, NotFoundException, Inject } from "@nestjs/common";
import { PrismaService } from "../lib/database/prisma.service";
import { LangGraphService } from "../services/langgraph/langgraph.service";
import { CACHE_MANAGER } from "@nestjs/cache-manager";
import type { Cache } from "cache-manager";
import { AgentAnalyzeDto } from "./dto/agent-analyze.dto";

@Injectable()
export class AgentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly langGraphService: LangGraphService,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache
  ) {}

  async analyze(dto: AgentAnalyzeDto) {
    const incident = await this.prisma.incident.findUnique({ where: { id: dto.incidentId } });
    if (!incident) throw new NotFoundException("Incident not found");

    const cacheKey = `agent-state:${dto.incidentId}`;
    const cached = await this.cacheManager.get(cacheKey);
    if (cached) {
      return cached;
    }

    const state = await this.langGraphService.executeWorkflow(dto.incidentId, incident.incidentType);
    await this.cacheManager.set(cacheKey, state, 180);
    return state;
  }

  async getResults(incidentId: string) {
    const incident = await this.prisma.incident.findUnique({ where: { id: incidentId } });
    if (!incident) throw new NotFoundException("Incident not found");

    const analyses = await this.prisma.agentExecution.findMany({ where: { incidentId }, orderBy: { createdAt: "asc" } });
    return { incident, analyses };
  }
}
