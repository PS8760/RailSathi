import { IsString, IsOptional } from "class-validator";

export class RunSimulationDto {
  @IsString()
  scenario!: string;

  @IsOptional()
  @IsString()
  parameters?: string;
}
