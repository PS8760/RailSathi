import { Module } from "@nestjs/common";
import { IncidentBrokerService }    from "./incident-broker.service";
import { IncidentSseController }    from "./incident-sse.controller";
import { IncidentAnalysisListener } from "./incident-analysis.listener";
import { ResponseAgentModule }      from "../../agents/response/response-agent.module";
import { PrismaModule }             from "../../lib/database/prisma.module";

@Module({
  imports: [
    ResponseAgentModule,  // provides GeminiService
    PrismaModule,
  ],
  providers: [
    IncidentBrokerService,
    IncidentAnalysisListener,
  ],
  controllers: [IncidentSseController],
  exports: [IncidentBrokerService],
})
export class EventsModule {}
