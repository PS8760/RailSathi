import { Injectable, NotFoundException } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { PrismaService } from "../../lib/database/prisma.service";
import { CreateIncidentDto } from "./dto/create-incident.dto";
import { UpdateIncidentDto } from "./dto/update-incident.dto";
import {
  IncidentCreatedEvent,
  IncidentUpdatedEvent,
  IncidentResolvedEvent,
  INCIDENT_CREATED,
  INCIDENT_UPDATED,
  INCIDENT_RESOLVED,
} from "../events/incident.events";

@Injectable()
export class IncidentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emitter: EventEmitter2,
  ) {}

  async create(dto: CreateIncidentDto) {
    const incident = await this.prisma.incident.create({ data: dto });

    // Fire-and-forget: trigger the Response Agent analysis pipeline
    this.emitter.emit(
      INCIDENT_CREATED,
      new IncidentCreatedEvent(
        incident.id,
        incident.type,
        incident.location,
        incident.createdAt.toISOString(),
      ),
    );

    return incident;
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
    const incident = await this.prisma.incident.update({ where: { id }, data: dto });

    if (dto.status === "RESOLVED" || dto.status === "CLOSED") {
      this.emitter.emit(
        INCIDENT_RESOLVED,
        new IncidentResolvedEvent(id, new Date().toISOString()),
      );
    } else {
      this.emitter.emit(
        INCIDENT_UPDATED,
        new IncidentUpdatedEvent(id, incident.status, new Date().toISOString()),
      );
    }

    return incident;
  }

  async remove(id: string) {
    return this.prisma.incident.delete({ where: { id } });
  }
}
