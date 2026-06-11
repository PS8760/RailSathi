import { Module } from "@nestjs/common";
import { IncidentBrokerService }    from "./incident-broker.service";
import { IncidentSseController }    from "./incident-sse.controller";
import { IncidentAnalysisListener } from "./incident-analysis.listener";
import { GeminiModule }             from "../../agents/response/gemini/gemini.module";
import { PrismaModule }             from "../../lib/database/prisma.module";

@Module({
  imports: [
    GeminiModule,   // provides and exports GeminiService directly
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
