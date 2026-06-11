import { Module } from "@nestjs/common";
import { PriorityEngine } from "./priority-engine";
import { ActionRecommendationEngine } from "./action-recommendation/action-recommendation-engine";
import { PassengerCommunicationGenerator } from "./passenger-communication/passenger-communication-generator";
import { AuthorityCommunicationGenerator } from "./authority-communication/authority-communication-generator";
import { GeminiModule } from "./gemini/gemini.module";
import { ResponseAgentService } from "./response-agent.service";
import { ResponseAgentController } from "./response-agent.controller";

@Module({
  imports: [GeminiModule],
  providers: [
    PriorityEngine,
    ActionRecommendationEngine,
    PassengerCommunicationGenerator,
    AuthorityCommunicationGenerator,
    ResponseAgentService,
  ],
  controllers: [ResponseAgentController],
  exports: [
    PriorityEngine,
    ActionRecommendationEngine,
    PassengerCommunicationGenerator,
    AuthorityCommunicationGenerator,
    ResponseAgentService,
  ],
})
export class ResponseAgentModule {}
