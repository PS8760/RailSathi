import { Module } from "@nestjs/common";
import { PassengerReportsService }    from "./passenger-reports.service";
import { PassengerReportsController } from "./passenger-reports.controller";
import { PrismaModule }               from "../../lib/database/prisma.module";
import { GeminiModule }               from "../../agents/response/gemini/gemini.module";

@Module({
  imports: [
    PrismaModule,
    // Import GeminiModule directly — it exports GeminiService.
    GeminiModule,
  ],
  providers:   [PassengerReportsService],
  controllers: [PassengerReportsController],
})
export class PassengerReportsModule {}
