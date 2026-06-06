import { ApiProperty } from "@nestjs/swagger";
import { z } from "zod";

export const agentAnalyzeSchema = z.object({
  incidentId: z.string().uuid(),
});

export class AgentAnalyzeDto {
  @ApiProperty({ example: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568" })
  incidentId!: string;
}
