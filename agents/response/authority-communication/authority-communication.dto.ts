/**
 * authority-communication.dto.ts
 *
 * The request body for POST /api/agents/response/authority-report
 * reuses the same Zod schema and DTO already defined for the main
 * /process endpoint — all four agent outputs are required.
 *
 * Re-exporting here keeps the controller import surface clean.
 */
export {
  responseAgentRequestSchema as authorityCommunicationSchema,
  ResponseAgentRequestDto    as AuthorityCommunicationDto,
} from "../dto/response-agent.dto";
