import { Module } from "@nestjs/common";
import { AgentsService } from "./agents.service";
import { AgentsController } from "./agents.controller";
import { PrismaModule } from "../lib/database/prisma.module";
import { LangGraphModule } from "../services/langgraph/langgraph.module";

@Module({
  imports: [PrismaModule, LangGraphModule],
  providers: [AgentsService],
  controllers: [AgentsController],
})
export class AgentsModule {}
