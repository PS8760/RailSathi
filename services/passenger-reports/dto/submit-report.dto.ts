import { IsOptional, IsString, IsNumber, Min, Max } from "class-validator";

export class SubmitReportDto {
  /** Incident type from the passenger form (matches frontend IncidentTypeValue). */
  @IsString()
  incidentType!: string;

  @IsString()
  location!: string;

  @IsOptional()
  @IsString()
  trainNumber?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(300)
  delayMinutes?: number;

  @IsOptional()
  @IsString()
  description?: string;
}
