import { ApiProperty } from "@nestjs/swagger";
import { z } from "zod";

export const createActionPlanSchema = z.object({
  incidentId: z.string().uuid(),
  priority: z.string().min(3),
  recommendations: z.array(z.string().min(5)).min(1),
});

export class CreateActionPlanDto {
  @ApiProperty({ example: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568" })
  incidentId!: string;

  @ApiProperty({ example: "High" })
  priority!: string;

  @ApiProperty({ example: ["Deploy response team", "Inform station manager"] })
  recommendations!: string[];
}
