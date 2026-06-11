import { Body, Controller, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { AuthGuard } from "@nestjs/passport";
import { UserRole } from "@prisma/client";
import { ResponseAgentService } from "./response-agent.service";
import {
  ResponseAgentRequestDto,
  responseAgentRequestSchema,
  type ResponseAgentRequestSchema,
} from "./dto/response-agent.dto";
import {
  ActionRecommendationDto,
  actionRecommendationSchema,
  type ActionRecommendationSchema,
} from "./action-recommendation/action-recommendation.dto";
import {
  PassengerCommunicationDto,
  passengerCommunicationSchema,
} from "./passenger-communication/passenger-communication.dto";
import {
  AuthorityCommunicationDto,
  authorityCommunicationSchema,
} from "./authority-communication/authority-communication.dto";
import { ZodValidationPipe } from "../../lib/common/pipes/zod-validation.pipe";
import { RolesGuard } from "../../lib/common/guards/roles.guard";
import { Roles } from "../../lib/common/decorators/roles.decorator";

@ApiTags("Response Agent")
@ApiBearerAuth("access-token")
@UseGuards(AuthGuard("jwt"), RolesGuard)
@Controller("agents/response")
export class ResponseAgentController {
  constructor(private readonly responseAgentService: ResponseAgentService) {}

  /**
   * POST /api/agents/response/process
   */
  @Post("process")
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER, UserRole.STATION_MANAGER)
  @ApiOperation({
    summary: "Process all specialist agent outputs into a unified response plan",
    description:
      "Merges Safety, Crowd, Route and Resource agent outputs. " +
      "Returns a priority-scored, fully actionable response plan.",
  })
  @ApiResponse({ status: 201, description: "Response plan generated successfully." })
  @ApiResponse({ status: 400, description: "Validation failed or incident ID mismatch." })
  @ApiResponse({ status: 401, description: "Unauthorised." })
  @ApiResponse({ status: 403, description: "Insufficient role privileges." })
  process(
    @Body(new ZodValidationPipe(responseAgentRequestSchema))
    body: ResponseAgentRequestDto,
  ) {
    return this.responseAgentService.process(body as ResponseAgentRequestSchema);
  }

  /**
   * POST /api/agents/response/recommend
   *
   * Lightweight endpoint that runs only the Action Recommendation Engine.
   * Does not require full agent outputs — only priority level, incident type,
   * crowd score, and available resources.
   */
  @Post("recommend")
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER, UserRole.STATION_MANAGER)
  @ApiOperation({
    summary: "Get rule-based action recommendations for an incident",
    description:
      "Evaluates all action rules against the provided priority level, " +
      "incident type, crowd score, and available resources. " +
      "Returns a deduped, urgency-sorted list of recommended actions split " +
      "into executable and resource-constrained groups.",
  })
  @ApiResponse({
    status: 201,
    description: "Recommended actions returned successfully.",
  })
  @ApiResponse({ status: 400, description: "Validation error." })
  @ApiResponse({ status: 401, description: "Unauthorised." })
  @ApiResponse({ status: 403, description: "Insufficient role privileges." })
  recommend(
    @Body(new ZodValidationPipe(actionRecommendationSchema))
    body: ActionRecommendationDto,
  ) {
    return this.responseAgentService.recommend(body as ActionRecommendationSchema);
  }

  /**
   * POST /api/agents/response/communicate
   *
   * Generates a single broadcast-ready, human-friendly passenger message
   * from incident type, location, expected delay, and available support.
   * Returns the message string plus the intermediate phrases used to compose it.
   */
  @Post("communicate")
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER, UserRole.STATION_MANAGER)
  @ApiOperation({
    summary: "Generate a passenger-facing incident communication message",
    description:
      "Selects the appropriate message template for the incident type, " +
      "formats the delay phrase, appends available support information, " +
      "and returns a broadcast-ready message that is clear, calm, concise, and actionable.",
  })
  @ApiResponse({
    status: 201,
    description: "Message generated successfully.",
    schema: {
      example: {
        message:
          "We apologise for the inconvenience at Mumbai Central – Platform 3. " +
          "Services are currently delayed by approximately 45 minutes. " +
          "Our teams are working to restore normal service as quickly as possible. " +
          "Please check the display boards for the latest platform information and allow extra time for your journey. " +
          "Please note: station staff are available on the platform to assist you and a bus replacement service is running from the main station entrance.",
        incidentType: "DELAY",
        location: "Mumbai Central – Platform 3",
        delayPhrase: "approximately 45 minutes",
        supportPhrase:
          "Please note: station staff are available on the platform to assist you and a bus replacement service is running from the main station entrance.",
        generatedAt: "2025-06-08T09:41:00.000Z",
      },
    },
  })
  @ApiResponse({ status: 400, description: "Validation error." })
  @ApiResponse({ status: 401, description: "Unauthorised." })
  @ApiResponse({ status: 403, description: "Insufficient role privileges." })
  communicate(
    @Body(new ZodValidationPipe(passengerCommunicationSchema))
    body: PassengerCommunicationDto,
  ) {
    return this.responseAgentService.generateMessage(body as any);
  }

  /**
   * POST /api/agents/response/authority-report
   *
   * Accepts all four specialist agent outputs and returns a complete
   * structured emergency response report containing:
   *   1. Incident Summary
   *   2. Priority Assessment
   *   3. Recommended Actions (urgency-sorted, feasibility-annotated)
   *   4. Resource Requirements (per-type status + gap analysis)
   *   5. Expected Impact (severity, passenger count, resolution estimate)
   */
  @Post("authority-report")
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER)
  @ApiOperation({
    summary: "Generate a structured emergency response report for authorities",
    description:
      "Accepts all four specialist agent outputs (Safety, Crowd, Route, Resources) " +
      "and produces a complete five-section JSON report intended for duty officers, " +
      "station managers, and external emergency services. " +
      "Restricted to ADMIN and OPERATIONS_OFFICER roles.",
  })
  @ApiResponse({
    status: 201,
    description: "Emergency response report generated successfully.",
  })
  @ApiResponse({ status: 400, description: "Validation failed or incident ID mismatch." })
  @ApiResponse({ status: 401, description: "Unauthorised." })
  @ApiResponse({ status: 403, description: "Insufficient role privileges." })
  authorityReport(
    @Body(new ZodValidationPipe(authorityCommunicationSchema))
    body: AuthorityCommunicationDto,
  ) {
    return this.responseAgentService.generateAuthorityReport(body as ResponseAgentRequestSchema);
  }

  /**
   * POST /api/agents/response/ai-analyze
   *
   * Sends all four agent outputs directly to Gemini and returns an
   * AI-generated structured incident analysis containing:
   *   - incidentHeadline + priorityLevel + situationNarrative
   *   - actionPlan  (urgency-sorted, ownership-tagged)
   *   - passengerAdvisory  (broadcast-ready PA / display copy)
   *   - authorityAdvisory  (formal duty-officer briefing)
   *   - immediateResourceNeeds, escalationRequired, estimatedResolutionMinutes
   *   - confidenceNote, model, latencyMs, tokensUsed
   *
   * Restricted to ADMIN and OPERATIONS_OFFICER.
   * Returns 503 if Gemini is unreachable after retries.
   */
  @Post("ai-analyze")
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER)
  @ApiOperation({
    summary: "AI-powered incident analysis via Gemini",
    description:
      "Returns the full GeminiIncidentAnalysis including both passengerView " +
      "and authorityView. Use /passenger-view or /authority-view for role-scoped " +
      "access to individual projections.",
  })
  @ApiResponse({ status: 201, description: "Gemini analysis returned successfully." })
  @ApiResponse({ status: 400, description: "Validation failed or incident ID mismatch." })
  @ApiResponse({ status: 401, description: "Unauthorised." })
  @ApiResponse({ status: 403, description: "Insufficient role privileges." })
  @ApiResponse({ status: 503, description: "Gemini API unavailable after retries." })
  aiAnalyze(
    @Body(new ZodValidationPipe(responseAgentRequestSchema))
    body: ResponseAgentRequestDto,
  ) {
    return this.responseAgentService.analyzeWithGemini(body as ResponseAgentRequestSchema);
  }

  /**
   * POST /api/agents/response/passenger-view
   *
   * Returns the passenger-safe view only.
   * Contains: delay info, platform guidance, safety instructions, rerouting advice.
   * Does NOT contain: action plans, risk scores, escalation, resource gaps.
   * Accessible to STATION_MANAGER and above — safe to relay to passengers.
   */
  @Post("passenger-view")
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER, UserRole.STATION_MANAGER)
  @ApiOperation({
    summary: "Passenger-safe incident view",
    description:
      "Returns only the information passengers need: delay status, platform guidance, " +
      "safety instructions, rerouting advice, and estimated resolution time. " +
      "No operational intelligence, risk scores, or authority-only content. " +
      "Accessible to STATION_MANAGER and above.",
  })
  @ApiResponse({
    status: 201,
    description: "Passenger view generated successfully.",
    schema: {
      example: {
        incidentId: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568",
        headline: "Significant Risk Incident — Signal Failure (3 trains affected)",
        severity: "MAJOR_DISRUPTION",
        currentSituation: "A significant operational disruption is currently in progress at this station.",
        affectedServices: [
          { trainNumber: "12951", impact: "DELAYED", delayMinutes: 90, alternativeAvailable: true, alternativeDetails: "Divert via Platform 5" }
        ],
        estimatedResolutionMinutes: 195,
        instructions: [
          "Please remain calm and follow instructions from station staff.",
          "Monitor departure boards and station PA announcements for live service updates.",
        ],
        safetyAlert: null,
        reroutingAdvice: "Alternative routing is available: Divert via Platform 5 using Loop Line.",
        broadcastMessage: "📢 ATTENTION PASSENGERS\nCURRENT SITUATION: ...",
      },
    },
  })
  @ApiResponse({ status: 400, description: "Validation failed." })
  @ApiResponse({ status: 401, description: "Unauthorised." })
  @ApiResponse({ status: 403, description: "Insufficient role privileges." })
  async passengerView(
    @Body(new ZodValidationPipe(responseAgentRequestSchema))
    body: ResponseAgentRequestDto,
  ) {
    const result = await this.responseAgentService.analyzeWithGemini(body as ResponseAgentRequestSchema);
    return result.passengerView;
  }

  /**
   * POST /api/agents/response/authority-view
   *
   * Returns the authority operational intelligence view only.
   * Contains: action plans, risk analysis, escalation, resource recommendations,
   * incident timeline, confidence scores, resolution breakdown.
   * RESTRICTED to ADMIN and OPERATIONS_OFFICER.
   */
  @Post("authority-view")
  @Roles(UserRole.ADMIN, UserRole.OPERATIONS_OFFICER)
  @ApiOperation({
    summary: "Authority operational intelligence view",
    description:
      "Returns the full operational intelligence picture: action plans with ownership, " +
      "escalation decisions, resource deployment recommendations, risk analysis, " +
      "incident timeline, and confidence analytics. " +
      "RESTRICTED to ADMIN and OPERATIONS_OFFICER roles.",
  })
  @ApiResponse({
    status: 201,
    description: "Authority view generated successfully.",
    schema: {
      example: {
        incidentId: "fa8a39ae-1b2c-4d39-8f81-7d2f6d5c1568",
        priorityLevel: "HIGH",
        responseLevel: "L3",
        incidentStatus: "ACTIVE",
        actionPlan: [{ actionCode: "DISPATCH_SIGNAL_ENGINEERS", urgency: "IMMEDIATE", assignedTo: "Signal & Telecom Department" }],
        escalationDecision: { required: true, level: "DIVISION", notifyParties: ["Division Control Centre"] },
        confidenceScore: 0.87,
        estimatedResolutionMinutes: 195,
      },
    },
  })
  @ApiResponse({ status: 400, description: "Validation failed." })
  @ApiResponse({ status: 401, description: "Unauthorised." })
  @ApiResponse({ status: 403, description: "Insufficient role privileges." })
  async authorityView(
    @Body(new ZodValidationPipe(responseAgentRequestSchema))
    body: ResponseAgentRequestDto,
  ) {
    const result = await this.responseAgentService.analyzeWithGemini(body as ResponseAgentRequestSchema);
    return result.authorityView;
  }
}
