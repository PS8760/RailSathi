import { IsEnum, IsOptional, IsString } from "class-validator";
import { IncidentType } from "@prisma/client";

export class CreateIncidentDto {
  @IsEnum(IncidentType)
  type!: IncidentType;

  @IsString()
  location!: string;

  @IsString()
  description!: string;

  @IsString()
  reporterId!: string;

  @IsOptional()
  @IsString()
  status?: string;
}
