import { IsEnum, IsOptional, IsString } from "class-validator";
import { IncidentType, IncidentStatus } from "@prisma/client";

export class CreateIncidentDto {
  @IsString()
  title!: string;

  @IsEnum(IncidentType)
  type!: IncidentType;

  @IsString()
  location!: string;

  @IsString()
  description!: string;

  @IsString()
  createdById!: string;

  @IsOptional()
  @IsString()
  assignedToId?: string;

  @IsOptional()
  @IsEnum(IncidentStatus)
  status?: IncidentStatus;
}
