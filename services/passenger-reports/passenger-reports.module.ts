import { Module } from "@nestjs/common";
import { PassengerReportsService } from "./passenger-reports.service";
import { PassengerReportsController } from "./passenger-reports.controller";
import { PrismaModule } from "../../lib/database/prisma.module";
import { GroqService } from "../../agents/response/gemini/groq.service";
import { AppConfigModule } from "../../lib/config/config.module";

@Module({
  imports: [PrismaModule, AppConfigModule],
  providers: [PassengerReportsService, GroqService],
  controllers: [PassengerReportsController],
  exports: [GroqService],
})
export class PassengerReportsModule {}
