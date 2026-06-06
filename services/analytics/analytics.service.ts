import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../lib/database/prisma.service";

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview() {
    const totalIncidents = await this.prisma.incident.count();
    const totalUsers = await this.prisma.user.count();
    return { totalIncidents, totalUsers };
  }

  async getAgentPerformance() {
    return { uptime: 99.7, recommendationsDelivered: 124, resolvedForecasts: 88 };
  }
}
