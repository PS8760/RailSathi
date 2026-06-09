import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../lib/database/prisma.service";
import { CreateIncidentDto } from "./dto/create-incident.dto";
import { UpdateIncidentDto } from "./dto/update-incident.dto";

@Injectable()
export class IncidentsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateIncidentDto) {
    return this.prisma.incident.create({
      data: {
        title: dto.title,
        description: dto.description,
        incidentType: dto.type,
        severity: 0,
        locationDescription: dto.location,
        reportedById: dto.createdById,
        stationId: "",
        status: dto.status ?? "REPORTED",
      },
    });
  }

  async findAll() {
    return this.prisma.incident.findMany({ orderBy: { createdAt: "desc" } });
  }

  async findOne(id: string) {
    const incident = await this.prisma.incident.findUnique({ where: { id } });
    if (!incident) throw new NotFoundException("Incident not found");
    return incident;
  }

  async update(id: string, dto: UpdateIncidentDto) {
    return this.prisma.incident.update({ where: { id }, data: dto });
  }

  async remove(id: string) {
    return this.prisma.incident.delete({ where: { id } });
  }
}
